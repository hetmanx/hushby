/**
 * Settings Screen.
 * Switch mode, camera selection (child only), about information.
 */
import React, { useCallback } from 'react';
import { View, Text, Pressable, StyleSheet, Switch } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { IconButton } from '../src/components/IconButton';
import { useSettings } from '../src/hooks/useSettings';
import { theme, spacing, typography, borderRadius } from '../src/constants';

export default function SettingsScreen() {
  const router = useRouter();
  const { settings, clearMode, setCameraFacing, setAudioEnabled } = useSettings();

  const handleSwitchMode = useCallback(() => {
    clearMode();
    router.replace('/');
  }, [clearMode, router]);

  const handleBack = useCallback(() => {
    router.back();
  }, [router]);

  const isChild = settings.mode === 'child';

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.content}>
        {/* Header */}
        <View style={styles.header}>
          <IconButton
            icon="arrow-left"
            onPress={handleBack}
            size={48}
            accessibilityLabel="Go back"
          />
          <Text style={styles.title}>Settings</Text>
          <View style={{ width: 48 }} />
        </View>

        {/* Settings sections */}
        <View style={styles.sections}>
          {/* Camera selection (child only) */}
          {isChild && (
            <View style={styles.section}>
              <Text style={styles.sectionLabel}>Camera</Text>
              <View style={styles.segmented}>
                <Pressable
                  style={[
                    styles.segmentButton,
                    settings.cameraFacing === 'front' && styles.segmentActive,
                  ]}
                  onPress={() => setCameraFacing('front')}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      settings.cameraFacing === 'front' &&
                        styles.segmentTextActive,
                    ]}
                  >
                    Front
                  </Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.segmentButton,
                    settings.cameraFacing === 'back' && styles.segmentActive,
                  ]}
                  onPress={() => setCameraFacing('back')}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      settings.cameraFacing === 'back' &&
                        styles.segmentTextActive,
                    ]}
                  >
                    Back
                  </Text>
                </Pressable>
              </View>
            </View>
          )}

          {/* Audio toggle */}
          <View style={styles.section}>
            <Text style={styles.sectionLabel}>Audio</Text>
            <View style={styles.toggleRow}>
              <View style={styles.toggleLabel}>
                <Feather name="mic" size={20} color={theme.textPrimary} />
                <Text style={styles.toggleLabelText}>
                  {isChild ? 'Microphone' : 'Audio'}
                </Text>
              </View>
              <Switch
                value={settings.audioEnabled}
                onValueChange={setAudioEnabled}
                trackColor={{
                  false: theme.border,
                  true: theme.primary,
                }}
                thumbColor="#FFFFFF"
              />
            </View>
          </View>

          {/* Switch mode */}
          <View style={styles.section}>
            <Pressable
              style={styles.switchModeButton}
              onPress={handleSwitchMode}
            >
              <Feather name="repeat" size={20} color={theme.primary} />
              <Text style={styles.switchModeText}>
                {isChild
                  ? 'Switch to Parent Station'
                  : 'Switch to Child Station'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* About */}
        <View style={styles.about}>
          <Text style={styles.aboutText}>Hushby v1.0.0</Text>
          <Text style={styles.aboutSubtext}>Your calm baby monitor</Text>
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
  content: {
    flex: 1,
    paddingHorizontal: spacing.xl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
    marginBottom: spacing.xl,
  },
  title: {
    ...typography.heading2,
    color: theme.textPrimary,
  },
  sections: {
    gap: spacing.lg,
  },
  section: {
    backgroundColor: theme.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: theme.border,
  },
  sectionLabel: {
    ...typography.caption,
    color: theme.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    fontWeight: '600',
    marginBottom: spacing.sm,
  },
  segmented: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  segmentButton: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: borderRadius.md,
    backgroundColor: theme.background,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.border,
  },
  segmentActive: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  segmentText: {
    ...typography.button,
    color: theme.textSecondary,
  },
  segmentTextActive: {
    color: '#FFFFFF',
  },
  toggleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  toggleLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  toggleLabelText: {
    ...typography.body,
    color: theme.textPrimary,
  },
  switchModeButton: {
    flexDirection: 'row',
    paddingVertical: spacing.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: 'transparent',
  },
  switchModeText: {
    ...typography.button,
    color: theme.primary,
    fontWeight: '600',
  },
  about: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    paddingBottom: spacing.xl,
  },
  aboutText: {
    ...typography.caption,
    color: theme.textMuted,
  },
  aboutSubtext: {
    ...typography.caption,
    color: theme.textMuted,
    marginTop: spacing.xs,
    opacity: 0.6,
  },
});
