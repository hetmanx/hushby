/**
 * Theme constants from the design specification.
 * Dark mode is the primary design target.
 */

export const colors = {
  dark: {
    background: '#0D1117',
    surface: '#161B22',
    surfaceElevated: '#1C2129',
    primary: '#5B8A9A',
    primaryLight: '#3A6070',
    secondary: '#6B9B63',
    accent: '#C49A5A',
    danger: '#A05050',
    textPrimary: '#C8D4D4',
    textSecondary: '#7A9090',
    textMuted: '#4A5F5F',
    border: '#262D35',
    statusGreen: '#4A9B6A',
    statusAmber: '#C49A5A',
    statusRed: '#A05050',
    overlayGradientTop: 'rgba(13,17,23,0.85)',
    overlayGradientBottom: 'rgba(13,17,23,0.90)',
    videoPlaceholder: '#0A0E13',
  },
  light: {
    background: '#F5F0EB',
    surface: '#FFFFFF',
    surfaceElevated: '#FFFFFF',
    primary: '#5B7B8A',
    primaryLight: '#8AABB8',
    secondary: '#A8C5A0',
    accent: '#E8B87A',
    danger: '#C47070',
    textPrimary: '#2C3E3E',
    textSecondary: '#6B8585',
    textMuted: '#9BAFAF',
    border: '#D4DDD8',
    statusGreen: '#4A9B6A',
    statusAmber: '#E8B87A',
    statusRed: '#C47070',
    overlayGradientTop: 'rgba(245,240,235,0.85)',
    overlayGradientBottom: 'rgba(245,240,235,0.90)',
    videoPlaceholder: '#E8E3DE',
  },
} as const;

/** Active theme - dark mode primary */
export const theme = colors.dark;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
} as const;

export const borderRadius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  full: 9999,
} as const;

export const typography = {
  heading1: {
    fontSize: 28,
    fontWeight: '700' as const,
    lineHeight: 36,
  },
  heading2: {
    fontSize: 22,
    fontWeight: '600' as const,
    lineHeight: 28,
  },
  body: {
    fontSize: 16,
    fontWeight: '400' as const,
    lineHeight: 22,
  },
  bodyLarge: {
    fontSize: 18,
    fontWeight: '400' as const,
    lineHeight: 24,
  },
  caption: {
    fontSize: 13,
    fontWeight: '400' as const,
    lineHeight: 18,
  },
  button: {
    fontSize: 16,
    fontWeight: '600' as const,
    lineHeight: 22,
  },
  buttonLarge: {
    fontSize: 18,
    fontWeight: '600' as const,
    lineHeight: 24,
  },
  mono: {
    fontSize: 14,
    fontWeight: '400' as const,
    lineHeight: 20,
  },
} as const;
