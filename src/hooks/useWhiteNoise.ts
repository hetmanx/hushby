/**
 * White / pink noise playback hook.
 *
 * Module-level singleton so every mounted `<WhiteNoiseControl />` — or any
 * other consumer — sees the same playback state without a React Context.
 *
 * - Eager-loads BOTH noise assets on first hook mount (iter 7) AND warms
 *   each through one silent play-pause cycle (iter 8) so expo-av's mixer
 *   slot is acquired before WebRTC ever activates PlayAndRecord +
 *   VoiceProcessingIO; an `Audio.Sound` whose first `playAsync` lands
 *   after that point silently fails to output.
 * - Runs `Audio.setAudioModeAsync` exactly once (first preload / first play).
 * - `play(type)` switches atomically: pauses the current sound (awaiting the
 *   pause to actually complete), resets its playhead, then plays the new.
 * - `stop()` pauses (keeps the sound loaded for fast restart).
 * - Rapid-tap serialization: a monotonically-increasing `requestId` guards
 *   in-flight transitions, so if the user taps Pink while White's
 *   `createAsync` is still loading, the stale transition is superseded and
 *   White's `playAsync` is never called.
 * - Deliberately does NOT take AudioRouter's route lock. That lock forces
 *   PlayAndRecord + speaker override, which exists to undo what WebRTC does
 *   to the session — it is useChildStation's business, taken while a session
 *   is live. Taking it here yanked playback off AirPods or a Bluetooth
 *   speaker onto the phone's loudspeaker (and re-asserted on every later
 *   route change), and put the session into a recording category for
 *   something that records nothing, lighting the iOS mic indicator.
 * - Not persisted across app launches.
 */
import { useEffect, useState } from 'react';
import {
  Audio,
  InterruptionModeIOS,
  InterruptionModeAndroid,
} from 'expo-av';
import type { AVPlaybackStatus } from 'expo-av';
import { appLogger as log } from '../utils/logger';

const TAG = 'useWhiteNoise';

export type NoiseType = 'white' | 'pink';

// Software volume multiplier applied after Audio.Sound loads.
// Baked file amplitude is volume=0.6 (ffmpeg), but iOS PlayAndRecord
// session — which WebRTC activates on pairing — does not apply
// Playback's dynamic-range compression, making the same PCM sound
// noticeably louder. Cap the software volume at 0.5 so the perceived
// level stays consistent before/after pairing. Users can go higher
// via hardware volume buttons.
const WHITE_NOISE_VOLUME = 0.5;

// Asset map — require() so Metro bundles the files.
const ASSETS: Record<NoiseType, number> = {
  white: require('../../assets/audio/white-noise-loop-30s.mp3'),
  pink: require('../../assets/audio/pink-noise-loop-30s.mp3'),
};

// Module-level singleton state.
const sounds = new Map<NoiseType, Audio.Sound>();
const subscribers = new Set<() => void>();
let current: NoiseType | null = null;
let audioModeConfigured = false;
// Serialize play/stop transitions so rapid taps can't race each other.
let transition: Promise<void> = Promise.resolve();
// Monotonic token for the most recent play/stop request. Lets an in-flight
// transition detect that it has been superseded (e.g. by a later tap) and
// abort before calling `playAsync` on an outdated sound.
let requestSeq = 0;
// Iter-7 + iter-8: pre-load both noise assets on first hook mount AND
// briefly warm them up (play-at-volume-0 → pause) so expo-av's audio
// output chain is fully active before WebRTC ever flips the
// AVAudioSession to PlayAndRecord + VoiceProcessingIO. `createAsync` alone
// reserves the asset but does NOT acquire a mixer render slot — the FIRST
// `playAsync` does. If that first play happens after WebRTC's VPIO has
// taken over the I/O endpoint, expo-av can't acquire a slot and the sound
// is silent (iter-7's remaining symptom (a): no pill tap pre-pair → no
// audio post-pair, even with both Sounds preloaded). Warming each Sound
// through one play-pause cycle pre-pair establishes the slot up front;
// pausing leaves it reserved so the user-initiated playAsync later just
// resumes into an already-active output chain.
let eagerLoadStarted = false;
// True while an enqueued transition is mutating playback. Playback status
// callbacks fire for our own pause/play too, so the interruption detector in
// `getOrLoad` must ignore them while we are the ones doing the changing.
let inTransition = false;

