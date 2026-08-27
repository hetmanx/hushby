/**
 * Camera + microphone permission request/check.
 * On mount, seeds state from the OS so already-granted users skip the in-app
 * "Grant Access" screen. Uses react-native-webrtc's getUserMedia to trigger
 * the first-time OS prompt.
 */
import { useState, useCallback, useEffect } from 'react';
import { Platform, Linking, AppState } from 'react-native';
import { mediaDevices } from 'react-native-webrtc';
import { Camera } from 'expo-camera';
import { Audio } from 'expo-av';
import { appLogger as log } from '../utils/logger';

const TAG = 'usePermissions';

type PermissionStatus = 'undetermined' | 'granted' | 'denied';

export interface PermissionState {
  camera: PermissionStatus;
  microphone: PermissionStatus;
  allGranted: boolean;
}

const INITIAL_STATE: PermissionState = {
  camera: 'undetermined',
  microphone: 'undetermined',
  allGranted: false,
};

const mapStatus = (status: string): PermissionStatus =>
  status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined';

export function usePermissions() {
  const [state, setState] = useState<PermissionState>(INITIAL_STATE);
  const [ready, setReady] = useState(false);

  /** Read the live permission status from the OS into state. */
  const check = useCallback(async () => {
    try {
      const [cam, mic] = await Promise.all([
        Camera.getCameraPermissionsAsync(),
        Audio.getPermissionsAsync(),
      ]);
      const camera = mapStatus(cam.status);
      const microphone = mapStatus(mic.status);
      setState({
        camera,
        microphone,
        allGranted: camera === 'granted' && microphone === 'granted',
      });
    } catch (err) {
      log.warn(TAG, 'Failed to read permission status', err);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    check().finally(() => {
      if (!cancelled) setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, [check]);

  // Re-read on foreground: the user may have granted access in the OS
  // Settings app, which gives us no callback. Without this the screen stays
  // on the denied state until the app is force-quit.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'active') void check();
    });
    return () => sub.remove();
  }, [check]);

  const request = useCallback(async () => {
    log.info(TAG, 'Requesting camera + microphone permissions');
    try {
      // getUserMedia triggers the OS permission prompt on first call.
      // We request a minimal stream just to trigger the prompt, then release it.
      const stream = await mediaDevices.getUserMedia({
        video: true,
        audio: true,
      });

      // Release the test stream immediately
      stream.getTracks().forEach((track: { stop: () => void }) => track.stop());
      (stream as unknown as { release: () => void }).release?.();

      setState({
        camera: 'granted',
        microphone: 'granted',
        allGranted: true,
      });
      log.info(TAG, 'Permissions granted');
    } catch (err) {
      // Don't assume denial: getUserMedia also rejects when the device is
      // busy or the audio session is being reconfigured. Ask the OS what the
      // real status is instead of stranding a granted user on the denied
      // screen with no way back.
      log.error(TAG, 'Permission request failed', err);
      await check();
    }
  }, [check]);

  const openSettings = useCallback(() => {
    if (Platform.OS === 'ios') {
      Linking.openURL('app-settings:');
    } else {
      Linking.openSettings();
    }
  }, []);

  return { state, request, openSettings, ready, refresh: check };
}
