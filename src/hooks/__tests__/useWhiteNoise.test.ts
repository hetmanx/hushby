import { act, renderHook, waitFor } from '@testing-library/react-native';
import { Audio } from 'expo-av';
import { useWhiteNoise, __resetWhiteNoiseForTests } from '../useWhiteNoise';

jest.mock('../../utils/logger', () => ({
  appLogger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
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
}));

type MockSound = {
  playAsync: jest.Mock;
  pauseAsync: jest.Mock;
  stopAsync: jest.Mock;
  unloadAsync: jest.Mock;
  setIsLoopingAsync: jest.Mock;
  setPositionAsync: jest.Mock;
  setVolumeAsync: jest.Mock;
  getStatusAsync: jest.Mock;
  setOnPlaybackStatusUpdate: jest.Mock;
};

const createMockSound = (): MockSound => ({
  playAsync: jest.fn().mockResolvedValue(undefined),
  pauseAsync: jest.fn().mockResolvedValue(undefined),
  stopAsync: jest.fn().mockResolvedValue(undefined),
  unloadAsync: jest.fn().mockResolvedValue(undefined),
  setIsLoopingAsync: jest.fn().mockResolvedValue(undefined),
  setPositionAsync: jest.fn().mockResolvedValue(undefined),
  setVolumeAsync: jest.fn().mockResolvedValue(undefined),
  getStatusAsync: jest.fn().mockResolvedValue({ isLoaded: true, isPlaying: true }),
  setOnPlaybackStatusUpdate: jest.fn(),
});

// Drain enough microtasks for the iter-7 eager preload to finish.
// The preload chain awaits configureAudioModeOnce → getOrLoad('white') →
// getOrLoad('pink'); each step yields once or twice through Promise resolution
// with our fully-resolved mocks. 8 ticks is generous and stable.
async function drainPreload() {
  await act(async () => {
    for (let i = 0; i < 8; i++) {
      await Promise.resolve();
    }
  });
}

