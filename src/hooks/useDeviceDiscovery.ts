/**
 * Wraps DiscoveryBrowser with React state for use in the scanning screen.
 * Provides timeout hint after DISCOVERY_HINT_MS.
 */
import { useState, useEffect, useRef, useCallback } from 'react';
import { DiscoveryBrowser } from '../services/DiscoveryBrowser';
import type { DiscoveredService, DiscoveryState } from '../types/discovery';
import { TIMEOUTS } from '../constants';
import { parentLogger as log } from '../utils/logger';

const TAG = 'useDeviceDiscovery';

export function useDeviceDiscovery() {
  const [state, setState] = useState<DiscoveryState>({ status: 'idle' });
  const [services, setServices] = useState<DiscoveredService[]>([]);
  const [showHint, setShowHint] = useState(false);

  const browserRef = useRef<DiscoveryBrowser | null>(null);
  const hintTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const startScan = useCallback(() => {
    log.info(TAG, 'Starting scan');
    setServices([]);
    setShowHint(false);
    setState({ status: 'scanning' });

    // Show hint after timeout
    hintTimerRef.current = setTimeout(() => {
      setShowHint(true);
    }, TIMEOUTS.DISCOVERY_HINT_MS);

    const browser = new DiscoveryBrowser({
      onServiceFound: (service) => {
        setServices((prev) => {
          const exists = prev.some((s) => s.name === service.name);
          if (exists) {
            return prev.map((s) => (s.name === service.name ? service : s));
          }
          return [...prev, service];
        });
        setState({ status: 'found', services: [] }); // State indicates found
      },
      onServiceRemoved: (name) => {
        setServices((prev) => prev.filter((s) => s.name !== name));
      },
      onError: (error) => {
        log.error(TAG, 'Discovery error', error);
        setState({ status: 'error', error: error.message });
      },
    });

    browserRef.current = browser;
    browser.startScan();
  }, []);

  const stopScan = useCallback(() => {
    if (hintTimerRef.current) {
      clearTimeout(hintTimerRef.current);
      hintTimerRef.current = null;
    }
    browserRef.current?.destroy();
    browserRef.current = null;
    setState({ status: 'idle' });
  }, []);

  useEffect(() => {
    return () => {
      if (hintTimerRef.current) {
        clearTimeout(hintTimerRef.current);
      }
      browserRef.current?.destroy();
    };
  }, []);

  return {
    state,
    services,
    showHint,
    startScan,
    stopScan,
  };
}
