import { mediaDevices, MediaStream, MediaStreamTrack } from 'react-native-webrtc';
import { MediaService } from '../MediaService';

// The mock MediaStreamTrack accepts (kind, id?) but the real type wants MediaStreamTrackInfo.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const MockMediaStreamTrack = MediaStreamTrack as any;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const MockMediaStream = MediaStream as any;

// Mock the logger to suppress output during tests
jest.mock('../../utils/logger', () => ({
  childLogger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
  parentLogger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
  appLogger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('MediaService', () => {
  let service: MediaService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new MediaService();
  });

  afterEach(() => {
    service.stopCapture();
  });

  describe('startCapture', () => {
    it('should call getUserMedia with correct constraints for back camera', async () => {
      const stream = await service.startCapture('back');
      expect(mediaDevices.getUserMedia).toHaveBeenCalledWith(
        expect.objectContaining({
          video: expect.objectContaining({
            facingMode: 'environment',
          }),
          audio: true,
        }),
      );
      expect(stream).toBeInstanceOf(MediaStream);
    });

    it('should call getUserMedia with correct constraints for front camera', async () => {
      const stream = await service.startCapture('front');
      expect(mediaDevices.getUserMedia).toHaveBeenCalledWith(
        expect.objectContaining({
          video: expect.objectContaining({
            facingMode: 'user',
          }),
          audio: true,
        }),
      );
      expect(stream).toBeInstanceOf(MediaStream);
    });

    it('should stop existing capture before starting a new one', async () => {
      const stream1 = await service.startCapture('back');
      const stream2 = await service.startCapture('front');

      // getUserMedia called twice
      expect(mediaDevices.getUserMedia).toHaveBeenCalledTimes(2);
      // First stream's tracks should have been stopped
      expect(stream1.release).toHaveBeenCalled();
    });

    it('should throw if getUserMedia fails', async () => {
      (mediaDevices.getUserMedia as jest.Mock).mockRejectedValueOnce(
        new Error('Permission denied'),
      );
      await expect(service.startCapture('back')).rejects.toThrow(
        'Permission denied',
      );
    });
  });

  describe('stopCapture', () => {
    it('should stop all tracks and release the stream', async () => {
      const stream = await service.startCapture('back');
      service.stopCapture();

      expect(stream.getTracks).toHaveBeenCalled();
      expect(stream.release).toHaveBeenCalled();
      expect(service.getStream()).toBeNull();
    });

    it('should be safe to call stopCapture when no stream exists', () => {
      // Should not throw
      service.stopCapture();
      expect(service.getStream()).toBeNull();
    });
  });

  describe('switchCameraInPlace', () => {
    it('should call _switchCamera on the video track', async () => {
      const stream = await service.startCapture('back');
      await service.switchCameraInPlace();

      const videoTracks = stream.getVideoTracks();
      expect(videoTracks[0]._switchCamera).toHaveBeenCalled();
    });

    it('should throw if no stream is active', async () => {
      await expect(service.switchCameraInPlace()).rejects.toThrow(
        'No active stream to switch camera on',
      );
    });

    it('should throw if no video track exists on the stream', async () => {
      // Create a stream with only audio
      const audioOnly = new MockMediaStream([new MockMediaStreamTrack('audio')]);
      (mediaDevices.getUserMedia as jest.Mock).mockResolvedValueOnce(audioOnly);

      await service.startCapture('back');
      await expect(service.switchCameraInPlace()).rejects.toThrow(
        'No video track found on stream',
      );
    });
  });

  describe('getStream', () => {
    it('should return null before capture starts', () => {
      expect(service.getStream()).toBeNull();
    });

    it('should return the active stream after capture', async () => {
      const stream = await service.startCapture('back');
      expect(service.getStream()).toBe(stream);
    });
  });
  describe('active facing (single source of truth)', () => {
    it('should report no active facing before capture starts', () => {
      expect(service.getActiveFacing()).toBeNull();
    });

    it('should report the facing that capture actually started with', async () => {
      await service.startCapture('back');
      expect(service.getActiveFacing()).toBe('back');

      await service.startCapture('front');
      expect(service.getActiveFacing()).toBe('front');
    });

    it('should clear active facing when capture stops', async () => {
      await service.startCapture('front');
      service.stopCapture();
      expect(service.getActiveFacing()).toBeNull();
    });

    it('should not report an active facing when startCapture fails', async () => {
      (mediaDevices.getUserMedia as jest.Mock).mockRejectedValueOnce(
        new Error('Permission denied'),
      );
      await expect(service.startCapture('front')).rejects.toThrow();
      expect(service.getActiveFacing()).toBeNull();
    });

    it('should flip active facing only after the hardware switch resolves', async () => {
      await service.startCapture('back');
      const next = await service.switchCameraInPlace();

      expect(next).toBe('front');
      expect(service.getActiveFacing()).toBe('front');
    });

    it('should keep the previous active facing when the hardware switch fails', async () => {
      const stream = await service.startCapture('back');
      const videoTrack = stream.getVideoTracks()[0];
      (videoTrack._switchCamera as jest.Mock).mockRejectedValueOnce(
        new Error('camera busy'),
      );

      await expect(service.switchCameraInPlace()).rejects.toThrow('camera busy');
      expect(service.getActiveFacing()).toBe('back');
    });
  });
});
