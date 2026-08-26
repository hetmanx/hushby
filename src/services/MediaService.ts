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
  /**
   * The camera that is *actually* streaming right now -- the single source of
   * truth for anything that must match reality (e.g. mirroring the preview).
   * Deliberately not derived from the user's persisted preference: the two
   * drift apart whenever a switch fails or a preference changes before the
   * hardware follows.
   */
  private activeFacing: CameraFacing | null = null;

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
      this.activeFacing = facing;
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
   *
   * Resolves with the camera that is active afterwards. If the hardware
   * switch rejects, the previously active facing is left untouched.
   */
  async switchCameraInPlace(): Promise<CameraFacing> {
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
    this.activeFacing = this.activeFacing === 'front' ? 'back' : 'front';
    log.info(TAG, `Camera now active: ${this.activeFacing}`);
    return this.activeFacing;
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
      this.activeFacing = null;
      log.info(TAG, 'Capture stopped');
    }
  }

  /** Get the current local stream (or null) */
  getStream(): MediaStream | null {
    return this.localStream;
  }

  /** The camera actually streaming right now, or null if capture is stopped */
  getActiveFacing(): CameraFacing | null {
    return this.activeFacing;
  }
}