describe('useWhiteNoise', () => {
  let createdSounds: MockSound[];

  beforeEach(() => {
    jest.clearAllMocks();
    __resetWhiteNoiseForTests();
    createdSounds = [];
    (Audio.Sound.createAsync as jest.Mock).mockImplementation(async () => {
      const sound = createMockSound();
      createdSounds.push(sound);
      return { sound };
    });
  });

  // Helper: render the hook, wait for the eager preload to finish, and
  // return references to the two pre-loaded sounds. After this resolves,
  // mock call counters are cleared so each test asserts only the actions
  // it performs after preload — preserving the existing assertion style.
  // The createAsync implementation is preserved (clearAllMocks does not
  // touch implementations).
  async function mountAndPreload() {
    const { result } = renderHook(() => useWhiteNoise());
    await drainPreload();
    expect(createdSounds.length).toBe(2);
    const white = createdSounds[0];
    const pink = createdSounds[1];
    // Reset per-mock counters; .mockClear preserves implementation.
    [white, pink].forEach((s) => {
      s.playAsync.mockClear();
      s.pauseAsync.mockClear();
      s.stopAsync.mockClear();
      s.unloadAsync.mockClear();
      s.setIsLoopingAsync.mockClear();
      s.setPositionAsync.mockClear();
      s.setVolumeAsync.mockClear();
      s.getStatusAsync.mockClear();
    });
    (Audio.Sound.createAsync as jest.Mock).mockClear();
    (Audio.setAudioModeAsync as jest.Mock).mockClear();
    return { result, white, pink };
  }

  it('eagerly loads both noise assets on first hook mount (iter 7)', async () => {
    const { result } = renderHook(() => useWhiteNoise());
    await drainPreload();

    // Both sounds were created up front, before any user interaction.
    expect(Audio.Sound.createAsync).toHaveBeenCalledTimes(2);
    expect(createdSounds.length).toBe(2);
    // Order is white first, pink second (matches eagerLoadOnce body).
    expect(Audio.Sound.createAsync).toHaveBeenNthCalledWith(
      1,
      expect.anything(),
      expect.objectContaining({ isLooping: true, shouldPlay: false }),
    );
    expect(Audio.Sound.createAsync).toHaveBeenNthCalledWith(
      2,
      expect.anything(),
      expect.objectContaining({ isLooping: true, shouldPlay: false }),
    );
    // No user-visible playback state change from the preload — current
    // remains null even though warm-up exercises the audio chain.
    expect(result.current.current).toBeNull();
    // Audio mode configured exactly once during the preload.
    expect(Audio.setAudioModeAsync).toHaveBeenCalledTimes(1);
  });

  it('warms up each Sound through a silent play-pause cycle (iter 8)', async () => {
    // Iter 8: createAsync alone reserves the asset but doesn't acquire a
    // mixer slot in iOS's audio output graph — only the first playAsync
    // does. We trigger that first play during preload at volume 0 so the
    // user never hears it, ensuring the slot is acquired BEFORE WebRTC
    // can take over the audio session. Verifies the exact warm-up
    // sequence on each Sound.
    renderHook(() => useWhiteNoise());
    await drainPreload();

    expect(createdSounds.length).toBe(2);
    for (const sound of createdSounds) {
      // Warm-up does volume(0) → play → pause → setPosition(0) → volume(0.5).
      expect(sound.playAsync).toHaveBeenCalledTimes(1);
      expect(sound.pauseAsync).toHaveBeenCalledTimes(1);
      expect(sound.setPositionAsync).toHaveBeenCalledTimes(1);
      expect(sound.setPositionAsync).toHaveBeenCalledWith(0);
      // setVolumeAsync runs 3 times per Sound: once in getOrLoad after
      // createAsync (cap → 0.5), then in warm-up (mute → 0, restore → 0.5).
      const calls = (sound.setVolumeAsync as jest.Mock).mock.calls.map(
        (c) => c[0],
      );
      expect(calls).toEqual([0.5, 0, 0.5]);
    }
  });

  it('only eager-preloads once even when multiple hooks mount', async () => {
    renderHook(() => useWhiteNoise());
    renderHook(() => useWhiteNoise());
    renderHook(() => useWhiteNoise());
    await drainPreload();

    // 2 createAsync calls total — one per noise type, regardless of how
    // many hooks mounted.
    expect(Audio.Sound.createAsync).toHaveBeenCalledTimes(2);
    expect(createdSounds.length).toBe(2);
  });

  it('plays pink noise on first user play() (no extra createAsync)', async () => {
    const { result, pink } = await mountAndPreload();

    await act(async () => {
      await result.current.play('pink');
    });

    expect(pink.playAsync).toHaveBeenCalledTimes(1);
    expect(result.current.current).toBe('pink');
    // Pink was already loaded by the preload — no fresh createAsync.
    expect(Audio.Sound.createAsync).not.toHaveBeenCalled();
  });

  it('switches from pink to white: pauses pink, plays white (both pre-loaded)', async () => {
    const { result, white, pink } = await mountAndPreload();

    await act(async () => {
      await result.current.play('pink');
    });
    await act(async () => {
      await result.current.play('white');
    });

    expect(pink.pauseAsync).toHaveBeenCalledTimes(1);
    expect(white.playAsync).toHaveBeenCalledTimes(1);
    expect(result.current.current).toBe('white');
    // Neither type triggers a fresh createAsync — the preload covered them.
    expect(Audio.Sound.createAsync).not.toHaveBeenCalled();
  });

  it('stop() pauses the active sound without unloading', async () => {
    const { result, white } = await mountAndPreload();

    await act(async () => {
      await result.current.play('white');
    });
    await act(async () => {
      await result.current.stop();
    });

    expect(white.pauseAsync).toHaveBeenCalledTimes(1);
    expect(white.unloadAsync).not.toHaveBeenCalled();
    expect(result.current.current).toBeNull();
  });

  it('repeated play(type) of the active type is a no-op', async () => {
    const { result, pink } = await mountAndPreload();

    await act(async () => {
      await result.current.play('pink');
    });
    await act(async () => {
      await result.current.play('pink');
    });

    expect(pink.playAsync).toHaveBeenCalledTimes(1);
    expect(result.current.current).toBe('pink');
    expect(Audio.Sound.createAsync).not.toHaveBeenCalled();
  });

  it('configures the audio mode exactly once across mount + multiple plays', async () => {
    const { result } = renderHook(() => useWhiteNoise());
    await drainPreload();
    // setAudioModeAsync was called by the preload (exactly once). Subsequent
    // user plays must not call it again.
    expect(Audio.setAudioModeAsync).toHaveBeenCalledTimes(1);

    await act(async () => {
      await result.current.play('pink');
    });
    await act(async () => {
      await result.current.play('white');
    });
    await act(async () => {
      await result.current.stop();
    });
    await act(async () => {
      await result.current.play('pink');
    });

    expect(Audio.setAudioModeAsync).toHaveBeenCalledTimes(1);
  });

  it('keeps multiple mounted hooks in sync when one calls play/stop', async () => {
    const { result: a } = renderHook(() => useWhiteNoise());
    const { result: b } = renderHook(() => useWhiteNoise());
    await drainPreload();

    await act(async () => {
      await a.current.play('white');
    });

    await waitFor(() => {
      expect(a.current.current).toBe('white');
      expect(b.current.current).toBe('white');
    });

    await act(async () => {
      await b.current.stop();
    });

    await waitFor(() => {
      expect(a.current.current).toBeNull();
      expect(b.current.current).toBeNull();
    });
  });

  it('reuses the same Sound instance after stop + replay', async () => {
    const { result, white } = await mountAndPreload();

    await act(async () => {
      await result.current.play('white');
    });
    await act(async () => {
      await result.current.stop();
    });
    await act(async () => {
      await result.current.play('white');
    });

    // Pre-loaded; no fresh createAsync across the play / stop / replay cycle.
    expect(Audio.Sound.createAsync).not.toHaveBeenCalled();
    expect(white.playAsync).toHaveBeenCalledTimes(2);
    expect(result.current.current).toBe('white');
  });

  it(
    'supersedes a queued play when a second play fires before the preload createAsync resolves',
    async () => {
      // Gate the FIRST createAsync (white, fired by the eager preload).
      // Any later createAsync calls resolve immediately. This simulates a
      // cold-load on a real device where the preload's first asset
      // takes hundreds of ms to decode while the user is already tapping.
      let releaseWhiteCreate: (() => void) | undefined;
      const whiteCreatePending = new Promise<void>((resolve) => {
        releaseWhiteCreate = () => resolve();
      });
      let callIdx = 0;
      (Audio.Sound.createAsync as jest.Mock).mockImplementation(async () => {
        const sound = createMockSound();
        createdSounds.push(sound);
        const myIdx = callIdx++;
        if (myIdx === 0) {
          await whiteCreatePending;
        }
        return { sound };
      });

      const { result } = renderHook(() => useWhiteNoise());

      // The preload starts and hangs on white's createAsync. User taps fire
      // BEFORE the preload finishes, so they're queued behind it on the
      // shared `transition` chain. Each tap synchronously bumps requestSeq.
      let whitePromise!: Promise<void>;
      let pinkPromise!: Promise<void>;
      act(() => {
        whitePromise = result.current.play('white');
        pinkPromise = result.current.play('pink');
      });

      // Release the gate. Preload resumes: white loaded, then pink loaded
      // (immediate). Then play('white') runs — its requestSeq token (1)
      // doesn't match the latest (2 from the pink tap), so it's superseded
      // before start and never calls playAsync. play('pink') runs and
      // wins.
      await act(async () => {
        releaseWhiteCreate?.();
        await whitePromise;
        await pinkPromise;
      });

      // Both sounds were created (by the preload, not by the user plays).
      expect(createdSounds.length).toBe(2);
      const white = createdSounds[0];
      const pink = createdSounds[1];
      // Iter 8: each sound is warmed up once during preload (1 playAsync
      // per Sound). The supersede assertion is now "white was NEVER
      // played for the user" (only the warm-up call) vs "pink was played
      // both during warm-up AND for the user-initiated tap" — i.e. white
      // has 1 call (warm-up only), pink has 2 (warm-up + user).
      expect(white.playAsync).toHaveBeenCalledTimes(1);
      expect(pink.playAsync).toHaveBeenCalledTimes(2);
      expect(result.current.current).toBe('pink');
    },
  );

  it('leaves both eagerly-loaded sounds at the 0.5 volume cap after warm-up', async () => {
    renderHook(() => useWhiteNoise());
    await drainPreload();

    expect(createdSounds.length).toBe(2);
    // Iter 6 cap at 0.5 + iter 8 warm-up (mute → restore) means three
    // setVolumeAsync calls per Sound. The LAST one is what the audio
    // engine settles on — must be 0.5.
    for (const sound of createdSounds) {
      const lastCall =
        (sound.setVolumeAsync as jest.Mock).mock.calls.at(-1)?.[0];
      expect(lastCall).toBe(0.5);
    }
  });
  describe('failure and interruption handling', () => {
    // Regression: an iOS interruption stops the sound without telling us, so
    // `current` stayed set. The pill kept claiming to play, and because
    // WhiteNoiseControl maps a tap on the active pill to stop(), recovery
    // took two taps and read as broken.
    it('clears current when a sound stops outside our control', async () => {
      const { result, white } = await mountAndPreload();

      await act(async () => {
        await result.current.play('white');
      });
      expect(result.current.current).toBe('white');

      // Fire the status callback expo-av installed, as an interruption would.
      const onStatus = white.setOnPlaybackStatusUpdate.mock.calls[0][0];
      await act(async () => {
        onStatus({ isLoaded: true, isPlaying: false });
      });

      expect(result.current.current).toBeNull();
    });

    it('ignores status updates caused by our own transitions', async () => {
      const { result, white } = await mountAndPreload();
      const onStatus = white.setOnPlaybackStatusUpdate.mock.calls[0][0];

      // A paused status arriving mid-switch must not null out the state that
      // the in-flight transition is about to set.
      white.pauseAsync.mockImplementationOnce(async () => {
        onStatus({ isLoaded: true, isPlaying: false });
      });

      await act(async () => {
        await result.current.play('white');
      });
      await act(async () => {
        await result.current.play('pink');
      });

      expect(result.current.current).toBe('pink');
    });

    // Regression: restoring the volume in `finally` without stopping first
    // turned a warm-up whose pause had failed into audible noise that the UI
    // did not know about and stop() could not silence.
    it('stops the sound after warm-up even when pausing failed', async () => {
      (Audio.Sound.createAsync as jest.Mock).mockImplementationOnce(async () => {
        const sound = createMockSound();
        sound.pauseAsync.mockRejectedValueOnce(new Error('interrupted'));
        createdSounds.push(sound);
        return { sound };
      });

      renderHook(() => useWhiteNoise());
      await drainPreload();

      const white = createdSounds[0];
      expect(white.stopAsync).toHaveBeenCalled();
      // And the volume is still restored, so later taps are audible.
      expect(white.setVolumeAsync).toHaveBeenLastCalledWith(0.5);
    });

    // Regression: a failed pause was swallowed, so play() started a second
    // sound on top of one still looping, and stop() could only silence the
    // newer one.
    it('does not start a second sound when the old one cannot be silenced', async () => {
      const { result, white, pink } = await mountAndPreload();

      await act(async () => {
        await result.current.play('white');
      });

      white.pauseAsync.mockRejectedValueOnce(new Error('pause failed'));
      white.stopAsync.mockRejectedValueOnce(new Error('stop failed'));

      await act(async () => {
        await result.current.play('pink');
      });

      expect(pink.playAsync).not.toHaveBeenCalled();
      expect(result.current.current).toBe('white');
    });

    it('falls back to stopAsync when pausing fails', async () => {
      const { result, white, pink } = await mountAndPreload();

      await act(async () => {
        await result.current.play('white');
      });

      white.pauseAsync.mockRejectedValueOnce(new Error('pause failed'));

      await act(async () => {
        await result.current.play('pink');
      });

      expect(white.stopAsync).toHaveBeenCalled();
      expect(pink.playAsync).toHaveBeenCalledTimes(1);
      expect(result.current.current).toBe('pink');
    });

    it('restarts a type that is marked current but has gone silent', async () => {
      const { result, pink } = await mountAndPreload();

      await act(async () => {
        await result.current.play('pink');
      });
      expect(pink.playAsync).toHaveBeenCalledTimes(1);

      // Status says it is no longer playing, but `current` is still 'pink'.
      pink.getStatusAsync.mockResolvedValueOnce({ isLoaded: true, isPlaying: false });

      await act(async () => {
        await result.current.play('pink');
      });

      expect(pink.playAsync).toHaveBeenCalledTimes(2);
      expect(result.current.current).toBe('pink');
    });
  });
});
