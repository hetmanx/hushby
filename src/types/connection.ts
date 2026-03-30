/**
 * Unified connection state tracked across the signaling + WebRTC layers.
 */

export type ConnectionPhase =
  | 'idle'
  | 'discovering'
  | 'advertising'
  | 'signaling'
  | 'connecting'
  | 'connected'
  | 'reconnecting'
  | 'failed'
  | 'closed';

export interface ConnectionInfo {
  phase: ConnectionPhase;
  remoteName: string | null;
  signalingConnected: boolean;
  webrtcState: WebRTCState;
  error: string | null;
}

export interface WebRTCState {
  iceConnectionState: RTCIceConnectionState;
  connectionState: RTCPeerConnectionState;
}

/**
 * react-native-webrtc re-exports these, but we define them here
 * so types/ has no dependency on native modules.
 */
export type RTCIceConnectionState =
  | 'new'
  | 'checking'
  | 'connected'
  | 'completed'
  | 'failed'
  | 'disconnected'
  | 'closed';

export type RTCPeerConnectionState =
  | 'new'
  | 'connecting'
  | 'connected'
  | 'disconnected'
  | 'failed'
  | 'closed';

export const DEFAULT_CONNECTION_INFO: ConnectionInfo = {
  phase: 'idle',
  remoteName: null,
  signalingConnected: false,
  webrtcState: {
    iceConnectionState: 'new',
    connectionState: 'new',
  },
  error: null,
};
