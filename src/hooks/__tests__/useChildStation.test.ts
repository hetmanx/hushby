import { renderHook, waitFor, act } from '@testing-library/react-native';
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

  it('should flip the live track and report the new camera', async () => {
    const { result } = render({ facing: 'back', ready: true });
    await waitFor(() => {
      expect(result.current.activeFacing).toBe('back');
    });

    let next: CameraFacing | null = null;
    await act(async () => {
      next = await result.current.switchCamera();
    });

    expect(next).toBe('front');
    expect(result.current.activeFacing).toBe('front');
    // Switched on the live track -- no re-capture, so no renegotiation.
    expect(mediaDevices.getUserMedia).toHaveBeenCalledTimes(1);
  });

  it('should report null and keep the old camera when the switch fails', async () => {
    const { result } = render({ facing: 'back', ready: true });
    await waitFor(() => {
      expect(result.current.activeFacing).toBe('back');
    });

    const stream = await firstStream();
    stream.getVideoTracks()[0]._switchCamera.mockRejectedValueOnce(
      new Error('camera busy'),
    );

    let next: CameraFacing | null = 'front';
    await act(async () => {
      next = await result.current.switchCamera();
    });

    expect(next).toBeNull();
    expect(result.current.activeFacing).toBe('back');
  });

  // Regression: a failed switch used to wedge the flip button permanently.
  // The caller derived its target from the persisted preference, so after a
  // failure the next tap recomputed the same value, no prop changed, and the
  // reconcile effect never re-ran. Every call must reach the hardware again.
  it('should retry the hardware switch after a failure', async () => {
    const { result } = render({ facing: 'back', ready: true });
    await waitFor(() => {
      expect(result.current.activeFacing).toBe('back');
    });

    const stream = await firstStream();
    const videoTrack = stream.getVideoTracks()[0];
    videoTrack._switchCamera.mockRejectedValueOnce(new Error('camera busy'));

    await act(async () => {
      await result.current.switchCamera();
    });
    expect(result.current.activeFacing).toBe('back');

    await act(async () => {
      await result.current.switchCamera();
    });

    expect(videoTrack._switchCamera).toHaveBeenCalledTimes(2);
    expect(result.current.activeFacing).toBe('front');
  });
  // The hook is a pure mechanism: it never drives the camera off the
  // preference prop. Reconciling a preference change is the screen's job
  // (app/child/index.tsx), which owns the failure-revert that keeps a failed
  // switch from wedging the retry.
  it('should not auto-switch when the preference prop changes', async () => {
    const { result, rerender } = render({ facing: 'back', ready: true });
    await waitFor(() => {
      expect(result.current.activeFacing).toBe('back');
    });
    const videoTrack = (await firstStream()).getVideoTracks()[0];

    rerender({ facing: 'front', ready: true });
    await act(async () => {
      await Promise.resolve();
    });

    expect(videoTrack._switchCamera).not.toHaveBeenCalled();
    expect(result.current.activeFacing).toBe('back');
  });
  // Regression: unmounting while getUserMedia was still in flight left the
  // camera and mic running. stopStation() ran against a MediaService whose
  // localStream was still null, so its stopCapture() was a no-op and the
  // stream that arrived afterwards was never released.
  it('should release the camera if unmounted mid-capture', async () => {
    const { unmount } = render({ facing: 'back', ready: true });

    unmount();

    const stream = await firstStream();
    await act(async () => {
      await Promise.resolve();
    });

    expect(stream.release).toHaveBeenCalled();
    stream.getTracks().forEach((t: { stop: jest.Mock }) => {
      expect(t.stop).toHaveBeenCalled();
    });
  });
});
