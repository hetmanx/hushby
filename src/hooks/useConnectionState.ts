/**
 * Unified connection state machine for both child and parent stations.
 * Tracks the combined state across discovery, signaling, and WebRTC layers.
 */
import { useState, useCallback, useRef } from 'react';
import {
  ConnectionInfo,
  ConnectionPhase,
  DEFAULT_CONNECTION_INFO,
  RTCIceConnectionState,
  RTCPeerConnectionState,
} from '../types/connection';
import { appLogger as log } from '../utils/logger';

const TAG = 'useConnectionState';

export function useConnectionState() {
  const [connectionInfo, setConnectionInfo] = useState<ConnectionInfo>(
    DEFAULT_CONNECTION_INFO,
  );
  const infoRef = useRef<ConnectionInfo>(DEFAULT_CONNECTION_INFO);

  const updatePhase = useCallback((phase: ConnectionPhase) => {
    log.info(TAG, `Phase: ${infoRef.current.phase} -> ${phase}`);
    infoRef.current = { ...infoRef.current, phase };
    setConnectionInfo({ ...infoRef.current });
  }, []);

  const updateSignalingConnected = useCallback((connected: boolean) => {
    infoRef.current = { ...infoRef.current, signalingConnected: connected };
    setConnectionInfo({ ...infoRef.current });
  }, []);

  const updateWebRTCState = useCallback(
    (
      partial: Partial<{
        iceConnectionState: RTCIceConnectionState;
        connectionState: RTCPeerConnectionState;
      }>,
    ) => {
      infoRef.current = {
        ...infoRef.current,
        webrtcState: { ...infoRef.current.webrtcState, ...partial },
      };
      setConnectionInfo({ ...infoRef.current });
    },
    [],
  );

  const updateRemoteName = useCallback((name: string | null) => {
    infoRef.current = { ...infoRef.current, remoteName: name };
    setConnectionInfo({ ...infoRef.current });
  }, []);

  const updateError = useCallback((error: string | null) => {
    infoRef.current = { ...infoRef.current, error };
    setConnectionInfo({ ...infoRef.current });
  }, []);

  const reset = useCallback(() => {
    infoRef.current = DEFAULT_CONNECTION_INFO;
    setConnectionInfo(DEFAULT_CONNECTION_INFO);
  }, []);

  return {
    connectionInfo,
    updatePhase,
    updateSignalingConnected,
    updateWebRTCState,
    updateRemoteName,
    updateError,
    reset,
  };
}
