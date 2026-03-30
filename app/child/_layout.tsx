/**
 * Child station layout.
 * Keeps the screen awake and dims brightness after 10s of inactivity.
 */
import React, { useEffect, useRef, useCallback } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Stack } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import * as Brightness from 'expo-brightness';
import { theme } from '../../src/constants';

const INACTIVITY_TIMEOUT_MS = 10_000;

export default function ChildLayout() {
  // Keep screen on during monitoring
  useKeepAwake();

  const previousBrightnessRef = useRef<number | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isDimmedRef = useRef(false);

  const dimScreen = useCallback(async () => {
    try {
      if (previousBrightnessRef.current === null) {
        previousBrightnessRef.current = await Brightness.getBrightnessAsync();
      }
      await Brightness.setBrightnessAsync(0.05);
      isDimmedRef.current = true;
    } catch {
      // Brightness API may not be available in all environments
    }
  }, []);

  const restoreBrightness = useCallback(async () => {
    if (isDimmedRef.current && previousBrightnessRef.current !== null) {
      try {
        await Brightness.setBrightnessAsync(previousBrightnessRef.current);
        isDimmedRef.current = false;
      } catch {
        // Best effort
      }
    }
  }, []);

  const startInactivityTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    timerRef.current = setTimeout(() => {
      dimScreen();
    }, INACTIVITY_TIMEOUT_MS);
  }, [dimScreen]);

  const handleTouch = useCallback(() => {
    restoreBrightness();
    startInactivityTimer();
  }, [restoreBrightness, startInactivityTimer]);

  useEffect(() => {
    // Start inactivity timer on mount
    startInactivityTimer();

    return () => {
      // Clean up timer and restore brightness on unmount
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (previousBrightnessRef.current !== null) {
        Brightness.setBrightnessAsync(previousBrightnessRef.current).catch(
          () => {},
        );
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Pressable style={styles.container} onPress={handleTouch}>
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.videoPlaceholder },
          animation: 'fade',
        }}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
