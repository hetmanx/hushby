import { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Hushby',
  slug: 'hushby',
  version: '1.0.0',
  orientation: 'portrait',
  icon: './assets/icon.png',
  userInterfaceStyle: 'dark',
  scheme: 'hushby',
  newArchEnabled: true,
  plugins: [
    './plugins/withSwift5ExpoImage',
    './plugins/withPodsDeploymentTarget',
    './plugins/withAudioRouter',
    './plugins/withSceneLifecycle',
    [
      // Replaces the deprecated top-level `splash` key. That legacy path
      // stretched the image to fill the screen (aspect-fit); this renders it
      // as a centred logo at imageWidth points over backgroundColor, which
      // suits an icon-shaped mark. Pass enableFullScreenImage_legacy to get
      // the old full-bleed behaviour back.
      'expo-splash-screen',
      {
        image: './assets/splash-icon.png',
        imageWidth: 220,
        resizeMode: 'contain',
        backgroundColor: '#0D1117',
      },
    ],
    [
      'expo-build-properties',
      {
        ios: {
          deploymentTarget: '18.0',
        },
      },
    ],
    'expo-router',
    [
      'expo-camera',
      {
        cameraPermission:
          'Hushby uses the camera to stream video to the parent device.',
      },
    ],
    [
      'expo-av',
      {
        microphonePermission:
          'Hushby uses the microphone to stream audio to the parent device.',
      },
    ],
  ],
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'com.hushby.app',
    infoPlist: {
      NSCameraUsageDescription:
        'Hushby uses the camera to stream video to the parent device.',
      NSMicrophoneUsageDescription:
        'Hushby uses the microphone to stream audio to the parent device.',
      NSLocalNetworkUsageDescription:
        'Hushby needs local network access to connect the baby monitor between devices.',
      NSBonjourServices: ['_hushby._tcp'],
      UIBackgroundModes: ['audio'],
    },
  },
  android: {
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      // Matches the icon artwork's night sky, so the squircle sits on a
      // continuous field once the launcher applies its own mask shape.
      backgroundColor: '#1F4FA2',
    },
    edgeToEdgeEnabled: true,
    permissions: [
      'CAMERA',
      'RECORD_AUDIO',
      'ACCESS_WIFI_STATE',
      'CHANGE_WIFI_MULTICAST_STATE',
    ],
    package: 'com.hushby.app',
  },
  web: {
    favicon: './assets/favicon.png',
  },
});
