/**
 * Manual mock for react-native-webrtc.
 * Simulates RTCPeerConnection, MediaStream, and related WebRTC classes
 * so that services can be tested in a Node/Jest environment.
 */

export class RTCPeerConnection {
  localDescription: { type: string; sdp: string } | null = null;
  remoteDescription: { type: string; sdp: string } | null = null;
  connectionState = 'new';
  iceConnectionState = 'new';

  onicecandidate: ((event: { candidate: RTCIceCandidateInit | null }) => void) | null = null;
  ontrack: ((event: { streams: MediaStream[] }) => void) | null = null;
  onconnectionstatechange: (() => void) | null = null;
  oniceconnectionstatechange: (() => void) | null = null;

  createOffer = jest.fn().mockResolvedValue({ type: 'offer', sdp: 'mock-offer-sdp' });
  createAnswer = jest.fn().mockResolvedValue({ type: 'answer', sdp: 'mock-answer-sdp' });

  setLocalDescription = jest.fn().mockImplementation(async (desc: { type: string; sdp: string }) => {
    this.localDescription = desc;
  });

  setRemoteDescription = jest.fn().mockImplementation(async (desc: { type: string; sdp: string }) => {
    this.remoteDescription = desc;
  });

  addIceCandidate = jest.fn().mockResolvedValue(undefined);
  addTrack = jest.fn();
  close = jest.fn();
  getSenders = jest.fn().mockReturnValue([]);
}

interface RTCIceCandidateInit {
  candidate: string;
  sdpMLineIndex?: number | null;
  sdpMid?: string | null;
}

export class MediaStream {
  id = 'mock-stream-id';
  active = true;

  private _tracks: MediaStreamTrack[] = [];

  constructor(tracks?: MediaStreamTrack[]) {
    if (tracks) {
      this._tracks = tracks;
    }
  }

  getTracks = jest.fn().mockImplementation(() => this._tracks);
  getVideoTracks = jest.fn().mockImplementation(() =>
    this._tracks.filter((t) => t.kind === 'video'),
  );
  getAudioTracks = jest.fn().mockImplementation(() =>
    this._tracks.filter((t) => t.kind === 'audio'),
  );
  toURL = jest.fn().mockReturnValue('mock-stream-url');
  release = jest.fn();
}

export class MediaStreamTrack {
  id: string;
  kind: 'audio' | 'video';
  enabled = true;

  constructor(kind: 'audio' | 'video', id?: string) {
    this.kind = kind;
    this.id = id ?? `mock-${kind}-track`;
  }

  stop = jest.fn();
  _switchCamera = jest.fn().mockResolvedValue(undefined);
}

/** Factory for creating a mock stream with default video + audio tracks */
function createMockStream(): MediaStream {
  const videoTrack = new MediaStreamTrack('video');
  const audioTrack = new MediaStreamTrack('audio');
  return new MediaStream([videoTrack, audioTrack]);
}

export const mediaDevices = {
  getUserMedia: jest.fn().mockImplementation(async () => createMockStream()),
};

export class RTCSessionDescription {
  type: string;
  sdp: string;
  constructor({ type, sdp }: { type: string; sdp: string }) {
    this.type = type;
    this.sdp = sdp;
  }
}

export class RTCIceCandidate {
  candidate: string;
  sdpMLineIndex?: number | null;
  sdpMid?: string | null;
  constructor(init: { candidate: string; sdpMLineIndex?: number | null; sdpMid?: string | null }) {
    this.candidate = init.candidate;
    this.sdpMLineIndex = init.sdpMLineIndex;
    this.sdpMid = init.sdpMid;
  }
}

export class RTCView {
  // Stub for JSX rendering
}
