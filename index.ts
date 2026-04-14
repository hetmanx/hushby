// Polyfill Buffer for react-native-tcp-socket / SignalingServer
import { Buffer } from 'buffer';
(globalThis as any).Buffer = Buffer;

// expo-router entry point
import 'expo-router/entry';
