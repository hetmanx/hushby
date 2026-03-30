/**
 * Manual mock for expo-network.
 */
export enum NetworkStateType {
  NONE = 'NONE',
  WIFI = 'WIFI',
  CELLULAR = 'CELLULAR',
  BLUETOOTH = 'BLUETOOTH',
  ETHERNET = 'ETHERNET',
  WIMAX = 'WIMAX',
  VPN = 'VPN',
  OTHER = 'OTHER',
  UNKNOWN = 'UNKNOWN',
}

export const getNetworkStateAsync = jest.fn().mockResolvedValue({
  type: NetworkStateType.WIFI,
  isConnected: true,
  isInternetReachable: true,
});

export const getIpAddressAsync = jest.fn().mockResolvedValue('192.168.1.100');
