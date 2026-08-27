import { renderHook, act, waitFor } from '@testing-library/react-native';
import { useParentStation } from '../useParentStation';
import type { DiscoveredService } from '../../types/discovery';

/** Captured constructor args, so tests can drive the service callbacks. */
const webrtcCalls: any[] = [];
const signalingCalls: any[] = [];

jest.mock('../../services/WebRTCService', () => ({
  WebRTCService: jest.fn().mockImplementation((cfg: any) => {
    webrtcCalls.push(cfg);
    return {
      initialize: jest.fn(),
      addStream: jest.fn(),
      createAnswer: jest.fn().mockResolvedValue({ type: 'answer', sdp: 'sdp' }),
      setRemoteAnswer: jest.fn(),
      addIceCandidate: jest.fn(),
      close: jest.fn(),
    };
  }),
}));

jest.mock('../../services/SignalingClient', () => ({
  SignalingClient: jest.fn().mockImplementation((cfg: any) => {
    signalingCalls.push(cfg);
    return { connect: jest.fn(), disconnect: jest.fn(), send: jest.fn() };
  }),
}));

jest.mock('../../services/DiscoveryBrowser', () => ({
  DiscoveryBrowser: jest.fn().mockImplementation(() => ({
    startScan: jest.fn(),
    stopScan: jest.fn(),
    destroy: jest.fn(),
  })),
}));

jest.mock('../../utils/logger', () => ({
  childLogger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
  parentLogger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
  appLogger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

const SERVICE: DiscoveredService = {
  name: 'hushby-iPhone',
  ip: '192.168.1.20',
  port: 8080,
} as DiscoveredService;

/** A remote stream whose audio track starts enabled, as a real one does. */
function makeStream() {
  const audio = { kind: 'audio', enabled: true, stop: jest.fn() };
  return {
    audioTrack: audio,
    stream: {
      getAudioTracks: () => [audio],
      getTracks: () => [audio],
      toURL: () => 'mock://remote',
    },
  };
}

describe('useParentStation', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    webrtcCalls.length = 0;
    signalingCalls.length = 0;
  });

  // Regression: toggleMute disabled the tracks of the stream that existed at
  // the time. A reconnect delivers a brand-new stream with enabled tracks, so
  // audio from the baby's room resumed while the button still read "muted".
  it('should apply the current mute state to a stream that arrives later', async () => {
    const { result } = renderHook(() => useParentStation());

    act(() => {
      result.current.connectToService(SERVICE);
    });
    act(() => {
      result.current.toggleMute();
    });
    expect(result.current.isMuted).toBe(true);

    // The offer handler builds the peer connection; drive its onRemoteStream.
    await act(async () => {
      await signalingCalls[0].onMessage({ type: 'offer', sdp: 'remote-sdp' });
    });

    const { audioTrack, stream } = makeStream();
    act(() => {
      webrtcCalls[webrtcCalls.length - 1].onRemoteStream(stream);
    });

    expect(audioTrack.enabled).toBe(false);
  });

  it('should leave a later stream audible when not muted', async () => {
    const { result } = renderHook(() => useParentStation());

    act(() => {
      result.current.connectToService(SERVICE);
    });
    await act(async () => {
      await signalingCalls[0].onMessage({ type: 'offer', sdp: 'remote-sdp' });
    });

    const { audioTrack, stream } = makeStream();
    act(() => {
      webrtcCalls[webrtcCalls.length - 1].onRemoteStream(stream);
    });

    expect(audioTrack.enabled).toBe(true);
  });

  // Regression: the disconnect grace timer was not cleared when ICE later
  // reported `failed`, so two reconnects were scheduled. The second tore down
  // the connection the first had just re-established, and both burned an
  // attempt from the retry budget.
  it('should schedule only one reconnect when disconnected is followed by failed', async () => {
    jest.useFakeTimers();
    try {
      const { result } = renderHook(() => useParentStation());

      act(() => {
        result.current.connectToService(SERVICE);
      });
      const clientsAfterConnect = signalingCalls.length;

      await act(async () => {
        await signalingCalls[0].onMessage({ type: 'offer', sdp: 'remote-sdp' });
      });
      const webrtc = webrtcCalls[webrtcCalls.length - 1];

      act(() => {
        webrtc.onConnectionStateChange('disconnected');
      });
      act(() => {
        webrtc.onConnectionStateChange('failed');
      });

      act(() => {
        jest.advanceTimersByTime(60_000);
      });

      // One reconnect => exactly one additional SignalingClient.
      expect(signalingCalls.length).toBe(clientsAfterConnect + 1);
    } finally {
      jest.useRealTimers();
    }
  });

  // Regression: tapping a second station left the first client connected, so
  // that child sat in `signaling` forever waiting for a parent that had gone.
  it('should disconnect the previous signaling client when switching stations', async () => {
    const { result } = renderHook(() => useParentStation());

    act(() => {
      result.current.connectToService(SERVICE);
    });
    const firstClient = (
      jest.requireMock('../../services/SignalingClient').SignalingClient as jest.Mock
    ).mock.results[0].value;

    act(() => {
      result.current.connectToService({ ...SERVICE, name: 'hushby-Other' });
    });

    await waitFor(() => {
      expect(firstClient.disconnect).toHaveBeenCalled();
    });
  });
});
