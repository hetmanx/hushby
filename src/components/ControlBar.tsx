/**
 * Bottom control bar with action buttons.
 * Used on the parent monitoring screen for mute/disconnect controls.
 */
import React from 'react';
import { View, StyleSheet } from 'react-native';
import { spacing } from '../constants';
import { IconButton } from './IconButton';

interface ControlAction {
  icon: string;
  onPress: () => void;
  variant?: 'default' | 'danger';
  active?: boolean;
  disabled?: boolean;
  accessibilityLabel: string;
}

interface Props {
  actions: ControlAction[];
}

export function ControlBar({ actions }: Props) {
  return (
    <View style={styles.container}>
      {actions.map((action, index) => (
        <IconButton
          key={index}
          icon={action.icon}
          onPress={action.onPress}
          variant={action.variant}
          active={action.active}
          disabled={action.disabled}
          size={56}
          accessibilityLabel={action.accessibilityLabel}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 20,
    paddingBottom: spacing.lg,
  },
});
