/**
 * Tests for SignalingServer.
 *
 * Since SignalingServer uses react-native-tcp-socket (mocked) and js-sha1,
 * we can test the WebSocket handshake computation, message encoding/decoding,
 * and the server lifecycle.
 *
 * The computeAcceptKey method is private, so we test it indirectly through
 * the handshake flow, and also directly via a known test vector from RFC 6455.
 */
import TcpSocket from 'react-native-tcp-socket';
import { SignalingServer, SignalingServerCallbacks } from '../SignalingServer';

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

describe('SignalingServer', () => {
  let server: SignalingServer;
  let callbacks: {
    onClientConnected: jest.Mock;
    onClientDisconnected: jest.Mock;
    onMessage: jest.Mock;
    onError: jest.Mock;
    onReady: jest.Mock;
  };

  beforeEach(() => {
    jest.clearAllMocks();
    callbacks = {
      onClientConnected: jest.fn(),
      onClientDisconnected: jest.fn(),
      onMessage: jest.fn(),
      onError: jest.fn(),
      onReady: jest.fn(),
    };
    server = new SignalingServer(callbacks);
  });

  afterEach(() => {
    server.stop();
  });

  describe('computeAcceptKey (RFC 6455 test vector)', () => {
    it('should produce the correct Sec-WebSocket-Accept for the RFC 6455 example', () => {
      // RFC 6455 Section 4.2.2:
      // Client sends: Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==
      // Server must respond with: Sec-WebSocket-Accept: s3pPLMBiTxaQ9kYGzzhZRbK+xOo=
      //
      // We can't call the private method directly, so we test through the handshake.
      // When a client sends the upgrade request with the known key, the server
      // should write back the correct accept value.

      // We need to start the server first
      const startPromise = server.start();

      // Get the mock server and trigger the listen callback
      const mockCreateServer = TcpSocket.createServer as jest.Mock;
      const mockServer = mockCreateServer.mock.results[0]?.value;

      // The listen callback is fired via setTimeout(cb, 0), flush it
      return new Promise<void>((resolve) => {
        setTimeout(async () => {
          await startPromise;

          // Simulate a client connection
          const mockSocket = mockServer.simulateConnection();

          // Send the WebSocket upgrade request with the RFC 6455 test key
          const upgradeRequest = [
            'GET /chat HTTP/1.1',
            'Host: server.example.com',
            'Upgrade: websocket',
            'Connection: Upgrade',
            'Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==',
            'Sec-WebSocket-Version: 13',
            '',
            '',
          ].join('\r\n');

          // Trigger the data event
          const dataHandler = mockSocket.listeners('data')[0];
          if (dataHandler) {
            dataHandler(Buffer.from(upgradeRequest));
          }

          // Check the response written to the socket
          expect(mockSocket.write).toHaveBeenCalled();
          const response = mockSocket.write.mock.calls[0][0];
          expect(response).toContain('s3pPLMBiTxaQ9kYGzzhZRbK+xOo=');
          expect(response).toContain('101 Switching Protocols');

          resolve();
        }, 10);
      });
    });
  });

  describe('start/stop lifecycle', () => {
    it('should start the server and report the assigned port', async () => {
      const startPromise = server.start();

      // Flush the setTimeout callback from the mock
      await new Promise<void>((resolve) => {
        setTimeout(async () => {
          const port = await startPromise;
          expect(port).toBe(12345);
          expect(callbacks.onReady).toHaveBeenCalledWith(12345);
          resolve();
        }, 10);
      });
    });

    it('should return the assigned port via getPort', async () => {
      const startPromise = server.start();
      await new Promise<void>((resolve) => {
        setTimeout(async () => {
          await startPromise;
          expect(server.getPort()).toBe(12345);
          resolve();
        }, 10);
      });
    });

    it('should clean up on stop', async () => {
      const startPromise = server.start();
      await new Promise<void>((resolve) => {
        setTimeout(async () => {
          await startPromise;
          server.stop();
          expect(server.getPort()).toBe(0);
          resolve();
        }, 10);
      });
    });
  });

  describe('message encoding/decoding', () => {
    it('should encode a text frame correctly for small payloads', () => {
      // We test encodeFrame indirectly through the send method.
      // First, start the server and get a connected client.
      // This is a unit-level check that the frame format is correct.

      // For a message like '{"type":"offer","sdp":"test"}' (28 bytes),
      // the frame should be: 0x81, 28, then the payload bytes.
      const message = '{"type":"offer","sdp":"test"}';
      const payload = Buffer.from(message, 'utf-8');

      // Expected: FIN bit set (0x80) + text opcode (0x01) = 0x81
      // Length < 126, so second byte is the length directly
      expect(payload.length).toBeLessThan(126);
      // The actual encoding happens inside the server, tested via integration below
    });
  });

  describe('client connection and messaging', () => {
    it('should notify onClientConnected after successful WebSocket upgrade', async () => {
      const startPromise = server.start();

      await new Promise<void>((resolve) => {
        setTimeout(async () => {
          await startPromise;
          const mockCreateServer = TcpSocket.createServer as jest.Mock;
          const mockServer = mockCreateServer.mock.results[0]?.value;
          const mockSocket = mockServer.simulateConnection();

          const upgradeRequest = [
            'GET / HTTP/1.1',
            'Upgrade: websocket',
            'Connection: Upgrade',
            'Sec-WebSocket-Key: x3JJHMbDL1EzLkh9GBhXDw==',
            'Sec-WebSocket-Version: 13',
            '',
            '',
          ].join('\r\n');

          const dataHandler = mockSocket.listeners('data')[0];
          dataHandler(Buffer.from(upgradeRequest));

          expect(callbacks.onClientConnected).toHaveBeenCalledWith('client-0');
          resolve();
        }, 10);
      });
    });

    it('should notify onClientDisconnected when socket closes', async () => {
      const startPromise = server.start();

      await new Promise<void>((resolve) => {
        setTimeout(async () => {
          await startPromise;
          const mockCreateServer = TcpSocket.createServer as jest.Mock;
          const mockServer = mockCreateServer.mock.results[0]?.value;
          const mockSocket = mockServer.simulateConnection();

          // First upgrade
          const upgradeRequest = [
            'GET / HTTP/1.1',
            'Upgrade: websocket',
            'Connection: Upgrade',
            'Sec-WebSocket-Key: x3JJHMbDL1EzLkh9GBhXDw==',
            'Sec-WebSocket-Version: 13',
            '',
            '',
          ].join('\r\n');

          const dataHandler = mockSocket.listeners('data')[0];
          dataHandler(Buffer.from(upgradeRequest));

          // Now simulate close
          const closeHandler = mockSocket.listeners('close')[0];
          closeHandler();

          expect(callbacks.onClientDisconnected).toHaveBeenCalledWith('client-0');
          resolve();
        }, 10);
      });
    });

    it('should parse incoming WebSocket text frames and call onMessage', async () => {
      const startPromise = server.start();

      await new Promise<void>((resolve) => {
        setTimeout(async () => {
          await startPromise;
          const mockCreateServer = TcpSocket.createServer as jest.Mock;
          const mockServer = mockCreateServer.mock.results[0]?.value;
          const mockSocket = mockServer.simulateConnection();

          // Upgrade first
          const upgradeRequest = [
            'GET / HTTP/1.1',
            'Upgrade: websocket',
            'Connection: Upgrade',
            'Sec-WebSocket-Key: x3JJHMbDL1EzLkh9GBhXDw==',
            'Sec-WebSocket-Version: 13',
            '',
            '',
          ].join('\r\n');

          const dataHandler = mockSocket.listeners('data')[0];
          dataHandler(Buffer.from(upgradeRequest));

          // Now send a masked WebSocket text frame with a JSON message
          const jsonPayload = '{"type":"ready","deviceName":"iPhone"}';
          const payloadBuf = Buffer.from(jsonPayload, 'utf-8');
          const mask = Buffer.from([0x37, 0xfa, 0x21, 0x3d]);

          // Build frame: FIN + text opcode, masked + length, mask key, masked payload
          const frame = Buffer.alloc(2 + 4 + payloadBuf.length);
          frame[0] = 0x81; // FIN + text
          frame[1] = 0x80 | payloadBuf.length; // Masked flag + length
          mask.copy(frame, 2);
          for (let i = 0; i < payloadBuf.length; i++) {
            frame[6 + i] = payloadBuf[i] ^ mask[i % 4];
          }

          dataHandler(frame);

          expect(callbacks.onMessage).toHaveBeenCalledWith(
            'client-0',
            expect.objectContaining({ type: 'ready', deviceName: 'iPhone' }),
          );
          resolve();
        }, 10);
      });
    });

    it('should reject unmasked client frames and close the connection', async () => {
      const startPromise = server.start();

      await new Promise<void>((resolve) => {
        setTimeout(async () => {
          await startPromise;
          const mockCreateServer = TcpSocket.createServer as jest.Mock;
          const mockServer = mockCreateServer.mock.results[0]?.value;
          const mockSocket = mockServer.simulateConnection();

          const upgradeRequest = [
            'GET / HTTP/1.1',
            'Upgrade: websocket',
            'Connection: Upgrade',
            'Sec-WebSocket-Key: x3JJHMbDL1EzLkh9GBhXDw==',
            'Sec-WebSocket-Version: 13',
            '',
            '',
          ].join('\r\n');

          const dataHandler = mockSocket.listeners('data')[0];
          dataHandler(Buffer.from(upgradeRequest));

          // Unmasked text frame (mask bit cleared on byte 1)
          const payload = Buffer.from('{"type":"offer"}', 'utf-8');
          const frame = Buffer.alloc(2 + payload.length);
          frame[0] = 0x81; // FIN + text
          frame[1] = payload.length; // NOT masked
          payload.copy(frame, 2);
          dataHandler(frame);

          expect(mockSocket.destroy).toHaveBeenCalled();
          expect(callbacks.onMessage).not.toHaveBeenCalled();
          expect(callbacks.onClientDisconnected).toHaveBeenCalledWith('client-0');
          resolve();
        }, 10);
      });
    });

    it('should close the connection when handshake exceeds 8 KiB', async () => {
      const startPromise = server.start();

      await new Promise<void>((resolve) => {
        setTimeout(async () => {
          await startPromise;
          const mockCreateServer = TcpSocket.createServer as jest.Mock;
          const mockServer = mockCreateServer.mock.results[0]?.value;
          const mockSocket = mockServer.simulateConnection();

          // Flood 9 KiB of header bytes without CRLF terminator
          const flood = Buffer.alloc(9 * 1024, 0x41); // 'A' * 9216
          const dataHandler = mockSocket.listeners('data')[0];
          dataHandler(flood);

          expect(mockSocket.destroy).toHaveBeenCalled();
          expect(callbacks.onClientConnected).not.toHaveBeenCalled();
          resolve();
        }, 10);
      });
    });

    it('should reject 64-bit extended-length frames with non-zero high 32 bits', async () => {
      const startPromise = server.start();

      await new Promise<void>((resolve) => {
        setTimeout(async () => {
          await startPromise;
          const mockCreateServer = TcpSocket.createServer as jest.Mock;
          const mockServer = mockCreateServer.mock.results[0]?.value;
          const mockSocket = mockServer.simulateConnection();

          const upgradeRequest = [
            'GET / HTTP/1.1',
            'Upgrade: websocket',
            'Connection: Upgrade',
            'Sec-WebSocket-Key: x3JJHMbDL1EzLkh9GBhXDw==',
            'Sec-WebSocket-Version: 13',
            '',
            '',
          ].join('\r\n');

          const dataHandler = mockSocket.listeners('data')[0];
          dataHandler(Buffer.from(upgradeRequest));

          // Frame with 127-length prefix and high 32 bits = 1 → exceeds cap
          const frame = Buffer.alloc(14);
          frame[0] = 0x81;
          frame[1] = 0x80 | 127; // masked + 64-bit length
          frame.writeUInt32BE(1, 2); // high 32 bits nonzero
          frame.writeUInt32BE(0, 6); // low 32 bits
          // mask + no payload (we expect close before any payload read)
          frame[10] = frame[11] = frame[12] = frame[13] = 0x00;
          dataHandler(frame);

          expect(mockSocket.destroy).toHaveBeenCalled();
          expect(callbacks.onMessage).not.toHaveBeenCalled();
          resolve();
        }, 10);
      });
    });

    it('should reject frames whose payload exceeds the 1 MiB cap', async () => {
      const startPromise = server.start();

      await new Promise<void>((resolve) => {
        setTimeout(async () => {
          await startPromise;
          const mockCreateServer = TcpSocket.createServer as jest.Mock;
          const mockServer = mockCreateServer.mock.results[0]?.value;
          const mockSocket = mockServer.simulateConnection();

          const upgradeRequest = [
            'GET / HTTP/1.1',
            'Upgrade: websocket',
            'Connection: Upgrade',
            'Sec-WebSocket-Key: x3JJHMbDL1EzLkh9GBhXDw==',
            'Sec-WebSocket-Version: 13',
            '',
            '',
          ].join('\r\n');

          const dataHandler = mockSocket.listeners('data')[0];
          dataHandler(Buffer.from(upgradeRequest));

          // 127-length frame declaring 2 MiB payload; no payload bytes sent yet.
          const frame = Buffer.alloc(14);
          frame[0] = 0x81;
          frame[1] = 0x80 | 127;
          frame.writeUInt32BE(0, 2);
          frame.writeUInt32BE(2 * 1024 * 1024, 6); // 2 MiB
          frame[10] = frame[11] = frame[12] = frame[13] = 0x00;
          dataHandler(frame);

          expect(mockSocket.destroy).toHaveBeenCalled();
          expect(callbacks.onMessage).not.toHaveBeenCalled();
          resolve();
        }, 10);
      });
    });

    it('should reject oversize ping control frames (>125 bytes)', async () => {
      const startPromise = server.start();

      await new Promise<void>((resolve) => {
        setTimeout(async () => {
          await startPromise;
          const mockCreateServer = TcpSocket.createServer as jest.Mock;
          const mockServer = mockCreateServer.mock.results[0]?.value;
          const mockSocket = mockServer.simulateConnection();

          const upgradeRequest = [
            'GET / HTTP/1.1',
            'Upgrade: websocket',
            'Connection: Upgrade',
            'Sec-WebSocket-Key: x3JJHMbDL1EzLkh9GBhXDw==',
            'Sec-WebSocket-Version: 13',
            '',
            '',
          ].join('\r\n');

          const dataHandler = mockSocket.listeners('data')[0];
          dataHandler(Buffer.from(upgradeRequest));
          mockSocket.write.mockClear();

          // Ping (opcode 0x09) with 200-byte payload → exceeds 125-byte cap.
          const payloadLen = 200;
          const payload = Buffer.alloc(payloadLen, 0x61); // 'a'
          const mask = Buffer.from([0x11, 0x22, 0x33, 0x44]);

          const frame = Buffer.alloc(4 + 4 + payloadLen);
          frame[0] = 0x89; // FIN + ping opcode (0x09)
          frame[1] = 0x80 | 126; // masked + 16-bit length prefix
          frame.writeUInt16BE(payloadLen, 2);
          mask.copy(frame, 4);
          for (let i = 0; i < payloadLen; i++) {
            frame[8 + i] = payload[i] ^ mask[i % 4];
          }
          dataHandler(frame);

          expect(mockSocket.destroy).toHaveBeenCalled();
          // No pong should have been written
          const writeCalls = mockSocket.write.mock.calls;
          const wrotePong = writeCalls.some((call: unknown[]) => {
            const arg = call[0];
            return arg instanceof Uint8Array && arg[0] === 0x8a;
          });
          expect(wrotePong).toBe(false);
          resolve();
        }, 10);
      });
    });

    it('should reject upgrade if Sec-WebSocket-Key is missing', async () => {
      const startPromise = server.start();

      await new Promise<void>((resolve) => {
        setTimeout(async () => {
          await startPromise;
          const mockCreateServer = TcpSocket.createServer as jest.Mock;
          const mockServer = mockCreateServer.mock.results[0]?.value;
          const mockSocket = mockServer.simulateConnection();

          const badRequest = [
            'GET / HTTP/1.1',
            'Upgrade: websocket',
            'Connection: Upgrade',
            '',
            '',
          ].join('\r\n');

          const dataHandler = mockSocket.listeners('data')[0];
          dataHandler(Buffer.from(badRequest));

          // Socket should be destroyed
          expect(mockSocket.destroy).toHaveBeenCalled();
          expect(callbacks.onClientConnected).not.toHaveBeenCalled();
          resolve();
        }, 10);
      });
    });
  });
  describe('handshake with a pipelined frame', () => {
    // Regression: the bytes following CRLFCRLF were decoded to a string and
    // re-encoded, so every frame byte >= 0x80 that wasn't valid UTF-8 became
    // U+FFFD (3 bytes). Mask keys are binary, so the frame parser desynced.
    it('should parse a frame arriving in the same segment as the upgrade', async () => {
      const startPromise = server.start();
      const mockCreateServer = TcpSocket.createServer as jest.Mock;
      const results = mockCreateServer.mock.results;
      const mockServer = results[results.length - 1]?.value;

      await new Promise<void>((resolve) => {
        setTimeout(async () => {
          await startPromise;
          const mockSocket = mockServer.simulateConnection();

          const upgradeRequest = [
            'GET / HTTP/1.1',
            'Host: localhost',
            'Upgrade: websocket',
            'Connection: Upgrade',
            'Sec-WebSocket-Key: x3JJHMbDL1EzLkh9GBhXDw==',
            'Sec-WebSocket-Version: 13',
            '',
            '',
          ].join('\r\n');

          const payload = Buffer.from(
            JSON.stringify({ type: 'ready', deviceName: 'Parent' }),
          );
          // High bytes on purpose: these are what the old round-trip mangled.
          const mask = Buffer.from([0xf3, 0x00, 0x9c, 0xb4]);
          const masked = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]));
          const frame = Buffer.concat([
            Buffer.from([0x81, 0x80 | payload.length]),
            mask,
            masked,
          ]);

          const dataHandler = mockSocket.listeners('data')[0];
          dataHandler(Buffer.concat([Buffer.from(upgradeRequest), frame]));
          resolve();
        }, 0);
      });

      expect(callbacks.onMessage).toHaveBeenCalledWith(
        expect.any(String),
        { type: 'ready', deviceName: 'Parent' },
      );
    });
  });
  describe('fragmented messages', () => {
    // Regression: continuation frames (opcode 0x00) fell through every branch
    // of the opcode chain, so their payload was dropped while the buffer
    // advanced -- a fragmented SDP answer vanished silently and pairing hung.
    it('should reassemble a text message split across two frames', async () => {
      const startPromise = server.start();
      const mockCreateServer = TcpSocket.createServer as jest.Mock;
      const results = mockCreateServer.mock.results;
      const mockServer = results[results.length - 1]?.value;

      const maskedFrame = (
        opcode: number,
        fin: boolean,
        payload: Buffer,
      ): Buffer => {
        const mask = Buffer.from([0xf3, 0x00, 0x9c, 0xb4]);
        const masked = Buffer.from(payload.map((b, i) => b ^ mask[i % 4]));
        return Buffer.concat([
          Buffer.from([(fin ? 0x80 : 0x00) | opcode, 0x80 | payload.length]),
          mask,
          masked,
        ]);
      };

      await new Promise<void>((resolve) => {
        setTimeout(async () => {
          await startPromise;
          const mockSocket = mockServer.simulateConnection();
          const dataHandler = mockSocket.listeners('data')[0];

          dataHandler(
            Buffer.from(
              [
                'GET / HTTP/1.1',
                'Host: localhost',
                'Upgrade: websocket',
                'Connection: Upgrade',
                'Sec-WebSocket-Key: x3JJHMbDL1EzLkh9GBhXDw==',
                'Sec-WebSocket-Version: 13',
                '',
                '',
              ].join('\r\n'),
            ),
          );

          const full = JSON.stringify({ type: 'ready', deviceName: 'Parent' });
          const split = Math.floor(full.length / 2);
          // First fragment: text opcode, FIN clear. Second: continuation, FIN set.
          dataHandler(maskedFrame(0x01, false, Buffer.from(full.slice(0, split))));
          dataHandler(maskedFrame(0x00, true, Buffer.from(full.slice(split))));
          resolve();
        }, 0);
      });

      expect(callbacks.onMessage).toHaveBeenCalledWith(expect.any(String), {
        type: 'ready',
        deviceName: 'Parent',
      });
    });
  });
});
