/**
 * Gradient overlay for video screens.
 * Since expo-linear-gradient may not be installed, uses a multi-step
 * view-based gradient approximation with decreasing opacity.
 */
import React from 'react';
import { View, StyleSheet, ViewStyle } from 'react-native';

interface Props {
  position: 'top' | 'bottom';
  height?: number;
  children?: React.ReactNode;
  style?: ViewStyle;
}

export function OverlayGradient({
  position,
  height = 140,
  children,
  style,
}: Props) {
  const isTop = position === 'top';

  return (
    <View
      style={[
        styles.container,
        isTop ? styles.top : styles.bottom,
        { height },
        style,
      ]}
      pointerEvents="box-none"
    >
      {/* Multi-layer gradient approximation */}
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: isTop
              ? 'rgba(13,17,23,0.85)'
              : 'rgba(13,17,23,0.90)',
            opacity: 0.7,
          },
        ]}
        pointerEvents="none"
      />
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: isTop
              ? 'rgba(13,17,23,0.4)'
              : 'rgba(13,17,23,0.5)',
            opacity: isTop ? 0.5 : 0.6,
            ...(isTop
              ? { top: '40%' }
              : { bottom: '40%', top: 0, height: '60%' }),
          },
        ]}
        pointerEvents="none"
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    zIndex: 10,
  },
  top: {
    top: 0,
  },
  bottom: {
    bottom: 0,
  },
});