function notify(): void {
  for (const fn of subscribers) {
    fn();
  }
}

async function configureAudioModeOnce(): Promise<void> {
  if (audioModeConfigured) return;
  try {
    await Audio.setAudioModeAsync({
      playsInSilentModeIOS: true,
      staysActiveInBackground: true,
      interruptionModeIOS: InterruptionModeIOS.MixWithOthers,
      shouldDuckAndroid: false,
      interruptionModeAndroid: InterruptionModeAndroid.DoNotMix,
    });
    audioModeConfigured = true;
    log.info(TAG, 'Audio mode configured');
  } catch (err) {
    log.error(TAG, 'Failed to configure audio mode', err);
    throw err;
  }
}

/**
 * Silence whatever is playing. Resolves true when the old sound is definitely
 * quiet -- callers must not start a second sound otherwise, because `current`
 * only ever names one of them and stop() could then never silence the other.
 */
async function pauseCurrentIfAny(): Promise<boolean> {
  if (current === null) return true;
  const sound = sounds.get(current);
  if (!sound) return true;
  try {
    // Await the pause so the audio buffer has actually stopped emitting
    // before we start the next track. On some iOS versions `pauseAsync`
    // returns before the hardware catches up, which caused the audible
    // overlap the user saw on rapid pill taps.
    await sound.pauseAsync();
    // Reset the playhead so the next resume starts from the loop origin
    // rather than wherever we paused. Minor UX polish + makes the gapless
    // transition feel deterministic.
    await sound.setPositionAsync(0);
    return true;
  } catch (err) {
    log.warn(TAG, `Failed to pause ${current}`, err);
    // Last resort -- stopAsync also halts playback and rewinds. Previously a
    // failed pause was swallowed and the caller started a second sound on
    // top, leaving two loops audible with no way to silence the older one.
    try {
      await sound.stopAsync();
      return true;
    } catch (stopErr) {
      log.error(TAG, `Failed to stop ${current}`, stopErr);
      return false;
    }
  }
}

async function getOrLoad(type: NoiseType): Promise<Audio.Sound> {
  const existing = sounds.get(type);
  if (existing) return existing;
  log.info(TAG, `Loading ${type} noise asset`);
  const { sound } = await Audio.Sound.createAsync(ASSETS[type], {
    isLooping: true,
    shouldPlay: false,
  });
  // Cap software volume right after load to compensate for iOS's gain
  // jump between Playback and PlayAndRecord sessions (WebRTC flips us to
  // PlayAndRecord on pairing). See WHITE_NOISE_VOLUME comment above.
  try {
    await sound.setVolumeAsync(WHITE_NOISE_VOLUME);
  } catch (err) {
    log.warn(TAG, `Failed to set volume for ${type}`, err);
  }
  // Detect the sound stopping without us asking -- an iOS interruption (a
  // phone call, another app taking the session). Without this, `current`
  // stays set, the pill keeps claiming to play, and tapping it calls stop()
  // rather than restarting, so recovery took two taps and looked broken.
  if (typeof sound.setOnPlaybackStatusUpdate === 'function') {
    sound.setOnPlaybackStatusUpdate((status: AVPlaybackStatus) => {
      if (inTransition) return;
      if (current !== type) return;
      const stillPlaying = status.isLoaded && status.isPlaying;
      if (stillPlaying) return;
      log.info(TAG, `${type} stopped outside our control -- clearing state`);
      current = null;
      notify();
    });
  }

  sounds.set(type, sound);
  return sound;
}

