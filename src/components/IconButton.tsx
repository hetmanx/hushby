/**
 * Round semi-transparent icon button.
 * 56x56dp touch target for sleepy parents.
 * Uses text-based icon symbols instead of an icon library.
 */
import React from 'react';
import { Pressable, Text, StyleSheet, ViewStyle } from 'react-native';
import { theme, borderRadius } from '../constants';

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

// Simple text-based icon mapping
const ICON_MAP: Record<string, string> = {
  'camera-flip': '\u21C4',     // ⇄
  'settings': '\u2699',        // ⚙
  'arrow-left': '\u2190',      // ←
  'volume-on': '\u{1F50A}',   // 🔊
  'volume-off': '\u{1F507}',  // 🔇
  'phone-off': '\u{1F4F5}',   // 📵
  'wifi': '\u{1F4F6}',        // 📶
  'chevron-right': '\u203A',   // ›
  'camera': '\u{1F4F7}',      // 📷
  'eye': '\u{1F441}',         // 👁
  'monitor': '\u{1F4FA}',     // 📺
  'info': '\u{2139}',         // ℹ
};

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
  const iconChar = ICON_MAP[icon] ?? icon;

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
      <Text
        style={[
          styles.icon,
          {
            fontSize: size * 0.43,
            color: disabled ? theme.textMuted : theme.textPrimary,
          },
        ]}
      >
        {iconChar}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    textAlign: 'center',
  },
});
