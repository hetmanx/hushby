/**
 * White/Pink noise toggle control.
 *
 * Row of two pill buttons (White / Pink). The pill labels plus the active
 * pill's filled primary + waveform glyph convey the current state on their
 * own — no leading row label. Reads state from `useWhiteNoise()`; tapping
 * the active pill stops playback, tapping the other pill switches to it.
 *
 * Two variants:
 *  - `light`   — outlined pills on a light/surface background (Mode Selection).
 *  - `overlay` — translucent pills on a dark gradient overlay (Child Station).
 */
import React, { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { theme } from '../constants';
import { useWhiteNoise, type NoiseType } from '../hooks/useWhiteNoise';

type Variant = 'light' | 'overlay';

interface Props {
  variant?: Variant;
}

interface PillProps {
  type: NoiseType;
  label: string;
  isActive: boolean;
  variant: Variant;
  onPress: () => void;
}

const PILL_HIT_SLOP = { top: 8, bottom: 8, left: 6, right: 6 };

function Pill({ type, label, isActive, variant, onPress }: PillProps) {
  const baseA11yLabel = isActive
    ? `Stop ${type} noise. Currently playing.`
    : `Play ${type} noise`;

  const palette = getPillPalette(variant, isActive);

  return (
    <Pressable
      onPress={onPress}
      hitSlop={PILL_HIT_SLOP}
      accessibilityRole="switch"
      accessibilityState={{ checked: isActive }}
      accessibilityLabel={baseA11yLabel}
      accessibilityHint="Plays a continuous soothing noise from this device's speaker. Use hardware volume buttons to adjust."
      style={({ pressed }) => [
        styles.pill,
        {
          backgroundColor: palette.fill,
          borderColor: palette.stroke,
          borderWidth: palette.stroke === 'transparent' ? 0 : 1,
          opacity: pressed ? 0.7 : 1,
        },
      ]}
    >
      <MaterialCommunityIcons
        name="waveform"
        size={14}
        color={palette.icon}
      />
      <Text style={[styles.pillLabel, { color: palette.label }]}>{label}</Text>
    </Pressable>
  );
}

function getPillPalette(variant: Variant, isActive: boolean) {
  if (isActive) {
    return {
      fill: theme.primary,
      stroke: 'transparent',
      icon: '#FFFFFF',
      label: '#FFFFFF',
    };
  }
  if (variant === 'overlay') {
    return {
      fill: '#FFFFFF14',
      stroke: '#C8D4D466',
      icon: theme.textPrimary,
      label: theme.textPrimary,
    };
  }
  return {
    fill: 'transparent',
    stroke: theme.border,
    icon: theme.textSecondary,
    label: theme.textPrimary,
  };
}

export function WhiteNoiseControl({ variant = 'light' }: Props) {
  const { current, play, stop } = useWhiteNoise();

  const handlePress = useCallback(
    (type: NoiseType) => {
      if (current === type) {
        void stop();
      } else {
        void play(type);
      }
    },
    [current, play, stop],
  );

  return (
    <View style={styles.row}>
      <Pill
        type="white"
        label="White"
        isActive={current === 'white'}
        variant={variant}
        onPress={() => handlePress('white')}
      />
      <Pill
        type="pink"
        label="Pink"
        isActive={current === 'pink'}
        variant={variant}
        onPress={() => handlePress('pink')}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 48,
    paddingHorizontal: 4,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 36,
    borderRadius: 9999,
    paddingHorizontal: 14,
    gap: 6,
  },
  pillLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
});
