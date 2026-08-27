/**
 * Manual mock for expo-av.
 */
export enum InterruptionModeIOS {
  MixWithOthers = 0,
  DoNotMix = 1,
  DuckOthers = 2,
}

export enum InterruptionModeAndroid {
  DoNotMix = 1,
  DuckOthers = 2,
}

export const Audio = {
  setAudioModeAsync: jest.fn().mockResolvedValue(undefined),
  getPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  requestPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
  Sound: {
    createAsync: jest.fn().mockImplementation(async () => ({
      sound: {
        playAsync: jest.fn().mockResolvedValue(undefined),
        pauseAsync: jest.fn().mockResolvedValue(undefined),
        stopAsync: jest.fn().mockResolvedValue(undefined),
        unloadAsync: jest.fn().mockResolvedValue(undefined),
        setIsLoopingAsync: jest.fn().mockResolvedValue(undefined),
        setPositionAsync: jest.fn().mockResolvedValue(undefined),
        setVolumeAsync: jest.fn().mockResolvedValue(undefined),
        getStatusAsync: jest
          .fn()
          .mockResolvedValue({ isLoaded: true, isPlaying: true }),
        setOnPlaybackStatusUpdate: jest.fn(),
      },
    })),
  },
  Recording: {
    createAsync: jest.fn().mockResolvedValue({
      recording: {
        stopAndUnloadAsync: jest.fn(),
        getURI: jest.fn().mockReturnValue('file://mock-recording.m4a'),
      },
    }),
  },
};
