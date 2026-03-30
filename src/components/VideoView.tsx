/**
 * RTCView wrapper for displaying a WebRTC video stream.
 * Used on both child (local preview) and parent (remote feed) stations.
 */
import React from 'react';
import { View, StyleSheet, Text } from 'react-native';
import { RTCView } from 'react-native-webrtc';
import { theme, typography, spacing } from '../constants';

interface Props {
  streamURL: string | null;
  objectFit?: 'cover' | 'contain';
  mirror?: boolean;
  placeholder?: string;
}

export function VideoView({
  streamURL,
  objectFit = 'cover',
  mirror = false,
  placeholder = 'No video feed',
}: Props) {
  if (!streamURL) {
    return (
      <View style={styles.placeholder}>
        <Text style={styles.placeholderText}>{placeholder}</Text>
      </View>
    );
  }

  return (
    <RTCView
      streamURL={streamURL}
      style={styles.video}
      objectFit={objectFit}
      mirror={mirror}
      zOrder={0}
    />
  );
}

const styles = StyleSheet.create({
  video: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
  placeholder: {
    flex: 1,
    width: '100%',
    height: '100%',
    backgroundColor: theme.videoPlaceholder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  placeholderText: {
    ...typography.body,
    color: theme.textMuted,
    marginTop: spacing.md,
  },
});
