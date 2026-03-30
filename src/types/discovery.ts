/**
 * Types for mDNS/Zeroconf service discovery.
 */

export interface DiscoveredService {
  name: string;
  host: string;
  ip: string;
  port: number;
  txt: Record<string, string>;
}

export type DiscoveryState =
  | { status: 'idle' }
  | { status: 'scanning' }
  | { status: 'found'; services: DiscoveredService[] }
  | { status: 'error'; error: string };

export interface AdvertiserConfig {
  serviceName: string;
  port: number;
  txt?: Record<string, string>;
}
