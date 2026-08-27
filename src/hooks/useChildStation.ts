/**
 * Orchestrates child mode:
 * 1. Request permissions (camera + mic)
 * 2. Start media capture -> localStream
 * 3. Start signaling server -> port
 * 4. Advertise mDNS with port
 * 5. Wait for parent to connect
 * 6. Exchange SDP/ICE -> WebRTC connected
 * 7. Monitor connection for disconnections
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { Platform } from 'react-native';
import type { MediaStream } from 'react-native-webrtc';
import { WebRTCService } from '../services/WebRTCService';
import { SignalingServer } from '../services/SignalingServer';
import { DiscoveryAdvertiser } from '../services/DiscoveryAdvertiser';
import { MediaService } from '../services/MediaService';
import { AudioRouter } from '../services/AudioRouter';
import { useConnectionState } from './useConnectionState';
import type { CameraFacing } from '../types/settings';
import type { SignalingMessage } from '../types/signaling';
import { TIMEOUTS } from '../constants';
import { childLogger as log } from '../utils/logger';

const TAG = 'useChildStation';

/**
 * @param cameraFacing The user's persisted camera preference.
 * @param ready        Whether that preference has finished loading from
 *                     storage. Capture is held until this is true, otherwise
 *                     we would latch the pre-load default instead of the
 *                     preference the user actually chose.
 */
