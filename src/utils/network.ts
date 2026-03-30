/**
 * Network utilities for checking WiFi connectivity.
 */
import * as Network from 'expo-network';

export async function isOnWiFi(): Promise<boolean> {
  try {
    const state = await Network.getNetworkStateAsync();
    return state.type === Network.NetworkStateType.WIFI && state.isConnected === true;
  } catch {
    return false;
  }
}

export async function getNetworkInfo(): Promise<{
  isWiFi: boolean;
  isConnected: boolean;
}> {
  try {
    const state = await Network.getNetworkStateAsync();
    return {
      isWiFi: state.type === Network.NetworkStateType.WIFI,
      isConnected: state.isConnected === true,
    };
  } catch {
    return { isWiFi: false, isConnected: false };
  }
}
