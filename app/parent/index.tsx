/**
 * Parent Station Screen.
 * Phase 1: Scanning/connecting -- discover child stations on the network.
 * Phase 2: Monitoring -- full-screen video feed with overlay controls.
 *
 * This single screen handles both phases based on connection state.
 */
import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  FlatList,
  Pressable,
  StyleSheet,
  Animated,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { VideoView } from '../../src/components/VideoView';
import { ConnectionStatus } from '../../src/components/ConnectionStatus';
import { ControlBar } from '../../src/components/ControlBar';
import { IconButton } from '../../src/components/IconButton';
import { DeviceCard } from '../../src/components/DeviceCard';
import { ScanningAnimation } from '../../src/components/ScanningAnimation';
import { OverlayGradient } from '../../src/components/OverlayGradient';
import { useParentStation } from '../../src/hooks/useParentStation';
import { useSettings } from '../../src/hooks/useSettings';
import type { DiscoveredService } from '../../src/types/discovery';
import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import { theme, spacing, typography, TIMEOUTS } from '../../src/constants';

export default function ParentStationScreen() {
  const router = useRouter();
  const { clearMode } = useSettings();
  const {
    connectionInfo,
    remoteStreamURL,
    discoveredServices,
    isMuted,
    connectToService,
    disconnect,
    toggleMute,
  } = useParentStation();

  const [connectingService, setConnectingService] = useState<string | null>(null);
  const [showOverlays, setShowOverlays] = useState(true);
  const [now, setNow] = useState(() => new Date());
  const overlayOpacity = useRef(new Animated.Value(1)).current;
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const isMonitoring =
    connectionInfo.phase === 'connected' ||
    connectionInfo.phase === 'reconnecting';

  // Clear the per-card "Connecting..." marker once the attempt resolves --
  // success, failure or disconnect. It was only ever set, so a card stayed
  // amber and captioned "Connecting..." forever after the user disconnected.
  useEffect(() => {
    if (
      connectionInfo.phase !== 'signaling' &&
      connectionInfo.phase !== 'connecting'
    ) {
      setConnectingService(null);
    }
  }, [connectionInfo.phase]);

  // Live clock — only ticks while the monitoring overlay is visible.
  useEffect(() => {
    if (!isMonitoring || !showOverlays) return;
    const id = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(id);
  }, [isMonitoring, showOverlays]);

  // Auto-hide overlays during monitoring
  useEffect(() => {
    if (isMonitoring && showOverlays) {
      hideTimerRef.current = setTimeout(() => {
        Animated.timing(overlayOpacity, {
          toValue: 0,
          duration: TIMEOUTS.OVERLAY_FADE_OUT_MS,
          useNativeDriver: true,
        }).start(() => setShowOverlays(false));
      }, TIMEOUTS.OVERLAY_AUTO_HIDE_MS);
    }
    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
    };
  }, [isMonitoring, showOverlays, overlayOpacity]);

  const handleTapVideo = useCallback(() => {
    if (!isMonitoring) return;
    if (!showOverlays) {
      setShowOverlays(true);
      overlayOpacity.setValue(0);
      Animated.timing(overlayOpacity, {
        toValue: 1,
        duration: TIMEOUTS.OVERLAY_FADE_IN_MS,
        useNativeDriver: true,
      }).start();
    }
  }, [isMonitoring, showOverlays, overlayOpacity]);

  const handleConnectToService = useCallback(
    (service: DiscoveredService) => {
      setConnectingService(service.name);
      connectToService(service);
    },
    [connectToService],
  );

  const handleBack = useCallback(() => {
    disconnect();
    clearMode();
    router.replace('/');
  }, [disconnect, clearMode, router]);

  const handleDisconnect = useCallback(() => {
    disconnect();
  }, [disconnect]);

  // Monitoring view (connected or reconnecting)
  if (isMonitoring) {
    return (
      <Pressable style={styles.container} onPress={handleTapVideo}>
        {/* Video feed */}
        <View style={StyleSheet.absoluteFill}>
          <VideoView
            streamURL={remoteStreamURL}
            objectFit="contain"
            placeholder="Waiting for video..."
          />
        </View>

        {/* Persistent minimal status dot (always visible) */}
        {!showOverlays && (
          <SafeAreaView
            edges={['top']}
            style={styles.minimalStatus}
            pointerEvents="none"
          >
            <ConnectionStatus phase={connectionInfo.phase} compact />
          </SafeAreaView>
        )}

        {/* Overlay controls (auto-hiding) */}
        {showOverlays && (
          <Animated.View
            style={[StyleSheet.absoluteFill, { opacity: overlayOpacity }]}
            pointerEvents="box-none"
          >
            {/* Top overlay */}
            <OverlayGradient position="top" height={130}>
              <SafeAreaView edges={['top']}>
                <View style={styles.topBar}>
                  <View style={styles.topLeft}>
                    <IconButton
                      icon="arrow-left"
                      onPress={handleBack}
                      size={48}
                      accessibilityLabel="Go back"
                    />
                    <View style={styles.stationInfo}>
                      <Text style={styles.stationName}>
                        {connectionInfo.remoteName ?? "Baby's Room"}
                      </Text>
                      <View style={styles.qualityRow}>
                        <ConnectionStatus
                          phase={connectionInfo.phase}
                          compact
                        />
                        <Text style={styles.qualityText}>
                          {connectionInfo.phase === 'connected'
                            ? 'Connected'
                            : 'Reconnecting...'}
                        </Text>
                      </View>
                    </View>
                  </View>
                  <View style={styles.topRight}>
                    <Text style={styles.timeDisplay}>
                      {now.toLocaleTimeString([], {
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>
                </View>
              </SafeAreaView>
            </OverlayGradient>

            {/* Bottom overlay */}
            <OverlayGradient position="bottom" height={180}>
              <SafeAreaView edges={['bottom']} style={styles.bottomControls}>
                <ControlBar
                  actions={[
                    {
                      icon: isMuted ? 'volume-off' : 'volume-on',
                      onPress: toggleMute,
                      active: isMuted,
                      accessibilityLabel: isMuted
                        ? 'Unmute audio'
                        : 'Mute audio',
                    },
                    {
                      icon: 'phone-off',
                      onPress: handleDisconnect,
                      variant: 'danger',
                      accessibilityLabel: 'Disconnect',
                    },
                  ]}
                />
              </SafeAreaView>
            </OverlayGradient>
          </Animated.View>
        )}
      </Pressable>
    );
  }

  // Scanning/connecting view
  return (
    <SafeAreaView style={styles.scanContainer}>
      <View style={styles.scanContent}>
        {/* Top bar with back button */}
        <View style={styles.scanTopBar}>
          <IconButton
            icon="arrow-left"
            onPress={handleBack}
            size={48}
            accessibilityLabel="Go back to mode selection"
          />
        </View>

        {/* Search section */}
        <View style={styles.searchSection}>
          <ScanningAnimation />
          <Text style={styles.searchTitle}>Looking for baby station...</Text>
          <Text style={styles.searchSubtitle}>
            Make sure both devices are on the same WiFi network
          </Text>
        </View>

        {/* Device list */}
        <View style={styles.deviceList}>
          <Text style={styles.sectionLabel}>Discovered Devices</Text>
          {discoveredServices.length > 0 ? (
            <FlatList
              data={discoveredServices}
              keyExtractor={(item) => item.name}
              renderItem={({ item }) => (
                <DeviceCard
                  service={item}
                  onPress={handleConnectToService}
                  connecting={connectingService === item.name}
                />
              )}
              contentContainerStyle={styles.deviceListContent}
              ItemSeparatorComponent={() => <View style={{ height: 12 }} />}
            />
          ) : (
            <View style={styles.emptyState}>
              <Feather name="smartphone" size={32} color={theme.textMuted} />
              <Text style={styles.emptyText}>No stations found yet</Text>
            </View>
          )}
        </View>

        {/* Footer tip */}
        <View style={styles.tipContainer}>
          <MaterialCommunityIcons
            name="lightbulb-outline"
            size={16}
            color="#4A5F5F"
          />
          <Text style={styles.tipText}>
            Tip: Start the child station app first
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.videoPlaceholder,
  },
  minimalStatus: {
    position: 'absolute',
    top: 0,
    left: spacing.lg,
    paddingTop: 12,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
  },
  topLeft: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stationInfo: {
    marginLeft: 12,
  },
  stationName: {
    ...typography.button,
    color: theme.textPrimary,
  },
  qualityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: 2,
  },
  qualityText: {
    ...typography.caption,
    color: theme.textSecondary,
  },
  timeDisplay: {
    ...typography.caption,
    color: theme.textPrimary,
  },
  bottomControls: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  // Scanning styles
  scanContainer: {
    flex: 1,
    backgroundColor: theme.background,
  },
  scanContent: {
    flex: 1,
    paddingHorizontal: spacing.xl,
  },
  scanTopBar: {
    paddingTop: spacing.sm,
  },
  searchSection: {
    alignItems: 'center',
    marginTop: spacing.xxl,
  },
  searchTitle: {
    ...typography.heading2,
    color: theme.textPrimary,
    marginTop: spacing.xl,
  },
  searchSubtitle: {
    ...typography.body,
    color: theme.textSecondary,
    marginTop: spacing.sm,
    textAlign: 'center',
  },
  deviceList: {
    flex: 1,
    marginTop: spacing.xxl,
  },
  sectionLabel: {
    ...typography.caption,
    color: theme.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    fontWeight: '600',
    marginBottom: 12,
  },
  deviceListContent: {
    gap: 12,
  },
  emptyState: {
    alignItems: 'center',
    marginTop: spacing.xxl,
  },
  emptyText: {
    ...typography.body,
    color: theme.textMuted,
    marginTop: spacing.sm,
  },
  tipContainer: {
    flexDirection: 'column',
    marginBottom: spacing.xl,
    alignItems: 'center',
    gap: 4,
  },
  tipText: {
    ...typography.caption,
    color: theme.textMuted,
    textAlign: 'center',
  },
});
