/**
 * Root layout: dark theme, SafeAreaProvider, StatusBar configuration.
 * expo-router requires this file to define the navigation container.
 */
import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { Stack } from 'expo-router';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { theme } from '../src/constants';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: theme.background },
          animation: 'fade',
          animationDuration: 300,
        }}
      />
    </SafeAreaProvider>
  );
}