async function playInternal(type: NoiseType, myRequest: number): Promise<void> {
  // Token was claimed synchronously by the caller (before enqueue) so that a
  // subsequent `play`/`stop` call which fires while this transition is still
  // queued bumps `requestSeq` — and we notice the mismatch below and bail
  // before touching audio. Without this, the enqueue chain would guarantee
  // white's `playAsync` runs to completion before pink's call even starts.
  if (myRequest !== requestSeq) {
    log.info(TAG, `Superseded before start (${type})`);
    return;
  }
  if (current === type) {
    // Normally a no-op, but if an interruption stopped the sound without a
    // status update reaching us, `current` is stale and returning here would
    // leave the user unable to restart from the pill.
    const existing = sounds.get(type);
    if (!existing) return;
    try {
      const status = await existing.getStatusAsync();
      if (status.isLoaded && status.isPlaying) return;
      log.info(TAG, `${type} marked current but silent -- restarting`);
    } catch (err) {
      log.warn(TAG, `Could not read status for ${type}, restarting`, err);
    }
  }

  await configureAudioModeOnce();
  if (myRequest !== requestSeq) {
    log.info(TAG, `Superseded before pause (${type})`);
    return;
  }

  if (!(await pauseCurrentIfAny())) {
    log.error(TAG, `Not starting ${type}: ${current} could not be silenced`);
    return;
  }
  if (myRequest !== requestSeq) {
    log.info(TAG, `Superseded after pause (${type})`);
    return;
  }

  try {
    const sound = await getOrLoad(type);
    // `createAsync` for a not-yet-cached asset can take hundreds of ms on
    // cold Metro bundles. If a later tap bumped `requestSeq` while we were
    // waiting, the user has already chosen a different type (or stopped) —
    // don't call `playAsync` on a now-stale sound.
    if (myRequest !== requestSeq) {
      log.info(TAG, `Superseded after load (${type}) — not playing`);
      return;
    }
    await sound.playAsync();
    if (myRequest !== requestSeq) {
      // Very unlikely — user tapped between playAsync resolving and us
      // recording `current`. Pause the sound we just started to avoid
      // leaving the wrong track audible.
      log.info(TAG, `Superseded after play (${type}) — pausing`);
      try {
        await sound.pauseAsync();
      } catch (pauseErr) {
        log.warn(TAG, `Failed to pause superseded ${type}`, pauseErr);
      }
      return;
    }
    current = type;
    log.info(TAG, `Playing ${type} noise`);
    notify();
  } catch (err) {
    log.error(TAG, `Failed to play ${type}`, err);
    throw err;
  }
}

async function stopInternal(myRequest: number): Promise<void> {
  // If a later `play` or `stop` bumped the token while we waited in the
  // enqueue chain, let them win — don't clear a track that the user has
  // just asked to play.
  if (myRequest !== requestSeq) {
    log.info(TAG, 'Stop superseded by a later request');
    return;
  }
  if (current === null) {
    return;
  }
  if (!(await pauseCurrentIfAny())) {
    // Keep `current` so the UI still shows something to stop and the user can
    // try again, rather than reporting silence we did not achieve.
    return;
  }
  log.info(TAG, `Stopped ${current} noise`);
  current = null;
  notify();
}

function enqueue(work: () => Promise<void>): Promise<void> {
  const guarded = async () => {
    inTransition = true;
    try {
      await work();
    } finally {
      inTransition = false;
    }
  };
  const next = transition.then(guarded, guarded);
  // Swallow errors on the chain so one failure doesn't poison the queue,
  // but still let the caller observe them.
  transition = next.catch(() => undefined);
  return next;
}