export function useChildStation(cameraFacing: CameraFacing, ready: boolean) {
  const {
    connectionInfo,
    updatePhase,
    updateSignalingConnected,
    updateWebRTCState,
    updateRemoteName,
    updateError,
    reset,
  } = useConnectionState();

  const [localStreamURL, setLocalStreamURL] = useState<string | null>(null);
  // The camera actually streaming, mirrored from MediaService. Anything that
  // has to match what the lens sees (preview mirroring, the flip button) reads
  // this rather than the persisted preference.
  const [activeFacing, setActiveFacing] = useState<CameraFacing | null>(null);

  // Service refs -- persist across re-renders
  const webrtcRef = useRef<WebRTCService | null>(null);
  const signalingRef = useRef<SignalingServer | null>(null);
  const advertiserRef = useRef<DiscoveryAdvertiser | null>(null);
  const mediaRef = useRef<MediaService | null>(null);
  const currentClientRef = useRef<string | null>(null);
  const graceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  // True once we've called AudioRouter.startRouteLock() for this session; used
  // so we balance start/stop exactly once per mount, regardless of how many
  // `connected` transitions WebRTC reports.
  const routeLockHeldRef = useRef<boolean>(false);
  // Guards against a second startStation() if `ready` toggles more than once.
  const startedRef = useRef(false);
  // Bumped by every start and every stop. A start whose generation is stale
  // by the time getUserMedia resolves was cancelled mid-flight and must
  // release the camera itself.
  const startGenRef = useRef(0);

  const startStation = useCallback(async () => {
    log.info(TAG, 'Starting child station');
    reset();
    const gen = ++startGenRef.current;

    // 1. Start media capture
    const media = new MediaService();
    mediaRef.current = media;

    try {
      const stream = await media.startCapture(cameraFacing);
      if (gen !== startGenRef.current) {
        // Unmounted (or restarted) while getUserMedia was in flight.
        // stopStation() already ran against a MediaService with no stream
        // yet, so nothing else will ever stop these tracks -- the camera and
        // mic would stay live after the user left the screen.
        log.info(TAG, 'Start cancelled mid-capture, releasing camera');
        media.stopCapture();
        return;
      }
      streamRef.current = stream;
      setLocalStreamURL(stream.toURL());
      setActiveFacing(media.getActiveFacing());
      log.info(TAG, 'Media capture started');
      // Force the bottom loudspeaker — iOS otherwise routes PlayAndRecord /
      // VoiceChat (used by WebRTC once a parent pairs) to the earpiece, which
      // is wrong for a hands-free baby monitor. Safe to call now; we re-apply
      // after WebRTC reports `connected` in case the session was reset during
      // negotiation.
      void AudioRouter.setSpeakerOn(true);
    } catch (err) {
      log.error(TAG, 'Failed to start media capture', err);
      // Un-latch so a later `ready` transition can retry. Latching here left
      // the screen stuck on "Starting camera..." forever once a start failed.
      startedRef.current = false;
      updatePhase('failed');
      updateError('Camera or microphone access denied');
      return;
    }

    // 2. Create WebRTC service
    const webrtc = new WebRTCService({
      onRemoteStream: () => {
        // Child doesn't display remote stream, but note it arrived
        log.info(TAG, 'Remote stream received (unused on child)');
      },
      onConnectionStateChange: (state) => {
        log.info(TAG, `WebRTC connectionState: ${state}`);
        updateWebRTCState({ connectionState: state });

        if (state === 'connected') {
          updatePhase('connected');
          if (graceTimerRef.current) {
            clearTimeout(graceTimerRef.current);
            graceTimerRef.current = null;
          }
          // First `connected` transition: install the route-change observer
          // for the lifetime of this session. Subsequent disconnect/reconnect
          // cycles within the same session no-op the refcounted start, so
          // iOS's own re-route attempts (which previously flipped us back to
          // the earpiece) will be caught and re-overridden by the native
          // observer rather than needing us to re-arm from JS each time.
          if (!routeLockHeldRef.current) {
            routeLockHeldRef.current = true;
            void AudioRouter.startRouteLock();
          }
          // Belt-and-braces one-shot override — covers the race where the
          // route-change notification for *this* connected transition fired
          // before our observer was installed.
          void AudioRouter.setSpeakerOn(true);
        } else if (state === 'disconnected') {
          // Re-arm from scratch: flapping disconnected -> connecting ->
          // disconnected inside the grace window used to orphan the first
          // timer, which then fired and tore down a recovered connection.
          if (graceTimerRef.current) {
            clearTimeout(graceTimerRef.current);
          }
          graceTimerRef.current = setTimeout(() => {
            log.info(TAG, 'Grace period expired, connection lost');
            webrtcRef.current?.close();
            updatePhase('reconnecting');
          }, TIMEOUTS.ICE_DISCONNECTED_GRACE_MS);
        } else if (state === 'failed') {
          if (graceTimerRef.current) {
            clearTimeout(graceTimerRef.current);
            graceTimerRef.current = null;
          }
          webrtcRef.current?.close();
          updatePhase('failed');
          updateError('WebRTC connection failed');
        }
      },
      onIceConnectionStateChange: (state) => {
        updateWebRTCState({ iceConnectionState: state });
      },
      onIceCandidate: (candidate) => {
        // Send ICE candidate to parent via signaling
        if (currentClientRef.current && signalingRef.current) {
          signalingRef.current.send(currentClientRef.current, {
            type: 'ice-candidate',
            candidate: {
              candidate: candidate.candidate,
              sdpMLineIndex: candidate.sdpMLineIndex,
              sdpMid: candidate.sdpMid,
            },
          });
        }
      },
      onError: (error) => {
        log.error(TAG, 'WebRTC error', error);
      },
    });
    webrtcRef.current = webrtc;

    // 3. Start signaling server
    const signaling = new SignalingServer({
      onClientConnected: async (clientId) => {
        // One parent at a time. Previously a second connection overwrote
        // currentClientRef and re-initialized WebRTC -- which closes the live
        // peer connection -- so the watching parent's video and audio died
        // mid-session with no notification, and its ICE candidates were then
        // routed to the newcomer.
        if (currentClientRef.current && currentClientRef.current !== clientId) {
          log.warn(
            TAG,
            `Rejecting ${clientId}: ${currentClientRef.current} is already connected`,
          );
          signaling.send(clientId, {
            type: 'error',
            code: 'ALREADY_CONNECTED',
            message: 'Another parent device is already connected.',
          });
          signaling.disconnectClient(clientId);
          return;
        }

        log.info(TAG, `Parent connected: ${clientId}`);
        currentClientRef.current = clientId;
        updateSignalingConnected(true);
        updatePhase('signaling');

        // Initialize WebRTC, add local tracks, and create offer
        webrtc.initialize();
        if (streamRef.current) {
          webrtc.addStream(streamRef.current);
        }

        // Send ready message
        signaling.send(clientId, {
          type: 'ready',
          deviceName: Platform.OS === 'ios' ? 'iPhone' : 'Android',
        });

        try {
          const offer = await webrtc.createOffer();
          signaling.send(clientId, {
            type: 'offer',
            sdp: offer.sdp,
          });
          updatePhase('connecting');
        } catch (err) {
          log.error(TAG, 'Failed to create offer', err);
          updateError('Failed to create WebRTC offer');
        }
      },
      onClientDisconnected: (clientId) => {
        log.info(TAG, `Parent disconnected: ${clientId}`);
        if (currentClientRef.current === clientId) {
          currentClientRef.current = null;
          updateSignalingConnected(false);
          updateRemoteName(null);
          // Keep advertising for reconnection
          updatePhase('advertising');
        }
      },
      onMessage: async (clientId, message) => {
        await handleSignalingMessage(clientId, message);
      },
      onError: (error) => {
        log.error(TAG, 'Signaling server error', error);
      },
      onReady: (port) => {
        log.info(TAG, `Signaling server ready on port ${port}`);

        // 4. Advertise via mDNS
        const advertiser = new DiscoveryAdvertiser({
          onError: (err) => {
            log.error(TAG, 'mDNS advertiser error', err);
          },
        });
        advertiserRef.current = advertiser;
        advertiser.publish(port, Platform.OS === 'ios' ? 'iPhone' : 'Android');
        updatePhase('advertising');
      },
    });
    signalingRef.current = signaling;

    try {
      await signaling.start();
    } catch (err) {
      log.error(TAG, 'Failed to start signaling server', err);
      updatePhase('failed');
      updateError('Failed to start signaling server');
    }
  }, [
    cameraFacing,
    reset,
    updatePhase,
    updateSignalingConnected,
    updateWebRTCState,
    updateRemoteName,
    updateError,
  ]);

  const handleSignalingMessage = async (
    clientId: string,
    message: SignalingMessage,
  ) => {
    switch (message.type) {
      case 'answer':
        log.info(TAG, 'Received SDP answer from parent');
        try {
          await webrtcRef.current?.setRemoteAnswer(message.sdp);
        } catch (err) {
          log.error(TAG, 'Failed to set remote answer', err);
        }
        break;

      case 'ice-candidate':
        try {
          await webrtcRef.current?.addIceCandidate(message.candidate);
        } catch (err) {
          log.error(TAG, 'Failed to add ICE candidate', err);
        }
        break;

      case 'bye':
        log.info(TAG, 'Parent sent bye');
        if (graceTimerRef.current) {
          clearTimeout(graceTimerRef.current);
          graceTimerRef.current = null;
        }
        webrtcRef.current?.close();
        currentClientRef.current = null;
        updatePhase('advertising');
        break;

      case 'ready':
        updateRemoteName(message.deviceName);
        break;

      default:
        log.warn(TAG, `Unknown message type: ${(message as { type: string }).type}`);
    }
  };

  /**
   * Flip the live camera. Resolves with the camera active afterwards, or null
   * if the hardware switch failed -- activeFacing is then left alone, since
   * the old camera is still the live one and the caller must not persist a
   * preference for a switch that never happened.
   */
  const switchCamera = useCallback(async (): Promise<CameraFacing | null> => {
    if (!mediaRef.current) return null;
    try {
      const next = await mediaRef.current.switchCameraInPlace();
      setActiveFacing(next);
      log.info(TAG, `Camera switched in-place to ${next}`);
      return next;
    } catch (err) {
      log.error(TAG, 'Failed to switch camera', err);
      return null;
    }
  }, []);

  const stopStation = useCallback(() => {
    log.info(TAG, 'Stopping child station');
    // Invalidate any start still awaiting getUserMedia.
    startGenRef.current++;
    if (graceTimerRef.current) {
      clearTimeout(graceTimerRef.current);
      graceTimerRef.current = null;
    }
    webrtcRef.current?.close();
    webrtcRef.current = null;
    signalingRef.current?.stop();
    signalingRef.current = null;
    advertiserRef.current?.destroy();
    advertiserRef.current = null;
    mediaRef.current?.stopCapture();
    mediaRef.current = null;
    streamRef.current = null;
    setLocalStreamURL(null);
    setActiveFacing(null);
    // Release our refcount on the native route-change observer. If
    // `useWhiteNoise` still holds one, the observer stays installed; if we
    // were the last holder, it's uninstalled.
    if (routeLockHeldRef.current) {
      routeLockHeldRef.current = false;
      void AudioRouter.stopRouteLock();
    }
    reset();
  }, [reset]);

  // Start once the persisted preference is known, stop on unmount.
  useEffect(() => {
    if (!ready || startedRef.current) return;
    startedRef.current = true;
    startStation();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  useEffect(() => {
    return () => {
      stopStation();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    connectionInfo,
    localStreamURL,
    activeFacing,
    switchCamera,
    stopStation,
  };
}
