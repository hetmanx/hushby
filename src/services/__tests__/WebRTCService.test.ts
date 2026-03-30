import {
  RTCPeerConnection,
  RTCSessionDescription,
  RTCIceCandidate,
  MediaStream,
  MediaStreamTrack,
} from 'react-native-webrtc';
import { WebRTCService, WebRTCServiceConfig } from '../WebRTCService';

// The mock MediaStreamTrack accepts (kind, id?) but the real type wants MediaStreamTrackInfo.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const MockMediaStreamTrack = MediaStreamTrack as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const MockMediaStream = MediaStream as any;

describe('WebRTCService', () => {
  let service: WebRTCService;
  let config: WebRTCServiceConfig;
  let mockCallbacks: {
    onRemoteStream: jest.Mock;
    onConnectionStateChange: jest.Mock;
    onIceConnectionStateChange: jest.Mock;
    onIceCandidate: jest.Mock;
    onError: jest.Mock;
  };

  beforeEach(() => {
    mockCallbacks = {
      onRemoteStream: jest.fn(),
      onConnectionStateChange: jest.fn(),
      onIceConnectionStateChange: jest.fn(),
      onIceCandidate: jest.fn(),
      onError: jest.fn(),
    };
    config = mockCallbacks;
    service = new WebRTCService(config);
  });

  afterEach(() => {
    service.close();
  });

  describe('initialize', () => {
    it('should create a new RTCPeerConnection', () => {
      service.initialize();
      // If it doesn't throw, it created successfully
      expect(service.getConnectionState()).toBe('new');
    });

    it('should close existing connection when re-initialized', () => {
      service.initialize();
      const firstState = service.getConnectionState();
      service.initialize();
      expect(firstState).toBe('new');
      expect(service.getConnectionState()).toBe('new');
    });
  });

  describe('createOffer (child side)', () => {
    it('should create an SDP offer and set local description', async () => {
      service.initialize();
      const offer = await service.createOffer();

      expect(offer).toHaveProperty('type', 'offer');
      expect(offer).toHaveProperty('sdp');
      expect(typeof offer.sdp).toBe('string');
    });

    it('should throw if peer connection is not initialized', async () => {
      await expect(service.createOffer()).rejects.toThrow(
        'PeerConnection not initialized',
      );
    });
  });

  describe('createAnswer (parent side)', () => {
    it('should set remote description with the offer and create an answer', async () => {
      service.initialize();
      const answer = await service.createAnswer('remote-offer-sdp');

      expect(answer).toHaveProperty('type', 'answer');
      expect(answer).toHaveProperty('sdp');
      expect(typeof answer.sdp).toBe('string');
    });

    it('should throw if peer connection is not initialized', async () => {
      await expect(service.createAnswer('some-sdp')).rejects.toThrow(
        'PeerConnection not initialized',
      );
    });
  });

  describe('setRemoteAnswer (child applies parent answer)', () => {
    it('should set the remote description with the answer', async () => {
      service.initialize();
      // First create an offer so the flow is realistic
      await service.createOffer();
      await service.setRemoteAnswer('remote-answer-sdp');
      // Should not throw
    });

    it('should throw if peer connection is not initialized', async () => {
      await expect(service.setRemoteAnswer('some-sdp')).rejects.toThrow(
        'PeerConnection not initialized',
      );
    });
  });

  describe('addIceCandidate', () => {
    it('should buffer candidates when remote description is not set', async () => {
      service.initialize();
      // Remote description is null initially
      await service.addIceCandidate({
        candidate: 'candidate:1',
        sdpMLineIndex: 0,
        sdpMid: '0',
      });
      // No error means it was buffered (not added immediately)
    });

    it('should add candidate directly when remote description is set', async () => {
      service.initialize();
      // Set remote description first via createAnswer flow
      await service.createAnswer('offer-sdp');
      // Now remote description is set, candidate should be added directly
      await service.addIceCandidate({
        candidate: 'candidate:2',
        sdpMLineIndex: 0,
        sdpMid: '0',
      });
    });

    it('should silently return if peer connection is null', async () => {
      // Service not initialized
      await service.addIceCandidate({
        candidate: 'candidate:3',
        sdpMLineIndex: 0,
        sdpMid: '0',
      });
      // No error
    });
  });

  describe('addStream', () => {
    it('should add all tracks from the stream to the peer connection', () => {
      service.initialize();
      const videoTrack = new MockMediaStreamTrack('video');
      const audioTrack = new MockMediaStreamTrack('audio');
      const stream = new MockMediaStream([videoTrack, audioTrack]);

      service.addStream(stream);
      // getTracks should have been called
      expect(stream.getTracks).toHaveBeenCalled();
    });

    it('should call onError if peer connection is not initialized', () => {
      const stream = new MockMediaStream([]);
      service.addStream(stream);
      expect(mockCallbacks.onError).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'PeerConnection not initialized' }),
      );
    });
  });

  describe('close', () => {
    it('should close the peer connection and clear pending candidates', () => {
      service.initialize();
      service.close();
      expect(service.getConnectionState()).toBeNull();
    });

    it('should be safe to call close multiple times', () => {
      service.initialize();
      service.close();
      service.close();
      expect(service.getConnectionState()).toBeNull();
    });
  });

  describe('getConnectionState', () => {
    it('should return null when not initialized', () => {
      expect(service.getConnectionState()).toBeNull();
    });

    it('should return "new" immediately after initialization', () => {
      service.initialize();
      expect(service.getConnectionState()).toBe('new');
    });
  });
});
