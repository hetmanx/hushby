export { theme, colors, spacing, borderRadius, typography } from './theme';

export const MDNS = {
  SERVICE_TYPE: 'hushby',
  PROTOCOL: 'tcp',
  DOMAIN: 'local.',
  TXT_VERSION: '1',
} as const;

export const TIMEOUTS = {
  DISCOVERY_HINT_MS: 10_000,
  RECONNECT_BASE_MS: 2_000,
  RECONNECT_MAX_MS: 30_000,
  RECONNECT_MAX_ATTEMPTS: 5,
  ICE_DISCONNECTED_GRACE_MS: 2_000,
  WS_PING_INTERVAL_MS: 15_000,
  OVERLAY_AUTO_HIDE_MS: 5_000,
  OVERLAY_FADE_OUT_MS: 500,
  OVERLAY_FADE_IN_MS: 200,
} as const;

export const MEDIA = {
  VIDEO_WIDTH: 640,
  VIDEO_HEIGHT: 480,
  FRAME_RATE: 15,
  DEFAULT_FACING: 'environment' as const,
} as const;

export const STORAGE_KEYS = {
  MODE: 'hushby:mode',
  SETTINGS: 'hushby:settings',
} as const;
