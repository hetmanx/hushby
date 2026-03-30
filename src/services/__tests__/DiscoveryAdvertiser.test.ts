import Zeroconf from 'react-native-zeroconf';
import { DiscoveryAdvertiser, AdvertiserCallbacks } from '../DiscoveryAdvertiser';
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

describe('DiscoveryAdvertiser', () => {
  let advertiser: DiscoveryAdvertiser;
  let callbacks: {
    onPublished: jest.Mock;
    onError: jest.Mock;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    callbacks = {
      onPublished: jest.fn(),
      onError: jest.fn(),
    };
    advertiser = new DiscoveryAdvertiser(callbacks);
  });

  afterEach(() => {
    advertiser.destroy();
  });

  describe('publish', () => {
    it('should call publishService with correct parameters', () => {
      advertiser.publish(12345, 'iPhone');

      // Access the internal Zeroconf mock instance
      // The mock Zeroconf is created in the constructor
      const zeroconfInstance = (advertiser as any).zeroconf as Zeroconf;
      expect(zeroconfInstance.publishService).toHaveBeenCalledWith(
        MDNS.SERVICE_TYPE,
        MDNS.PROTOCOL,
        MDNS.DOMAIN,
        'hushby-iPhone',
        12345,
        { version: MDNS.TXT_VERSION, mode: 'child' },
      );
    });

    it('should construct service name as hushby-<deviceName>', () => {
      advertiser.publish(8080, 'MyDevice');

      const zeroconfInstance = (advertiser as any).zeroconf as Zeroconf;
      const call = (zeroconfInstance.publishService as jest.Mock).mock.calls[0];
      expect(call[3]).toBe('hushby-MyDevice');
    });
  });

  describe('unpublish', () => {
    it('should use the same service name as publish (name consistency)', () => {
      advertiser.publish(12345, 'iPhone');

      // Simulate the published event
      const zeroconfInstance = (advertiser as any).zeroconf as Zeroconf;
      zeroconfInstance.emit('published');

      advertiser.unpublish();

      expect(zeroconfInstance.unpublishService).toHaveBeenCalledWith(
        'hushby-iPhone',
      );
    });

    it('should not call unpublishService if not published', () => {
      advertiser.unpublish();

      const zeroconfInstance = (advertiser as any).zeroconf as Zeroconf;
      expect(zeroconfInstance.unpublishService).not.toHaveBeenCalled();
    });
  });

  describe('destroy', () => {
    it('should unpublish and clean up listeners', () => {
      advertiser.publish(12345, 'iPhone');
      const zeroconfInstance = (advertiser as any).zeroconf as Zeroconf;
      zeroconfInstance.emit('published');

      advertiser.destroy();

      expect(zeroconfInstance.unpublishService).toHaveBeenCalled();
      expect(zeroconfInstance.removeDeviceListeners).toHaveBeenCalled();
      expect(zeroconfInstance.stop).toHaveBeenCalled();
    });
  });

  describe('error handling', () => {
    it('should call onError when zeroconf emits an error', () => {
      const error = new Error('mDNS failed');
      const zeroconfInstance = (advertiser as any).zeroconf as Zeroconf;
      zeroconfInstance.emit('error', error);

      expect(callbacks.onError).toHaveBeenCalledWith(error);
    });

    it('should call onError if publishService throws', () => {
      const zeroconfInstance = (advertiser as any).zeroconf as Zeroconf;
      (zeroconfInstance.publishService as jest.Mock).mockImplementationOnce(() => {
        throw new Error('Publish failed');
      });

      advertiser.publish(12345, 'iPhone');

      expect(callbacks.onError).toHaveBeenCalledWith(
        expect.objectContaining({ message: 'Publish failed' }),
      );
    });
  });
});
