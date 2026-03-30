/**
 * Manual mock for react-native-zeroconf.
 * EventEmitter-based mock that simulates mDNS publish/scan behavior.
 */
const EventEmitter = require('events');

class Zeroconf extends EventEmitter {
  scan = jest.fn();
  stop = jest.fn();
  getServices = jest.fn().mockReturnValue({});
  publishService = jest.fn();
  unpublishService = jest.fn();
  removeDeviceListeners = jest.fn();
}

export default Zeroconf;
