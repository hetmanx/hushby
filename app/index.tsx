/**
 * Mode Selection Screen.
 * First screen after launch. User picks Child Station or Parent Station.
 * If mode is persisted from a previous session, auto-navigate to that mode.
 */
import React, { useEffect } from 'react';
import { View, Text, StyleSheet, ActivityIndicator } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { ModeCard, WhiteNoiseControl } from '../src/components';
import { useSettings } from '../src/hooks';
import { theme, spacing, typography } from '../src/constants';

export default function ModeSelectionScreen() {
  const router = useRouter();
  const { settings, isLoading, setMode } = useSettings();

  // Auto-navigate if mode is persisted.
  // Wrap in requestAnimationFrame to ensure router is fully mounted.
  useEffect(() => {
    if (!isLoading && settings.mode) {
      requestAnimationFrame(() => {
        router.replace(`/${settings.mode}`);
      });
    }
  }, [isLoading, settings.mode, router]);

  const handleSelectMode = (mode: 'child' | 'parent') => {
    setMode(mode);
    router.push(`/${mode}`);
  };

  if (isLoading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={theme.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        {/* Header */}
        <View style={styles.header}>
          <Feather name="moon" size={56} color={theme.primary} />
          <Text style={styles.appName}>Hushby</Text>
          <Text style={styles.tagline}>Your calm baby monitor</Text>
        </View>

        {/* Mode Cards */}
        <View style={styles.cards}>
          <ModeCard
            icon="video"
            title="Child Station"
            description="Place in baby's room to stream video & audio"
            onPress={() => handleSelectMode('child')}
          />
          <ModeCard
            icon="eye"
            title="Parent Station"
            description="Watch and listen from your phone"
            onPress={() => handleSelectMode('parent')}
          />
        </View>

        {/* White / Pink noise control */}
        <View style={styles.whiteNoiseSection}>
          <View style={styles.divider} />
          <WhiteNoiseControl variant="light" />
        </View>

        {/* Footer */}
        <View style={styles.footer}>
          <Text style={styles.version}>v1.0.0</Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },
  loadingContainer: {
    flex: 1,
    backgroundColor: theme.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl,
  },
  header: {
    alignItems: 'center',
    marginBottom: spacing.xxl,
  },
  appName: {
    ...typography.heading1,
    color: theme.textPrimary,
    marginTop: spacing.md,
  },
  tagline: {
    ...typography.body,
    color: theme.textSecondary,
    marginTop: spacing.sm,
  },
  cards: {
    flex: 1,
    justifyContent: 'center',
    gap: spacing.lg,
  },
  whiteNoiseSection: {
    gap: 12,
    paddingVertical: spacing.md,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.border,
  },
  footer: {
    marginBottom: spacing.xl,
    alignItems: 'center',
  },
  version: {
    ...typography.caption,
    color: theme.textMuted,
  },
});
