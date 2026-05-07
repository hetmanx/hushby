import type { Config } from 'jest';

const config: Config = {
  preset: 'react-native',
  transform: {
    '^.+\\.(ts|tsx)$': ['babel-jest', { configFile: './babel.config.js' }],
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?|@expo(nent)?/.*|react-navigation|@react-navigation/.*|react-native-webrtc|react-native-zeroconf|react-native-tcp-socket|react-native-gesture-handler|react-native-screens|react-native-safe-area-context|@react-native-async-storage/async-storage|js-sha1|@ungap))',
  ],
  setupFiles: ['./jest.setup.ts'],
  setupFilesAfterEnv: ['@testing-library/react-native/matchers'],
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.d.ts',
    '!src/**/index.ts',
    '!**/node_modules/**',
  ],
  moduleFileExtensions: ['ts', 'tsx', 'js', 'jsx', 'json'],
  moduleNameMapper: {
    '^expo$': '<rootDir>/__mocks__/expo.ts',
    '^expo/(.*)$': '<rootDir>/__mocks__/expo.ts',
    '^expo-keep-awake$': '<rootDir>/__mocks__/expo-keep-awake.ts',
    '^expo-brightness$': '<rootDir>/__mocks__/expo-brightness.ts',
    '^expo-network$': '<rootDir>/__mocks__/expo-network.ts',
    '^expo-camera$': '<rootDir>/__mocks__/expo-camera.ts',
    '^expo-av$': '<rootDir>/__mocks__/expo-av.ts',
    '^@expo/vector-icons$': '<rootDir>/__mocks__/expo-vector-icons.ts',
    '^@expo/vector-icons/(.*)$': '<rootDir>/__mocks__/expo-vector-icons.ts',
    '\\.(mp3|wav|m4a|ogg)$': '<rootDir>/__mocks__/audio-asset.ts',
  },
};

export default config;
