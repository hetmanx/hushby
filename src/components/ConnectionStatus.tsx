/**
 * Visual connection state indicator: colored dot + status text.
 * The dot pulses when in a connecting/scanning state (amber).
 */
import React, { useEffect, useRef } from 'react';
import { View, Text, Animated, StyleSheet, Easing } from 'react-native';
import type { ConnectionPhase } from '../types/connection';
import { theme, spacing, typography, borderRadius } from '../constants';

interface Props {
  phase: ConnectionPhase;
  remoteName?: string | null;
  compact?: boolean; // If true, show only the dot (no text)
}

function getStatusColor(phase: ConnectionPhase): string {
  switch (phase) {
    case 'connected':
      return theme.statusGreen;
    case 'discovering':
    case 'advertising':
    case 'signaling':
    case 'connecting':
    case 'reconnecting':
      return theme.statusAmber;
    case 'failed':
    case 'closed':
      return theme.statusRed;
    default:
      return theme.textMuted;
  }
}

function getStatusText(phase: ConnectionPhase, remoteName?: string | null): string {
  switch (phase) {
    case 'idle':
      return 'Idle';
    case 'discovering':
      return 'Searching...';
    case 'advertising':
      return 'Waiting for connection';
    case 'signaling':
      return 'Connecting...';
    case 'connecting':
      return 'Connecting...';
    case 'connected':
      return remoteName ? `Connected to ${remoteName}` : 'Connected';
    case 'reconnecting':
      return 'Reconnecting...';
    case 'failed':
      return 'Connection failed';
    case 'closed':
      return 'Disconnected';
    default:
      return '';
  }
}

function shouldPulse(phase: ConnectionPhase): boolean {
  return (
    phase === 'discovering' ||
    phase === 'advertising' ||
    phase === 'signaling' ||
    phase === 'connecting' ||
    phase === 'reconnecting'
  );
}

export function ConnectionStatus({ phase, remoteName, compact = false }: Props) {
  const pulseAnim = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (shouldPulse(phase)) {
      const animation = Animated.loop(
        Animated.sequence([
          Animated.timing(pulseAnim, {
            toValue: 0.4,
            duration: 1000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.timing(pulseAnim, {
            toValue: 1,
            duration: 1000,
            easing: Easing.inOut(Easing.ease),
            useNativeDriver: true,
          }),
        ]),
      );
      animation.start();
      return () => animation.stop();
    } else {
      pulseAnim.setValue(1);
    }
  }, [phase, pulseAnim]);

  const color = getStatusColor(phase);

  if (compact) {
    return (
      <Animated.View
        style={[
          styles.dotCompact,
          { backgroundColor: color, opacity: pulseAnim },
        ]}
        accessibilityLabel={getStatusText(phase, remoteName)}
      />
    );
  }

  return (
    <View style={styles.container}>
      <Animated.View
        style={[styles.dot, { backgroundColor: color, opacity: pulseAnim }]}
      />
      <Text style={styles.text} numberOfLines={1}>
        {getStatusText(phase, remoteName)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 44,
  },
  dot: {
    width: 12,
    height: 12,
    borderRadius: borderRadius.full,
  },
  dotCompact: {
    width: 12,
    height: 12,
    borderRadius: borderRadius.full,
    // Shadow for visibility on video
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.5,
    shadowRadius: 2,
    elevation: 3,
  },
  text: {
    ...typography.caption,
    color: theme.textPrimary,
  },
});
