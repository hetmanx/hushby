/**
 * Registers an mDNS service so the parent device can discover this child station.
 * Uses react-native-zeroconf for Bonjour/mDNS registration.
 */
import Zeroconf from 'react-native-zeroconf';
import { MDNS } from '../constants';
import { childLogger as log } from '../utils/logger';

const TAG = 'DiscoveryAdvertiser';

export interface AdvertiserCallbacks {
  onError: (error: Error) => void;
}

export class DiscoveryAdvertiser {
  private zeroconf: Zeroconf;
  private callbacks: AdvertiserCallbacks;
  private isPublished = false;
  private publishedName = '';

  constructor(callbacks: AdvertiserCallbacks) {
    this.callbacks = callbacks;
    this.zeroconf = new Zeroconf();

    this.zeroconf.on('published', () => {
      log.info(TAG, 'Service published on mDNS');
      this.isPublished = true;
    });

    this.zeroconf.on('error', (err: any) => {
      const errorMsg = err instanceof Error ? err.message : JSON.stringify(err);
      log.warn(TAG, `mDNS error (non-fatal): ${errorMsg}`);
      // Don't propagate -72001 (service already registered) — we handle it by unpublishing first
      if (errorMsg.includes('-72001')) return;
      this.callbacks.onError(err instanceof Error ? err : new Error(errorMsg));
    });
  }

  /** Register the hushby service on mDNS */
  publish(port: number, deviceName: string): void {
    // Unpublish any stale service first (prevents -72001 error on restart)
    this.unpublish();

    this.publishedName = `hushby-${deviceName}`;
    log.info(TAG, `Publishing service: ${this.publishedName} on port ${port}`);
    try {
      this.zeroconf.publishService(
        MDNS.SERVICE_TYPE,
        MDNS.PROTOCOL,
        MDNS.DOMAIN,
        this.publishedName,
        port,
        { version: MDNS.TXT_VERSION, mode: 'child' },
      );
    } catch (err) {
      log.error(TAG, 'Failed to publish service', err);
      this.callbacks.onError(
        err instanceof Error ? err : new Error('Failed to publish mDNS service'),
      );
    }
  }

  /**
   * Remove the service from mDNS.
   *
   * Gated on "did we ask to publish", not on the async `published` event:
   * closing the child screen before Bonjour confirmed left the record
   * registered, so parents kept seeing a station whose port was dead and the
   * next publish hit the -72001 "already registered" path this is meant to
   * prevent.
   */
  unpublish(): void {
    if (!this.publishedName) return;
    try {
      this.zeroconf.unpublishService(this.publishedName);
    } catch {
      // Best effort
    }
    this.isPublished = false;
    this.publishedName = '';
    log.info(TAG, 'Service unpublished');
  }

  /** Clean up listeners */
  destroy(): void {
    this.unpublish();
    try {
      this.zeroconf.removeDeviceListeners();
      this.zeroconf.stop();
    } catch {
      // Best effort
    }
    log.info(TAG, 'Destroyed');
  }
}
