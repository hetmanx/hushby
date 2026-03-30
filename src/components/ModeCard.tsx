/**
 * Large card for mode selection (Child Station / Parent Station).
 * Follows the design spec: surface background, border, icon container,
 * title, description, chevron.
 */
import React from 'react';
import { Pressable, View, Text, StyleSheet } from 'react-native';
import { theme, spacing, borderRadius, typography } from '../constants';

interface Props {
  icon: string;
  title: string;
  description: string;
  onPress: () => void;
}

export function ModeCard({ icon, title, description, onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={title}
      accessibilityHint={description}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.card,
        pressed && styles.cardPressed,
      ]}
    >
      <View style={styles.row}>
        <View style={styles.iconContainer}>
          <Text style={styles.icon}>{icon}</Text>
        </View>
        <View style={styles.textContainer}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.description}>{description}</Text>
        </View>
        <Text style={styles.chevron}>{'\u203A'}</Text>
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
    borderColor: theme.border,
    padding: spacing.lg,
  },
  cardPressed: {
    backgroundColor: theme.surfaceElevated,
    borderColor: 'rgba(91,138,154,0.30)',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: 9999,
    backgroundColor: 'rgba(91,138,154,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 28,
  },
  textContainer: {
    marginLeft: 20,
    flex: 1,
  },
  title: {
    ...typography.heading2,
    color: theme.textPrimary,
  },
  description: {
    ...typography.body,
    color: theme.textSecondary,
    marginTop: spacing.xs,
  },
  chevron: {
    fontSize: 24,
    color: theme.textMuted,
    alignSelf: 'center',
  },
});
