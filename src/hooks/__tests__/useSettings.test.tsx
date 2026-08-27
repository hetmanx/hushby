import React from 'react';
import { renderHook, act, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSettings, SettingsProvider } from '../useSettings';
import { STORAGE_KEYS } from '../../constants';

// useSettings is a shared store now, so every render needs the provider.
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <SettingsProvider>{children}</SettingsProvider>
);
const renderSettings = () => renderHook(() => useSettings(), { wrapper });

// Mock the logger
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

describe('useSettings', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
    await AsyncStorage.clear();
  });

  describe('initial state', () => {
    it('should start loading', async () => {
      const { result } = renderSettings();
      expect(result.current.isLoading).toBe(true);
      // Wait for async loadSettings to finish so it doesn't fire after unmount
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });
    });

    it('should have default settings', async () => {
      const { result } = renderSettings();
      expect(result.current.settings).toEqual({
        mode: null,
        cameraFacing: 'back',
        audioEnabled: true,
      });
      // Wait for async loadSettings to finish so it doesn't fire after unmount
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });
    });

    it('should finish loading after mount', async () => {
      const { result } = renderSettings();
      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });
    });
  });

  describe('loading persisted settings', () => {
    it('should load settings from AsyncStorage on mount', async () => {
      // Pre-populate storage
      await AsyncStorage.setItem(
        STORAGE_KEYS.SETTINGS,
        JSON.stringify({ mode: 'child', cameraFacing: 'front', audioEnabled: false }),
      );

      const { result } = renderSettings();

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.settings.mode).toBe('child');
      expect(result.current.settings.cameraFacing).toBe('front');
      expect(result.current.settings.audioEnabled).toBe(false);
    });

    it('should merge stored settings with defaults for missing keys', async () => {
      // Only store mode, other settings should use defaults
      await AsyncStorage.setItem(
        STORAGE_KEYS.SETTINGS,
        JSON.stringify({ mode: 'parent' }),
      );

      const { result } = renderSettings();

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.settings.mode).toBe('parent');
      expect(result.current.settings.cameraFacing).toBe('back'); // default
      expect(result.current.settings.audioEnabled).toBe(true); // default
    });
  });

  describe('setMode (functional update pattern)', () => {
    it('should update mode to child', async () => {
      const { result } = renderSettings();

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      act(() => {
        result.current.setMode('child');
      });

      expect(result.current.settings.mode).toBe('child');
    });

    it('should persist mode to AsyncStorage', async () => {
      const { result } = renderSettings();

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      act(() => {
        result.current.setMode('parent');
      });

      // AsyncStorage.setItem should have been called
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        STORAGE_KEYS.SETTINGS,
        expect.stringContaining('"mode":"parent"'),
      );
    });

    it('should not clobber other settings when setting mode (functional update)', async () => {
      const { result } = renderSettings();

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Set camera facing first
      act(() => {
        result.current.setCameraFacing('front');
      });

      // Then set mode - should not overwrite cameraFacing
      act(() => {
        result.current.setMode('child');
      });

      expect(result.current.settings.mode).toBe('child');
      expect(result.current.settings.cameraFacing).toBe('front');
    });
  });

  describe('setCameraFacing', () => {
    it('should update camera facing', async () => {
      const { result } = renderSettings();

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      act(() => {
        result.current.setCameraFacing('front');
      });

      expect(result.current.settings.cameraFacing).toBe('front');
    });

    it('should persist to AsyncStorage', async () => {
      const { result } = renderSettings();

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      act(() => {
        result.current.setCameraFacing('front');
      });

      expect(AsyncStorage.setItem).toHaveBeenCalledWith(
        STORAGE_KEYS.SETTINGS,
        expect.stringContaining('"cameraFacing":"front"'),
      );
    });
  });

  describe('setAudioEnabled', () => {
    it('should update audio enabled state', async () => {
      const { result } = renderSettings();

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      act(() => {
        result.current.setAudioEnabled(false);
      });

      expect(result.current.settings.audioEnabled).toBe(false);
    });
  });

  describe('clearMode', () => {
    it('should set mode to null', async () => {
      const { result } = renderSettings();

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      act(() => {
        result.current.setMode('child');
      });
      expect(result.current.settings.mode).toBe('child');

      act(() => {
        result.current.clearMode();
      });
      expect(result.current.settings.mode).toBeNull();
    });
  });

  describe('rapid successive updates (functional update correctness)', () => {
    it('should correctly handle rapid setMode + setCameraFacing without data loss', async () => {
      const { result } = renderSettings();

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      // Rapid succession -- both should be preserved because setSettings uses functional updates
      act(() => {
        result.current.setMode('child');
        result.current.setCameraFacing('front');
      });

      expect(result.current.settings.mode).toBe('child');
      expect(result.current.settings.cameraFacing).toBe('front');
    });
  });
  describe('writes racing the initial load', () => {
    // Regression: setters merged onto DEFAULT_SETTINGS while the stored value
    // was still loading, so an early tap persisted mode:null and dropped the
    // user back on mode selection at next launch.
    it('should not wipe stored settings when written before load completes', async () => {
      await AsyncStorage.setItem(
        STORAGE_KEYS.SETTINGS,
        JSON.stringify({ mode: 'child', cameraFacing: 'back', audioEnabled: true }),
      );

      const { result } = renderSettings();
      // Fires while loadSettings() is still in flight.
      act(() => {
        result.current.setCameraFacing('front');
      });

      await waitFor(() => {
        expect(result.current.isLoading).toBe(false);
      });

      expect(result.current.settings.mode).toBe('child');
      const raw = await AsyncStorage.getItem(STORAGE_KEYS.SETTINGS);
      expect(JSON.parse(raw as string).mode).toBe('child');
    });
  });
});
