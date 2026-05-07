/**
 * Thin JS wrapper around the native `RNAudioRouter` module shipped by the
 * `withAudioRouter` Expo config plugin.
 *
 * Why this exists:
 *   - react-native-webrtc activates iOS AVAudioSession as PlayAndRecord +
 *     VoiceChat, which iOS routes to the receiver (earpiece) by default.
 *   - expo-av's `setAudioModeAsync` cannot override output routing.
 *   - react-native-webrtc 124.x exposes no speaker / routing API in JS or
 *     its iOS native bridge (only `audioSessionDidActivate`/`-Deactivate`).
 *
 * API:
 *   - `setSpeakerOn(on)` — one-shot override.
 *   - `startRouteLock()` / `stopRouteLock()` — reference-counted route-change
 *     observer that re-asserts the speaker override every time iOS
 *     renegotiates the route (e.g. during WebRTC reconnects). Use this for
 *     the lifetime of an audible session; the one-shot override doesn't
 *     survive renegotiation.
 *
 * Android: no-op for now. WebRTC on Android also routes to the earpiece in
 * MODE_IN_COMMUNICATION, but the user has only smoke-tested on iOS; a later
 * pass should add a sibling Kotlin module calling
 * `AudioManager.setSpeakerphoneOn(true)`.
 */
import { NativeModules, Platform } from 'react-native';
import { appLogger as log } from '../utils/logger';

const TAG = 'AudioRouter';

interface RNAudioRouterModule {
  setSpeakerOn(on: boolean): Promise<boolean>;
  startRouteLock(): Promise<number>;
  stopRouteLock(): Promise<number>;
}

const nativeModule: RNAudioRouterModule | undefined =
  NativeModules.RNAudioRouter;

export const AudioRouter = {
  /**
   * Force AVAudioSession output to the bottom loudspeaker (or revert to the
   * system default when `on` is false). No-op on Android for v1.
   *
   * Swallows errors (and logs them) — this is best-effort audio routing; if
   * the override fails we'd rather let the app keep running with suboptimal
   * routing than crash the screen.
   */
  async setSpeakerOn(on: boolean): Promise<void> {
    if (Platform.OS !== 'ios') return;
    if (!nativeModule) {
      log.warn(
        TAG,
        'RNAudioRouter native module unavailable — run `expo prebuild` to regenerate iOS native code',
      );
      return;
    }
    try {
      await nativeModule.setSpeakerOn(on);
      log.info(TAG, `Output port override: speaker=${on}`);
    } catch (err) {
      log.warn(TAG, 'setSpeakerOn failed', err);
    }
  },

  /**
   * Install a reference-counted route-change observer on the native side.
   * While the lock is held, iOS route-change notifications are inspected and
   * the speaker override is re-applied whenever the output port drifts away
   * from the built-in loudspeaker (which is what WebRTC does during
   * reconnects / SDP renegotiation).
   *
   * Each call increments the refcount. Pair every `startRouteLock()` with a
   * matching `stopRouteLock()`; the observer is only uninstalled when the
   * count reaches zero.
   *
   * iOS-only. No-op on Android and when the native module is missing.
   */
  async startRouteLock(): Promise<void> {
    if (Platform.OS !== 'ios') return;
    if (!nativeModule) {
      // Same rationale as setSpeakerOn — warn once, don't crash.
      log.warn(
        TAG,
        'RNAudioRouter native module unavailable — startRouteLock is a no-op',
      );
      return;
    }
    try {
      const count = await nativeModule.startRouteLock();
      log.info(TAG, `Route lock started (refcount=${count})`);
    } catch (err) {
      log.warn(TAG, 'startRouteLock failed', err);
    }
  },

  async stopRouteLock(): Promise<void> {
    if (Platform.OS !== 'ios') return;
    if (!nativeModule) return;
    try {
      const count = await nativeModule.stopRouteLock();
      log.info(TAG, `Route lock stopped (refcount=${count})`);
    } catch (err) {
      log.warn(TAG, 'stopRouteLock failed', err);
    }
  },
};
