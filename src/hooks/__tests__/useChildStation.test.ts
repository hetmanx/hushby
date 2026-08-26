import { renderHook, waitFor } from '@testing-library/react-native';
import { mediaDevices } from 'react-native-webrtc';
import { useChildStation } from '../useChildStation';
import type { CameraFacing } from '../../types/settings';

jest.mock('../../services/WebRTCService', () => ({
  WebRTCService: jest.fn().mockImplementation(() => ({
    initialize: jest.fn(),
    addStream: jest.fn(),
    createOffer: jest.fn().mockResolvedValue({ type: 'offer', sdp: 'mock-sdp' }),
    setRemoteAnswer: jest.fn(),
    addIceCandidate: jest.fn(),
    close: jest.fn(),
  })),
}));

jest.mock('../../services/SignalingServer', () => ({
  SignalingServer: jest.fn().mockImplementation(() => ({
    start: jest.fn().mockResolvedValue(undefined),
    stop: jest.fn(),
    send: jest.fn(),
  })),
}));

jest.mock('../../services/DiscoveryAdvertiser', () => ({
  DiscoveryAdvertiser: jest.fn().mockImplementation(() => ({
    publish: jest.fn(),
    destroy: jest.fn(),
  })),
}));

jest.mock('../../services/AudioRouter', () => ({
  AudioRouter: {
    setSpeakerOn: jest.fn().mockResolvedValue(undefined),
    startRouteLock: jest.fn().mockResolvedValue(undefined),
    stopRouteLock: jest.fn().mockResolvedValue(undefined),
  },
}));

jest.mock('../../utils/logger', () => ({
  childLogger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
  parentLogger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
  appLogger: { debug: jest.fn(), info: jest.fn(), warn: jest.fn(), error: jest.fn() },
}));

interface Props {
  facing: CameraFacing;
  ready: boolean;
}

function render(initialProps: Props) {
  return renderHook(
    ({ facing, ready }: Props) => useChildStation(facing, ready),
    { initialProps },
  );
}

/** The stream handed back by the first getUserMedia call. */
async function firstStream() {
  return (mediaDevices.getUserMedia as jest.Mock).mock.results[0].value;
}

describe('useChildStation camera facing', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should not start capture before settings have loaded', () => {
    render({ facing: 'back', ready: false });

    expect(mediaDevices.getUserMedia).not.toHaveBeenCalled();
  });

  // Regression: settings load asynchronously from AsyncStorage, so the first
  // render always carries the DEFAULT_SETTINGS facing ('back'). Capture must
  // wait for the real persisted preference instead of latching the default.
  it('should start capture with the loaded preference, not the pre-load default', async () => {
    const { result, rerender } = render({ facing: 'back', ready: false });

    // AsyncStorage resolves: the persisted preference is actually 'front'.
    rerender({ facing: 'front', ready: true });

    await waitFor(() => {
      expect(result.current.activeFacing).toBe('front');
    });
    expect(mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
    expect(mediaDevices.getUserMedia).toHaveBeenCalledWith(
      expect.objectContaining({
        video: expect.objectContaining({ facingMode: 'user' }),
      }),
    );
  });

  it('should report the camera that is actually running', async () => {
    const { result } = render({ facing: 'back', ready: true });

    await waitFor(() => {
      expect(result.current.activeFacing).toBe('back');
    });
  });

  it('should switch in place when the preference changes mid-session', async () => {
    const { result, rerender } = render({ facing: 'back', ready: true });
    await waitFor(() => {
      expect(result.current.activeFacing).toBe('back');
    });

    rerender({ facing: 'front', ready: true });

    await waitFor(() => {
      expect(result.current.activeFacing).toBe('front');
    });
    // Switched on the live track — no re-capture, so no renegotiation.
    expect(mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('should keep reporting the old camera when the hardware switch fails', async () => {
    const { result, rerender } = render({ facing: 'back', ready: true });
    await waitFor(() => {
      expect(result.current.activeFacing).toBe('back');
    });

    const stream = await firstStream();
    const videoTrack = stream.getVideoTracks()[0];
    videoTrack._switchCamera.mockRejectedValue(new Error('camera busy'));

    rerender({ facing: 'front', ready: true });

    await waitFor(() => {
      expect(videoTrack._switchCamera).toHaveBeenCalled();
    });
    expect(result.current.activeFacing).toBe('back');
  });
});
