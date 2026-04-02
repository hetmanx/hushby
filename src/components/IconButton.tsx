/**
 * Round semi-transparent icon button.
 * 56x56dp touch target for sleepy parents.
 * Renders proper vector icons from @expo/vector-icons.
 */
import React from 'react';
import { Pressable, StyleSheet, ViewStyle } from 'react-native';
import { Feather } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Ionicons } from '@expo/vector-icons';
import { theme } from '../constants';

type FeatherName = ComponentProps<typeof Feather>['name'];
type IonName = ComponentProps<typeof Ionicons>['name'];

/**
 * Map logical icon names used in the app to actual Feather icon names.
 * For icons not in Feather, we fall back to Ionicons via IONICONS_MAP.
 */
const FEATHER_MAP: Record<string, FeatherName> = {
  'camera-flip': 'refresh-cw', // fallback, real one uses Ionicons
  settings: 'settings',
  'arrow-left': 'arrow-left',
  'volume-on': 'volume-2',
  'volume-off': 'volume-x',
  'phone-off': 'phone-off',
  wifi: 'wifi',
  'chevron-right': 'chevron-right',
  camera: 'camera',
  eye: 'eye',
  monitor: 'monitor',
  info: 'info',
};

const IONICONS_MAP: Record<string, IonName> = {
  'camera-flip': 'camera-reverse',
};

interface Props {
  icon: string;
  onPress: () => void;
  size?: number;
  variant?: 'default' | 'danger';
  active?: boolean;
  disabled?: boolean;
  accessibilityLabel: string;
  style?: ViewStyle;
}

export function IconButton({
  icon,
  onPress,
  size = 56,
  variant = 'default',
  active = false,
  disabled = false,
  accessibilityLabel,
  style,
}: Props) {
  const isDanger = variant === 'danger';
  const iconSize = Math.round(size * 0.43);
  const iconColor = isDanger
    ? '#A05050'
    : disabled
      ? theme.textMuted
      : theme.textPrimary;

  const renderIcon = () => {
    if (IONICONS_MAP[icon]) {
      return (
        <Ionicons name={IONICONS_MAP[icon]} size={iconSize} color={iconColor} />
      );
    }
    const featherName = FEATHER_MAP[icon] ?? (icon as FeatherName);
    return <Feather name={featherName} size={iconSize} color={iconColor} />;
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.button,
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: pressed
            ? 'rgba(22,27,34,0.90)'
            : isDanger
              ? 'rgba(160,80,80,0.25)'
              : active
                ? 'rgba(160,80,80,0.30)'
                : 'rgba(22,27,34,0.70)',
          opacity: disabled ? 0.4 : 1,
        },
        style,
      ]}
    >
      {renderIcon()}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
