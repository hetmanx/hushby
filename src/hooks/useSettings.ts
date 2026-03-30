/**
 * Read/write persisted settings from AsyncStorage.
 * Manages mode selection and camera preferences.
 */
import { useState, useCallback, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AppSettings,
  DEFAULT_SETTINGS,
  StationMode,
  CameraFacing,
} from '../types/settings';
import { STORAGE_KEYS } from '../constants';
import { appLogger as log } from '../utils/logger';

const TAG = 'useSettings';

export function useSettings() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);

  // Load settings from storage on mount
  useEffect(() => {
    loadSettings();
  }, []);

  const loadSettings = async () => {
    try {
      const stored = await AsyncStorage.getItem(STORAGE_KEYS.SETTINGS);
      if (stored) {
        const parsed = JSON.parse(stored) as AppSettings;
        setSettings({ ...DEFAULT_SETTINGS, ...parsed });
        log.info(TAG, 'Settings loaded', parsed);
      }
    } catch (err) {
      log.error(TAG, 'Failed to load settings', err);
    } finally {
      setIsLoading(false);
    }
  };

  const setMode = useCallback((mode: StationMode | null) => {
    setSettings((prev) => {
      const next = { ...prev, mode };
      AsyncStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(next)).catch(
        (err) => log.error(TAG, 'Failed to save settings', err),
      );
      return next;
    });
  }, []);

  const setCameraFacing = useCallback((cameraFacing: CameraFacing) => {
    setSettings((prev) => {
      const next = { ...prev, cameraFacing };
      AsyncStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(next)).catch(
        (err) => log.error(TAG, 'Failed to save settings', err),
      );
      return next;
    });
  }, []);

  const setAudioEnabled = useCallback((audioEnabled: boolean) => {
    setSettings((prev) => {
      const next = { ...prev, audioEnabled };
      AsyncStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(next)).catch(
        (err) => log.error(TAG, 'Failed to save settings', err),
      );
      return next;
    });
  }, []);

  const clearMode = useCallback(() => {
    setMode(null);
  }, [setMode]);

  return {
    settings,
    isLoading,
    setMode,
    setCameraFacing,
    setAudioEnabled,
    clearMode,
  };
}
