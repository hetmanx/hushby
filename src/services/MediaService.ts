/**
 * Wraps react-native-webrtc's mediaDevices.getUserMedia for camera/mic capture.
 *
 * Uses getUserMedia (not expo-camera) because it returns a MediaStream
 * compatible with RTCPeerConnection. The local camera preview is displayed
 * using RTCView with the local stream URL.
 */
import { mediaDevices, MediaStream } from 'react-native-webrtc';
import type { CameraFacing } from '../types/settings';
import { MEDIA } from '../constants';
import { childLogger as log } from '../utils/logger';

const TAG = 'MediaService';

function facingToMode(facing: CameraFacing): 'user' | 'environment' {
  return facing === 'front' ? 'user' : 'environment';
}

export class MediaService {
  private localStream: MediaStream | null = null;

  /** Capture camera + mic with given constraints */
  async startCapture(facing: CameraFacing): Promise<MediaStream> {
    log.info(TAG, `Starting capture with ${facing} camera`);
    this.stopCapture();

    const constraints = {
      video: {
        facingMode: facingToMode(facing),
        width: { ideal: MEDIA.VIDEO_WIDTH },
        height: { ideal: MEDIA.VIDEO_HEIGHT },
        frameRate: { ideal: MEDIA.FRAME_RATE },
      },
      audio: true,
    };

    try {
      const stream = await mediaDevices.getUserMedia(constraints);
      this.localStream = stream as MediaStream;
      log.info(TAG, `Capture started: ${this.localStream.getTracks().length} tracks`);
      return this.localStream;
    } catch (err) {
      log.error(TAG, 'Failed to start capture', err);
      throw err;
    }
  }

  /**
   * Switch between front and back camera in-place using
   * react-native-webrtc's _switchCamera() on the video track.
   * This flips the hardware camera without replacing the track,
   * so no WebRTC renegotiation is needed.
   */
  async switchCameraInPlace(): Promise<void> {
    if (!this.localStream) {
      throw new Error('No active stream to switch camera on');
    }
    const videoTrack = this.localStream.getVideoTracks()[0];
    if (!videoTrack) {
      throw new Error('No video track found on stream');
    }
    log.info(TAG, 'Switching camera in-place via _switchCamera()');
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await (videoTrack as any)._switchCamera();
  }

  /** Stop all tracks and release the stream */
  stopCapture(): void {
    if (this.localStream) {
      this.localStream.getTracks().forEach((track) => {
        track.stop();
      });
      // Release on react-native-webrtc
      this.localStream.release();
      this.localStream = null;
      log.info(TAG, 'Capture stopped');
    }
  }

  /** Get the current local stream (or null) */
  getStream(): MediaStream | null {
    return this.localStream;
  }
}
