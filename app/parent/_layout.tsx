/**
 * Parent station layout.
 * Uses KeepAwake to prevent screen from sleeping during monitoring.
 */
import React from 'react';
import { Stack } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { theme } from '../../src/constants';

export default function ParentLayout() {
  useKeepAwake();

  return (
    <Stack
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: theme.background },
        animation: 'slide_from_right',
        animationDuration: 300,
      }}
    />
  );
}
