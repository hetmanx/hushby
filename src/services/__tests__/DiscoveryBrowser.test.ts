import Zeroconf from 'react-native-zeroconf';
import { DiscoveryBrowser, BrowserCallbacks } from '../DiscoveryBrowser';
import { MDNS } from '../../constants';

// Mock the logger
jest.mock('../../utils/logger', () => ({
  childLogger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
  parentLogger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
  appLogger: {
    debug: jest.fn(),
    info: jest.fn(),
    warn: jest.fn(),
    error: jest.fn(),
  },
}));

describe('DiscoveryBrowser', () => {
  let browser: DiscoveryBrowser;
  let callbacks: {
    onServiceFound: jest.Mock;
    onServiceRemoved: jest.Mock;
    onError: jest.Mock;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    callbacks = {
      onServiceFound: jest.fn(),
      onServiceRemoved: jest.fn(),
      onError: jest.fn(),
    };
    browser = new DiscoveryBrowser(callbacks);
  });

  afterEach(() => {
    browser.destroy();
  });

  describe('startScan', () => {
    it('should call zeroconf.scan with the correct service type', () => {
      browser.startScan();

      const zeroconfInstance = (browser as any).zeroconf as Zeroconf;
      expect(zeroconfInstance.scan).toHaveBeenCalledWith(
        MDNS.SERVICE_TYPE,
        MDNS.PROTOCOL,
        MDNS.DOMAIN,
      );
    });

    it('should not start a second scan if already scanning', () => {
      browser.startScan();
      browser.startScan();

      const zeroconfInstance = (browser as any).zeroconf as Zeroconf;
      expect(zeroconfInstance.scan).toHaveBeenCalledTimes(1);
    });

    it('should call onError if scan throws', () => {
      const zeroconfInstance = (browser as any).zeroconf as Zeroconf;
      (zeroconfInstance.scan as jest.Mock).mockImplementationOnce(() => {
        throw new Error('Scan failed');
      });

      browser.startScan();

      expect(callbacks.onError).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Scan failed' }),
      );
    });
  });

  describe('stopScan', () => {
    it('should call zeroconf.stop when scanning', () => {
      browser.startScan();
      browser.stopScan();

      const zeroconfInstance = (browser as any).zeroconf as Zeroconf;
      expect(zeroconfInstance.stop).toHaveBeenCalled();
    });

    it('should not call zeroconf.stop if not scanning', () => {
      browser.stopScan();

      const zeroconfInstance = (browser as any).zeroconf as Zeroconf;
      expect(zeroconfInstance.stop).not.toHaveBeenCalled();
    });
  });

  describe('service resolution', () => {
    it('should call onServiceFound when a service is resolved', () => {
      const zeroconfInstance = (browser as any).zeroconf as Zeroconf;

      zeroconfInstance.emit('resolved', {
        name: 'hushby-iPhone',
        host: 'iPhone.local',
        addresses: ['192.168.1.50'],
        port: 12345,
        txt: { version: '1', mode: 'child' },
      });

      expect(callbacks.onServiceFound).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'hushby-iPhone',
          ip: '192.168.1.50',
          port: 12345,
          txt: { version: '1', mode: 'child' },
        }),
      );
    });

    it('should prefer IPv4 address from the addresses array', () => {
      const zeroconfInstance = (browser as any).zeroconf as Zeroconf;

      zeroconfInstance.emit('resolved', {
        name: 'hushby-iPhone',
        host: 'iPhone.local',
        addresses: ['fe80::1%en0', '192.168.1.50'],
        port: 12345,
        txt: {},
      });

      const foundService = callbacks.onServiceFound.mock.calls[0][0];
      expect(foundService.ip).toBe('192.168.1.50');
    });

    it('should track resolved services in getServices', () => {
      const zeroconfInstance = (browser as any).zeroconf as Zeroconf;

      zeroconfInstance.emit('resolved', {
        name: 'hushby-iPhone',
        host: 'iPhone.local',
        addresses: ['192.168.1.50'],
        port: 12345,
        txt: {},
      });

      const services = browser.getServices();
      expect(services).toHaveLength(1);
      expect(services[0].name).toBe('hushby-iPhone');
    });
  });

  describe('service removal', () => {
    it('should call onServiceRemoved and remove from internal map', () => {
      const zeroconfInstance = (browser as any).zeroconf as Zeroconf;

      // First, add a service
      zeroconfInstance.emit('resolved', {
        name: 'hushby-iPhone',
        host: 'iPhone.local',
        addresses: ['192.168.1.50'],
        port: 12345,
        txt: {},
      });

      expect(browser.getServices()).toHaveLength(1);

      // Now remove it
      zeroconfInstance.emit('removed', 'hushby-iPhone');

      expect(callbacks.onServiceRemoved).toHaveBeenCalledWith('hushby-iPhone');
      expect(browser.getServices()).toHaveLength(0);
    });
  });

  describe('destroy', () => {
    it('should stop scanning and clear services', () => {
      browser.startScan();

      const zeroconfInstance = (browser as any).zeroconf as Zeroconf;

      // Add a service
      zeroconfInstance.emit('resolved', {
        name: 'hushby-iPhone',
        host: 'iPhone.local',
        addresses: ['192.168.1.50'],
        port: 12345,
        txt: {},
      });

      browser.destroy();

      expect(zeroconfInstance.stop).toHaveBeenCalled();
      expect(zeroconfInstance.removeDeviceListeners).toHaveBeenCalled();
      expect(browser.getServices()).toHaveLength(0);
    });
  });

  describe('error handling', () => {
    it('should call onError when zeroconf emits an error', () => {
      const error = new Error('mDNS error');
      const zeroconfInstance = (browser as any).zeroconf as Zeroconf;
      zeroconfInstance.emit('error', error);

      expect(callbacks.onError).toHaveBeenCalledWith(error);
    });
  });
});
