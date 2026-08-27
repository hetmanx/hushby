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
  // Mirrors isMuted for callbacks that would otherwise close over a stale
  // value -- notably onRemoteStream, which must apply mute to a stream that
  // arrives after a reconnect.
  const isMutedRef = useRef(false);
  // Bumped per connect attempt. A SignalingClient from a superseded attempt
  // must not drive state for the connection that replaced it.
  const connectGenRef = useRef(0);

  // Keep phaseRef in sync with connectionInfo
  useEffect(() => {
    phaseRef.current = connectionInfo.phase;
  }, [connectionInfo.phase]);

  const createWebRTC = useCallback(() => {
    const webrtc = new WebRTCService({
      onRemoteStream: (stream) => {
        log.info(TAG, 'Remote stream received');
        remoteStreamRef.current = stream;
        // A reconnect delivers a brand-new stream with enabled tracks. Without
        // this, audio from the baby's room resumed while the button still read
        // "muted", and the next tap inverted the label against reality.
        stream.getAudioTracks().forEach((track) => {
          track.enabled = !isMutedRef.current;
        });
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
    // Exactly one reconnect may be in flight. Both the disconnect grace timer
    // and a `failed` transition land here; each used to schedule its own, so
    // the later one tore down the connection the earlier had just restored and
    // two of the five attempts were burned per drop.
    if (graceTimerRef.current) {
      clearTimeout(graceTimerRef.current);
      graceTimerRef.current = null;
    }
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }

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
        // connectToService tears down the previous connection itself.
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

      // Drop any previous attempt. Tapping station B while A was still
      // connecting left A's socket open, so that child sat in `signaling`
      // forever, and A's stray callbacks could reconnect against B.
      const gen = ++connectGenRef.current;
      webrtcRef.current?.close();
      webrtcRef.current = null;
      signalingRef.current?.disconnect();
      signalingRef.current = null;

      selectedServiceRef.current = service;
      updatePhase('signaling');

      const client = new SignalingClient({
        onConnected: () => {
          if (gen !== connectGenRef.current) return;
          log.info(TAG, 'Signaling connected');
          updateSignalingConnected(true);
        },
        onDisconnected: (reason) => {
          if (gen !== connectGenRef.current) return;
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
          if (gen !== connectGenRef.current) return;
          handleSignalingMessage(message);
        },
        onError: (error) => {
          if (gen !== connectGenRef.current) return;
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
    connectGenRef.current++;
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
      isMutedRef.current = newMuted;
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
    connectGenRef.current++;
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
