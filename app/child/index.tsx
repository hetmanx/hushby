/**
 * Child Station Screen.
 * Full-screen camera preview with overlay controls.
 * The phone is placed in the baby's room facing the crib.
 */
import React, { useState, useCallback, useEffect } from 'react';
import { View, Text, Pressable, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { VideoView } from '../../src/components/VideoView';
import { ConnectionStatus } from '../../src/components/ConnectionStatus';
import { IconButton } from '../../src/components/IconButton';
import { OverlayGradient } from '../../src/components/OverlayGradient';
import { WhiteNoiseControl } from '../../src/components/WhiteNoiseControl';
import { useChildStation } from '../../src/hooks/useChildStation';
import { usePermissions } from '../../src/hooks/usePermissions';
import { useSettings } from '../../src/hooks/useSettings';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { theme, spacing, typography } from '../../src/constants';

export default function ChildStationScreen() {
  const router = useRouter();
  const { settings, isLoading, setCameraFacing, clearMode } = useSettings();
  const permissions = usePermissions();
  // Gate the station on permissions as well as settings: starting capture
  // early fires the OS prompt behind our own "Grant Access" screen, and a
  // denial then latched the screen into a failed state forever.
  const { connectionInfo, localStreamURL, activeFacing, switchCamera } =
    useChildStation(
      settings.cameraFacing,
      !isLoading && permissions.state.allGranted,
    );

  const [permissionsRequested, setPermissionsRequested] = useState(false);

  const handleRequestPermissions = useCallback(async () => {
    await permissions.request();
    setPermissionsRequested(true);
  }, [permissions]);

  // The preference is the single writer of the camera hardware: the flip
  // button and the Settings screen both just write it, and this effect makes
  // the hardware follow. One writer means no double-flip race.
  //
  // On failure the preference snaps back to the live camera. That keeps the
  // two in agreement (so `mirror`, which reads activeFacing, is never wrong)
  // and -- crucially -- un-wedges the retry: leaving them mismatched would
  // freeze this effect's deps and it would never fire again.
  useEffect(() => {
    if (!activeFacing || settings.cameraFacing === activeFacing) return;
    let cancelled = false;
    void (async () => {
      const next = await switchCamera();
      if (!cancelled && !next) setCameraFacing(activeFacing);
    })();
    return () => {
      cancelled = true;
    };
  }, [settings.cameraFacing, activeFacing, switchCamera, setCameraFacing]);

  const handleFlipCamera = useCallback(() => {
    if (!activeFacing) return;
    setCameraFacing(activeFacing === 'front' ? 'back' : 'front');
  }, [activeFacing, setCameraFacing]);

  const handleOpenSettings = useCallback(() => {
    router.push('/settings');
  }, [router]);

  const handleChangeMode = useCallback(() => {
    clearMode();
    router.replace('/');
  }, [clearMode, router]);

  // While the initial OS permission check is in flight, render nothing —
  // prevents the "Grant Access" screen from flashing for already-granted users.
  if (!permissions.ready) {
    return <SafeAreaView style={styles.permissionContainer} />;
  }

  // Show permission request screen if not granted
  if (!permissions.state.allGranted && !permissionsRequested) {
    return (
      <SafeAreaView style={styles.permissionContainer}>
        <Text style={styles.permissionTitle}>Camera & Microphone Access</Text>
        <Text style={styles.permissionText}>
          Hushby needs camera and microphone access to stream to the parent
          device.
        </Text>
        <Pressable style={styles.permissionButton} onPress={handleRequestPermissions}>
          <Text style={styles.permissionButtonText}>Grant Access</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  if (permissions.state.camera === 'denied' || permissions.state.microphone === 'denied') {
    return (
      <SafeAreaView style={styles.permissionContainer}>
        <Text style={styles.permissionTitle}>Permission Denied</Text>
        <Text style={styles.permissionText}>
          Camera and microphone permissions are required. Please enable them in
          Settings.
        </Text>
        <Pressable style={styles.permissionButton} onPress={permissions.openSettings}>
          <Text style={styles.permissionButtonText}>Open Settings</Text>
        </Pressable>
        <Pressable
          style={[styles.permissionButton, styles.secondaryButton]}
          onPress={handleChangeMode}
        >
          <Text style={styles.secondaryButtonText}>Change Mode</Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  const getSubStatus = () => {
    switch (connectionInfo.phase) {
      case 'advertising':
        return 'Broadcasting on local network...';
      case 'connected':
        return connectionInfo.remoteName
          ? `1 parent connected`
          : '1 parent connected';
      case 'reconnecting':
        return 'Reconnecting...';
      case 'failed':
        return connectionInfo.error ?? 'Connection failed';
      default:
        return '';
    }
  };

  const getMainStatus = () => {
    switch (connectionInfo.phase) {
      case 'advertising':
        return 'Waiting for connection';
      case 'connected':
        return 'Baby is being monitored';
      case 'reconnecting':
        return 'Connection lost';
      default:
        return 'Starting...';
    }
  };

  return (
    <View style={styles.container}>
      {/* Camera Preview */}
      <View style={StyleSheet.absoluteFill}>
        <VideoView
          streamURL={localStreamURL}
          objectFit="cover"
          mirror={activeFacing === 'front'}
          placeholder="Starting camera..."
        />
      </View>

      {/* Top Overlay */}
      <OverlayGradient position="top" height={120}>
        <SafeAreaView edges={['top']}>
          <View style={styles.topBar}>
            <ConnectionStatus
              phase={connectionInfo.phase}
              remoteName={connectionInfo.remoteName}
            />
            <View style={styles.topRight}>
              <IconButton
                icon="camera-flip"
                onPress={handleFlipCamera}
                size={48}
                accessibilityLabel="Flip camera"
              />
              <IconButton
                icon="settings"
                onPress={handleOpenSettings}
                size={48}
                accessibilityLabel="Settings"
              />
            </View>
          </View>
        </SafeAreaView>
      </OverlayGradient>

      {/* Bottom Overlay */}
      <OverlayGradient position="bottom" height={160}>
        <SafeAreaView edges={['bottom']} style={styles.bottomContent}>
          <MaterialCommunityIcons name="shield-check" size={32} color={theme.primary} />
          <Text style={styles.mainStatus}>{getMainStatus()}</Text>
          <Text style={styles.subStatus}>{getSubStatus()}</Text>
          <View style={styles.whiteNoiseRow}>
            <WhiteNoiseControl variant="overlay" />
          </View>
          <Pressable onPress={handleChangeMode} style={styles.changeModeLink}>
            <Text style={styles.changeModeLinkText}>Tap to change mode</Text>
          </Pressable>
        </SafeAreaView>
      </OverlayGradient>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.videoPlaceholder,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  topRight: {
    flexDirection: 'row',
    gap: 12,
  },
  bottomContent: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: spacing.lg,
  },
  mainStatus: {
    ...typography.bodyLarge,
    color: theme.textPrimary,
    marginTop: 12,
  },
  subStatus: {
    ...typography.caption,
    color: theme.textSecondary,
    marginTop: spacing.xs,
  },
  whiteNoiseRow: {
    alignSelf: 'stretch',
    // Sits below the substatus text with breathing room — nudged down from
    // spacing.md (16) after device smoke-test feedback that the control was
    // crammed against the status text.
    marginTop: spacing.lg,
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.lg,
  },
  changeModeLink: {
    marginTop: spacing.lg,
    padding: spacing.sm,
  },
  changeModeLinkText: {
    ...typography.caption,
    color: theme.textMuted,
  },
  permissionContainer: {
    flex: 1,
    backgroundColor: theme.background,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xl,
  },
  permissionTitle: {
    ...typography.heading2,
    color: theme.textPrimary,
    marginBottom: spacing.md,
    textAlign: 'center',
  },
  permissionText: {
    ...typography.body,
    color: theme.textSecondary,
    textAlign: 'center',
    marginBottom: spacing.xl,
  },
  permissionButton: {
    backgroundColor: theme.primary,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: 12,
    marginTop: spacing.md,
    minWidth: 200,
    alignItems: 'center',
  },
  permissionButtonText: {
    ...typography.buttonLarge,
    color: '#FFFFFF',
  },
  secondaryButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: theme.border,
  },
  secondaryButtonText: {
    ...typography.button,
    color: theme.textSecondary,
  },
});
