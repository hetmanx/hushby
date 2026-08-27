/**
 * Root layout: dark theme, SafeAreaProvider, StatusBar configuration.
 * expo-router requires this file to define the navigation container.
 */
import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { SettingsProvider } from '../src/hooks/useSettings';
import { theme } from '../src/constants';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <SettingsProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: theme.background },
            animation: 'fade',
            animationDuration: 300,
          }}
        />
      </SettingsProvider>
    </SafeAreaProvider>
  );
}