// One silent play-pause cycle to acquire the mixer slot for `sound` from
// expo-av's audio output chain. Volume is muted before play and restored
// to `WHITE_NOISE_VOLUME` after pause, so the cycle is inaudible. The
// playhead is reset so the next user-initiated play starts at the loop
// origin. Errors are logged and swallowed — failure to warm up degrades
// to the previous behavior (silent on first post-pair tap), but doesn't
// break the rest of the preload.
async function warmUpSound(type: NoiseType, sound: Audio.Sound): Promise<void> {
  try {
    await sound.setVolumeAsync(0);
    await sound.playAsync();
    await sound.pauseAsync();
    await sound.setPositionAsync(0);
    log.info(TAG, `Warmed up ${type} noise`);
  } catch (err) {
    log.warn(TAG, `Failed to warm up ${type}`, err);
  } finally {
    // Order matters. Stop first: if pauseAsync above rejected, the loop is
    // still running while `current` is null, so nothing in the UI can silence
    // it -- and restoring the volume would turn that orphan into audible
    // noise nobody can stop.
    try {
      await sound.stopAsync();
    } catch (err) {
      log.warn(TAG, `Failed to stop ${type} after warm-up`, err);
    }
    // Then restore: the Sound is cached and getOrLoad only sets volume on
    // first load, so leaving it muted would silence every later tap.
    try {
      await sound.setVolumeAsync(WHITE_NOISE_VOLUME);
    } catch (err) {
      log.warn(TAG, `Failed to restore volume for ${type}`, err);
    }
  }
}

// Fire-and-forget pre-load + warm-up of both noise Sounds. See the
// `eagerLoadStarted` comment above for the WebRTC/HAL root cause this
// works around. Idempotent — guarded by `eagerLoadStarted` so subsequent
// hook mounts no-op. Funnelled through `enqueue` so it composes with any
// user tap that happens to land in the same tick: the user's play/stop
// will run after the preload has finished, and because `getOrLoad` is
// memoized via the `sounds` map, no asset ever loads twice.
function eagerLoadOnce(): void {
  if (eagerLoadStarted) return;
  eagerLoadStarted = true;
  void enqueue(async () => {
    try {
      await configureAudioModeOnce();
      const white = await getOrLoad('white');
      const pink = await getOrLoad('pink');
      // Warm-up order doesn't matter — they share the same expo-av output
      // chain. Sequential rather than parallel to keep the audio engine
      // calls deterministic on the device.
      await warmUpSound('white', white);
      await warmUpSound('pink', pink);
      log.info(TAG, 'Pre-loaded + warmed up white + pink noise (iter 8)');
    } catch (err) {
      // Don't rethrow — a failed preload still leaves us with the iter-6
      // lazy-load fallback. The user may hit the original symptom (silence
      // for the unloaded type post-pair) but the app keeps working.
      log.warn(TAG, 'Eager preload failed', err);
    }
  });
}

/**
 * React binding for the module-level noise singleton.
 * All instances share `current`, `play`, and `stop`.
 */
export function useWhiteNoise(): {
  current: NoiseType | null;
  play: (type: NoiseType) => Promise<void>;
  stop: () => Promise<void>;
} {
  const [snapshot, setSnapshot] = useState<NoiseType | null>(current);

  useEffect(() => {
    // Kick off the one-time eager preload before installing the listener.
    // Order doesn't strictly matter — the preload is fire-and-forget — but
    // it makes intent clear: by the time any user-facing state change
    // notifies subscribers, both sounds are queued for load.
    eagerLoadOnce();
    const listener = () => setSnapshot(current);
    subscribers.add(listener);
    // Sync on mount in case `current` changed between render and effect.
    listener();
    return () => {
      subscribers.delete(listener);
    };
  }, []);

  return {
    current: snapshot,
    // Bump the token SYNCHRONOUSLY here (outside `enqueue`) so a later tap
    // invalidates an earlier one that's still queued behind a slow
    // `createAsync`. The async body reads `myRequest` vs `requestSeq` to
    // decide whether it's still the winner.
    play: (type) => {
      requestSeq += 1;
      const myRequest = requestSeq;
      return enqueue(() => playInternal(type, myRequest));
    },
    stop: () => {
      requestSeq += 1;
      const myRequest = requestSeq;
      return enqueue(() => stopInternal(myRequest));
    },
  };
}

/**
 * Test-only reset. Clears module-level state between tests.
 * Do not import from production code.
 */
export function __resetWhiteNoiseForTests(): void {
  for (const sound of sounds.values()) {
    void sound.unloadAsync?.().catch(() => undefined);
  }
  sounds.clear();
  inTransition = false;
  subscribers.clear();
  current = null;
  audioModeConfigured = false;
  transition = Promise.resolve();
  requestSeq = 0;
  eagerLoadStarted = false;
}
