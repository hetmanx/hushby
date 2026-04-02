/**
 * Discovered device list item for the scanning screen.
 * Shows device name, IP address, and a connect arrow.
 */
import React from 'react';
import { Pressable, View, Text, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';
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
          <Feather
            name="smartphone"
            size={24}
            color={failed ? '#A05050' : '#4A9B6A'}
          />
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
        <Feather name="chevron-right" size={20} color={theme.primary} />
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
});
