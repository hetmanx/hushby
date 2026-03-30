declare module 'react-native-zeroconf' {
  import { EventEmitter } from 'events';

  interface ZeroconfService {
    name: string;
    host: string;
    port: number;
    addresses: string[];
    txt: Record<string, string>;
  }

  export default class Zeroconf extends EventEmitter {
    constructor();
    addDeviceListeners(): void;
    removeDeviceListeners(): void;
    getServices(): Record<string, ZeroconfService>;
    scan(type?: string, protocol?: string, domain?: string): void;
    stop(): void;
    publishService(
      type: string,
      protocol: string,
      domain: string,
      name: string,
      port: number,
      txt?: Record<string, string>,
    ): void;
    unpublishService(name: string): void;
  }
}
