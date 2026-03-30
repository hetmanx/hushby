/**
 * Manual mock for react-native-tcp-socket.
 * Provides a mock TcpSocket.createServer that simulates TCP server behavior.
 */
const EventEmitter = require('events');

class MockSocket extends EventEmitter {
  write = jest.fn();
  destroy = jest.fn();
}

class MockServer extends EventEmitter {
  private _connectionHandler: ((socket: MockSocket) => void) | null = null;
  private _port = 0;

  constructor(connectionHandler: (socket: MockSocket) => void) {
    super();
    this._connectionHandler = connectionHandler;
  }

  listen = jest.fn().mockImplementation((opts: { port: number; host: string }, cb: () => void) => {
    this._port = opts.port === 0 ? 12345 : opts.port;
    if (cb) setTimeout(cb, 0);
  });

  address = jest.fn().mockImplementation(() => ({
    port: this._port || 12345,
    family: 'IPv4',
    address: '0.0.0.0',
  }));

  close = jest.fn();

  /** Test helper: simulate a new client connection */
  simulateConnection(): MockSocket {
    const socket = new MockSocket();
    if (this._connectionHandler) {
      this._connectionHandler(socket);
    }
    return socket;
  }
}

const TcpSocket = {
  createServer: jest.fn().mockImplementation((handler: (socket: MockSocket) => void) => {
    return new MockServer(handler);
  }),
};

export default TcpSocket;
export { MockSocket, MockServer };
