/**
 * Orchestrates parent mode:
 * 1. Start mDNS scan (phase: 'discovering')
 * 2. Services found -> display list
 * 3. User selects service -> connect signaling client
 * 4. Receive offer -> create answer -> exchange ICE
 * 5. Remote stream received via ontrack
 * 6. Monitor connection for disconnections
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import type { MediaStream } from 'react-native-webrtc';
import { WebRTCService } from '../services/WebRTCService';
import { SignalingClient } from '../services/SignalingClient';
import { DiscoveryBrowser } from '../services/DiscoveryBrowser';
import { useConnectionState } from './useConnectionState';
import type { ConnectionInfo } from '../types/connection';
import type { DiscoveredService } from '../types/discovery';
import type { SignalingMessage } from '../types/signaling';
import { TIMEOUTS } from '../constants';
import { parentLogger as log } from '../utils/logger';

const TAG = 'useParentStation';

export function useParentStation() {
  const {
    connectionInfo,
    updatePhase,
    updateSignalingConnected,
    updateWebRTCState,
    updateRemoteName,
    updateError,
    reset,
  } = useConnectionState();

  const [remoteStreamURL, setRemoteStreamURL] = useState<string | null>(null);
  const [discoveredServices, setDiscoveredServices] = useState<DiscoveredService[]>([]);
  const [isMuted, setIsMuted] = useState(false);

  // Service refs
  const webrtcRef = useRef<WebRTCService | null>(null);
  const signalingRef = useRef<SignalingClient | null>(null);
  const browserRef = useRef<DiscoveryBrowser | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const graceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const selectedServiceRef = useRef<DiscoveredService | null>(null);
  const connectRef = useRef<(service: DiscoveredService) => void>(() => {});
  const phaseRef = useRef<ConnectionInfo['phase']>('idle');

  // Keep phaseRef in sync with connectionInfo
  useEffect(() => {
    phaseRef.current = connectionInfo.phase;
  }, [connectionInfo.phase]);

  const createWebRTC = useCallback(() => {
    const webrtc = new WebRTCService({
      onRemoteStream: (stream) => {
        log.info(TAG, 'Remote stream received');
        remoteStreamRef.current = stream;
        setRemoteStreamURL(stream.toURL());
      },
      onConnectionStateChange: (state) => {
        log.info(TAG, `WebRTC connectionState: ${state}`);
        updateWebRTCState({ connectionState: state });

        if (state === 'connected') {
          updatePhase('connected');
          reconnectAttemptRef.current = 0;
          if (graceTimerRef.current) {
            clearTimeout(graceTimerRef.current);
            graceTimerRef.current = null;
          }
        } else if (state === 'disconnected') {
          graceTimerRef.current = setTimeout(() => {
            log.info(TAG, 'Grace period expired, attempting reconnect');
            updatePhase('reconnecting');
            attemptReconnect();
          }, TIMEOUTS.ICE_DISCONNECTED_GRACE_MS);
        } else if (state === 'failed') {
          updatePhase('reconnecting');
          attemptReconnect();
        }
      },
      onIceConnectionStateChange: (state) => {
        updateWebRTCState({ iceConnectionState: state });
      },
      onIceCandidate: (candidate) => {
        signalingRef.current?.send({
          type: 'ice-candidate',
          candidate: {
            candidate: candidate.candidate,
            sdpMLineIndex: candidate.sdpMLineIndex,
            sdpMid: candidate.sdpMid,
          },
        });
      },
      onError: (error) => {
        log.error(TAG, 'WebRTC error', error);
      },
    });

    webrtcRef.current = webrtc;
    webrtc.initialize();
    return webrtc;
  }, [updatePhase, updateWebRTCState]);

  const attemptReconnect = useCallback(() => {
    if (reconnectAttemptRef.current >= TIMEOUTS.RECONNECT_MAX_ATTEMPTS) {
      log.error(TAG, 'Max reconnect attempts reached');
      updatePhase('failed');
      updateError('Connection lost. Maximum reconnection attempts reached.');
      return;
    }

    const delay = Math.min(
      TIMEOUTS.RECONNECT_BASE_MS * Math.pow(2, reconnectAttemptRef.current),
      TIMEOUTS.RECONNECT_MAX_MS,
    );
    reconnectAttemptRef.current++;
    log.info(TAG, `Reconnect attempt ${reconnectAttemptRef.current} in ${delay}ms`);

    reconnectTimerRef.current = setTimeout(() => {
      const service = selectedServiceRef.current;
      if (service) {
        // Close existing connections
        webrtcRef.current?.close();
        signalingRef.current?.disconnect();
        // Reconnect via ref to avoid circular dependency
        connectRef.current(service);
      }
    }, delay);
  }, [updatePhase, updateError]);

  const handleSignalingMessage = useCallback(
    async (message: SignalingMessage) => {
      switch (message.type) {
        case 'ready':
          log.info(TAG, `Child ready: ${message.deviceName}`);
          updateRemoteName(message.deviceName);
          break;

        case 'offer': {
          log.info(TAG, 'Received SDP offer from child');
          updatePhase('connecting');

          // Create a fresh WebRTC connection for the offer
          const webrtc = createWebRTC();
          try {
            const answer = await webrtc.createAnswer(message.sdp);
            signalingRef.current?.send({
              type: 'answer',
              sdp: answer.sdp,
            });
          } catch (err) {
            log.error(TAG, 'Failed to create answer', err);
            updateError('Failed to establish WebRTC connection');
          }
          break;
        }

        case 'ice-candidate':
          try {
            await webrtcRef.current?.addIceCandidate(message.candidate);
          } catch (err) {
            log.error(TAG, 'Failed to add ICE candidate', err);
          }
          break;

        case 'bye':
          log.info(TAG, 'Child sent bye');
          webrtcRef.current?.close();
          setRemoteStreamURL(null);
          updatePhase('discovering');
          break;

        case 'error':
          log.error(TAG, `Signaling error: ${message.code} - ${message.message}`);
          updateError(message.message);
          break;

        default:
          log.warn(TAG, `Unknown message type: ${(message as { type: string }).type}`);
      }
    },
    [updatePhase, updateRemoteName, updateError, createWebRTC],
  );

  const connectToService = useCallback(
    (service: DiscoveredService) => {
      log.info(TAG, `Connecting to ${service.name} at ${service.ip}:${service.port}`);
      selectedServiceRef.current = service;
      updatePhase('signaling');

      const client = new SignalingClient({
        onConnected: () => {
          log.info(TAG, 'Signaling connected');
          updateSignalingConnected(true);
        },
        onDisconnected: (reason) => {
          log.info(TAG, `Signaling disconnected: ${reason}`);
          updateSignalingConnected(false);
          // Use phaseRef to avoid stale closure over connectionInfo.phase
          const currentPhase = phaseRef.current;
          if (currentPhase === 'connected' || currentPhase === 'connecting') {
            updatePhase('reconnecting');
            attemptReconnect();
          }
        },
        onMessage: (message) => {
          handleSignalingMessage(message);
        },
        onError: (error) => {
          log.error(TAG, 'Signaling error', error);
        },
      });

      signalingRef.current = client;
      client.connect(service.ip, service.port);
    },
    [
      updatePhase,
      updateSignalingConnected,
      handleSignalingMessage,
      attemptReconnect,
    ],
  );

  // Keep connectRef in sync so attemptReconnect always calls the latest version
  useEffect(() => {
    connectRef.current = connectToService;
  }, [connectToService]);

  const startDiscovery = useCallback(() => {
    log.info(TAG, 'Starting discovery');
    reset();
    setDiscoveredServices([]);
    updatePhase('discovering');

    const browser = new DiscoveryBrowser({
      onServiceFound: (service) => {
        setDiscoveredServices((prev) => {
          const exists = prev.some((s) => s.name === service.name);
          if (exists) {
            return prev.map((s) => (s.name === service.name ? service : s));
          }
          return [...prev, service];
        });
      },
      onServiceRemoved: (name) => {
        setDiscoveredServices((prev) => prev.filter((s) => s.name !== name));
      },
      onError: (error) => {
        log.error(TAG, 'Discovery error', error);
      },
    });

    browserRef.current = browser;
    browser.startScan();
  }, [reset, updatePhase]);

  const disconnect = useCallback(() => {
    log.info(TAG, 'Disconnecting');
    if (graceTimerRef.current) {
      clearTimeout(graceTimerRef.current);
      graceTimerRef.current = null;
    }
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    // Send bye to child
    signalingRef.current?.send({ type: 'bye' });
    webrtcRef.current?.close();
    webrtcRef.current = null;
    signalingRef.current?.disconnect();
    signalingRef.current = null;
    setRemoteStreamURL(null);
    updatePhase('discovering');
    selectedServiceRef.current = null;
    reconnectAttemptRef.current = 0;
  }, [updatePhase]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const newMuted = !prev;
      // Mute/unmute the audio track of the remote stream
      if (remoteStreamRef.current) {
        remoteStreamRef.current.getAudioTracks().forEach((track) => {
          track.enabled = !newMuted;
        });
      }
      return newMuted;
    });
  }, []);

  const stopStation = useCallback(() => {
    log.info(TAG, 'Stopping parent station');
    if (graceTimerRef.current) {
      clearTimeout(graceTimerRef.current);
      graceTimerRef.current = null;
    }
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    webrtcRef.current?.close();
    webrtcRef.current = null;
    signalingRef.current?.disconnect();
    signalingRef.current = null;
    browserRef.current?.destroy();
    browserRef.current = null;
    setRemoteStreamURL(null);
    setDiscoveredServices([]);
    selectedServiceRef.current = null;
    reconnectAttemptRef.current = 0;
    reset();
  }, [reset]);

  // Start discovery on mount, stop on unmount
  useEffect(() => {
    startDiscovery();
    return () => {
      stopStation();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    connectionInfo,
    remoteStreamURL,
    discoveredServices,
    isMuted,
    connectToService,
    disconnect,
    toggleMute,
    stopStation,
    startDiscovery,
  };
}
