/**
 * Discovered device list item for the scanning screen.
 * Shows device name, IP address, and a connect arrow.
 */
import React from 'react';
import { Pressable, View, Text, StyleSheet } from 'react-native';
import type { DiscoveredService } from '../types/discovery';
import { theme, spacing, borderRadius, typography } from '../constants';

interface Props {
  service: DiscoveredService;
  onPress: (service: DiscoveredService) => void;
  connecting?: boolean;
  failed?: boolean;
}

export function DeviceCard({ service, onPress, connecting, failed }: Props) {
  const borderColor = failed
    ? theme.danger
    : connecting
      ? theme.accent
      : theme.border;

  return (
    <Pressable
      onPress={() => onPress(service)}
      accessibilityLabel={`Connect to ${service.name}`}
      accessibilityHint={`Baby station at ${service.ip}`}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.card,
        { borderColor },
        pressed && styles.cardPressed,
      ]}
    >
      <View style={styles.row}>
        <View
          style={[
            styles.iconContainer,
            {
              backgroundColor: failed
                ? 'rgba(160,80,80,0.15)'
                : 'rgba(74,155,106,0.15)',
            },
          ]}
        >
          <Text style={styles.icon}>{'\u{1F4F7}'}</Text>
        </View>
        <View style={styles.info}>
          <Text style={styles.name} numberOfLines={1}>
            {service.name || 'Hushby Child Station'}
          </Text>
          <Text style={styles.detail} numberOfLines={1}>
            {connecting
              ? 'Connecting...'
              : failed
                ? 'Failed to connect. Tap to retry.'
                : `${service.ip}:${service.port}`}
          </Text>
        </View>
        <Text style={styles.arrow}>{'\u203A'}</Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    borderRadius: borderRadius.lg,
    backgroundColor: theme.surface,
    borderWidth: 1,
    padding: 20,
  },
  cardPressed: {
    backgroundColor: theme.surfaceElevated,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 9999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 24,
  },
  info: {
    marginLeft: spacing.md,
    flex: 1,
  },
  name: {
    ...typography.bodyLarge,
    color: theme.textPrimary,
  },
  detail: {
    ...typography.caption,
    color: theme.textSecondary,
    marginTop: 2,
  },
  arrow: {
    fontSize: 20,
    color: theme.primary,
  },
});
