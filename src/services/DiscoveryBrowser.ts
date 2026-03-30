/**
 * Scans for child stations on the local network via mDNS.
 * Uses react-native-zeroconf for Bonjour/mDNS browsing.
 */
import Zeroconf from 'react-native-zeroconf';
import type { DiscoveredService } from '../types/discovery';
import { MDNS } from '../constants';
import { parentLogger as log } from '../utils/logger';

const TAG = 'DiscoveryBrowser';

export interface BrowserCallbacks {
  onServiceFound: (service: DiscoveredService) => void;
  onServiceRemoved: (name: string) => void;
  onError: (error: Error) => void;
}

export class DiscoveryBrowser {
  private zeroconf: Zeroconf;
  private callbacks: BrowserCallbacks;
  private services = new Map<string, DiscoveredService>();
  private isScanning = false;

  constructor(callbacks: BrowserCallbacks) {
    this.callbacks = callbacks;
    this.zeroconf = new Zeroconf();

    this.zeroconf.on('resolved', (service: Record<string, unknown>) => {
      const discovered: DiscoveredService = {
        name: String(service.name ?? ''),
        host: String(service.host ?? ''),
        ip: this.extractIp(service),
        port: Number(service.port ?? 0),
        txt: (service.txt as Record<string, string>) ?? {},
      };

      log.info(TAG, `Service resolved: ${discovered.name} at ${discovered.ip}:${discovered.port}`);
      this.services.set(discovered.name, discovered);
      this.callbacks.onServiceFound(discovered);
    });

    this.zeroconf.on('removed', (name: string) => {
      log.info(TAG, `Service removed: ${name}`);
      this.services.delete(name);
      this.callbacks.onServiceRemoved(name);
    });

    this.zeroconf.on('error', (err: Error) => {
      log.error(TAG, 'mDNS error', err);
      this.callbacks.onError(err);
    });
  }

  /** Start scanning for hushby services */
  startScan(): void {
    if (this.isScanning) return;
    log.info(TAG, 'Starting mDNS scan');
    this.isScanning = true;
    this.services.clear();
    try {
      this.zeroconf.scan(MDNS.SERVICE_TYPE, MDNS.PROTOCOL, MDNS.DOMAIN);
    } catch (err) {
      log.error(TAG, 'Failed to start scan', err);
      this.isScanning = false;
      this.callbacks.onError(
        err instanceof Error ? err : new Error('Failed to start mDNS scan'),
      );
    }
  }

  /** Stop scanning */
  stopScan(): void {
    if (!this.isScanning) return;
    log.info(TAG, 'Stopping mDNS scan');
    this.isScanning = false;
    try {
      this.zeroconf.stop();
    } catch {
      // Best effort
    }
  }

  /** Get all currently discovered services */
  getServices(): DiscoveredService[] {
    return Array.from(this.services.values());
  }

  /** Clean up listeners */
  destroy(): void {
    this.stopScan();
    try {
      this.zeroconf.removeDeviceListeners();
    } catch {
      // Best effort
    }
    this.services.clear();
    log.info(TAG, 'Destroyed');
  }

  private extractIp(service: Record<string, unknown>): string {
    // react-native-zeroconf may return addresses as an array
    const addresses = service.addresses;
    if (Array.isArray(addresses) && addresses.length > 0) {
      // Prefer IPv4 address
      const ipv4 = addresses.find(
        (addr: unknown) => typeof addr === 'string' && !String(addr).includes(':'),
      );
      return String(ipv4 ?? addresses[0]);
    }
    return String(service.host ?? '');
  }
}
