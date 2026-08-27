/**
 * Shared settings store, backed by AsyncStorage.
 *
 * Deliberately a provider rather than a plain hook: with per-component state
 * every screen held its own copy, so a change made in the Settings screen
 * never reached the child screen mounted underneath it (expo-router pushes
 * Settings on top, so the child screen stays alive with stale values).
 */
import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useMemo,
  useRef,
} from 'react';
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

export interface SettingsApi {
  settings: AppSettings;
  isLoading: boolean;
  setMode: (mode: StationMode | null) => void;
  setCameraFacing: (cameraFacing: CameraFacing) => void;
  setAudioEnabled: (audioEnabled: boolean) => void;
  clearMode: () => void;
}

const SettingsContext = createContext<SettingsApi | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isLoading, setIsLoading] = useState(true);
  const loadedRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEYS.SETTINGS);
        if (cancelled) return;
        if (stored) {
          const parsed = JSON.parse(stored) as Partial<AppSettings>;
          setSettings({ ...DEFAULT_SETTINGS, ...parsed });
          log.info(TAG, 'Settings loaded', parsed);
        }
      } catch (err) {
        log.error(TAG, 'Failed to load settings', err);
      } finally {
        if (!cancelled) {
          loadedRef.current = true;
          setIsLoading(false);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const update = useCallback((patch: Partial<AppSettings>) => {
    if (!loadedRef.current) {
      // Writing now would persist DEFAULT_SETTINGS merged with `patch`,
      // wiping whatever is already stored (notably `mode`, which would drop
      // the user back on mode selection at next launch), and the in-flight
      // load would then clobber the choice in memory anyway.
      log.warn(TAG, 'Ignoring settings write before load completed', patch);
      return;
    }
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      AsyncStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(next)).catch(
        (err) => log.error(TAG, 'Failed to save settings', err),
      );
      return next;
    });
  }, []);

  const setMode = useCallback(
    (mode: StationMode | null) => update({ mode }),
    [update],
  );
  const setCameraFacing = useCallback(
    (cameraFacing: CameraFacing) => update({ cameraFacing }),
    [update],
  );
  const setAudioEnabled = useCallback(
    (audioEnabled: boolean) => update({ audioEnabled }),
    [update],
  );
  const clearMode = useCallback(() => update({ mode: null }), [update]);

  const value = useMemo(
    () => ({
      settings,
      isLoading,
      setMode,
      setCameraFacing,
      setAudioEnabled,
      clearMode,
    }),
    [settings, isLoading, setMode, setCameraFacing, setAudioEnabled, clearMode],
  );

  return (
    <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>
  );
}

export function useSettings(): SettingsApi {
  const ctx = useContext(SettingsContext);
  if (!ctx) {
    throw new Error('useSettings must be used inside <SettingsProvider>');
  }
  return ctx;
}
