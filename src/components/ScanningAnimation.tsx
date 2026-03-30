/**
 * Pulsing radar animation for the scanning/connecting screen.
 * Three concentric rings that pulse outward to indicate active searching.
 */
import React, { useEffect, useRef } from 'react';
import { View, Text, Animated, StyleSheet, Easing } from 'react-native';
import { theme, borderRadius } from '../constants';

export function ScanningAnimation() {
  const outerScale = useRef(new Animated.Value(1)).current;
  const outerOpacity = useRef(new Animated.Value(0.2)).current;
  const middleScale = useRef(new Animated.Value(1)).current;
  const middleOpacity = useRef(new Animated.Value(0.4)).current;

  useEffect(() => {
    const outerAnim = Animated.loop(
      Animated.parallel([
        Animated.timing(outerScale, {
          toValue: 1.15,
          duration: 2000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
        Animated.timing(outerOpacity, {
          toValue: 0,
          duration: 2000,
          easing: Easing.inOut(Easing.ease),
          useNativeDriver: true,
        }),
      ]),
    );

    const middleAnim = Animated.loop(
      Animated.sequence([
        Animated.delay(500),
        Animated.parallel([
          Animated.timing(middleScale, {
            toValue: 1.1,
            duration: 2000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(middleOpacity, {
            toValue: 0,
            duration: 2000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      ]),
    );

    outerAnim.start();
    middleAnim.start();

    return () => {
      outerAnim.stop();
      middleAnim.stop();
    };
  }, [outerScale, outerOpacity, middleScale, middleOpacity]);

  return (
    <View style={styles.container} accessibilityLabel="Scanning for devices">
      {/* Outer ring */}
      <Animated.View
        style={[
          styles.outerRing,
          {
            transform: [{ scale: outerScale }],
            opacity: outerOpacity,
          },
        ]}
      />
      {/* Middle ring */}
      <Animated.View
        style={[
          styles.middleRing,
          {
            transform: [{ scale: middleScale }],
            opacity: middleOpacity,
          },
        ]}
      />
      {/* Center circle */}
      <View style={styles.centerCircle}>
        <Text style={styles.centerIcon}>{'\u{1F4F6}'}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    width: 120,
    height: 120,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outerRing: {
    position: 'absolute',
    width: 120,
    height: 120,
    borderRadius: 60,
    borderWidth: 2,
    borderColor: 'rgba(91,138,154,0.20)',
  },
  middleRing: {
    position: 'absolute',
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 2,
    borderColor: 'rgba(91,138,154,0.40)',
  },
  centerCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(91,138,154,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerIcon: {
    fontSize: 24,
    color: theme.primary,
  },
});
