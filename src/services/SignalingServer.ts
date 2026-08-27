/**
 * WebSocket signaling server that runs on the child device.
 *
 * Uses react-native-tcp-socket to create a TCP server, then performs
 * a simplified WebSocket handshake (HTTP upgrade) and message framing
 * per RFC 6455 (text frames only, no extensions).
 *
 * This allows the parent device to connect as a standard WebSocket client.
 *
 * NOTE: Uses Uint8Array instead of Node.js Buffer for React Native compatibility.
 */
import TcpSocket from 'react-native-tcp-socket';
import sha1 from 'js-sha1';
import type { SignalingMessage } from '../types/signaling';
import { childLogger as log } from '../utils/logger';

const TAG = 'SignalingServer';
const WS_MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

// Defensive caps against a misbehaving/malicious LAN peer.
const MAX_HANDSHAKE_BYTES = 8 * 1024; // 8 KiB
const MAX_FRAME_PAYLOAD_BYTES = 1 * 1024 * 1024; // 1 MiB
const MAX_CONTROL_FRAME_PAYLOAD = 125; // per RFC 6455 §5.5

// --- Uint8Array helpers (replacing Node.js Buffer methods) ---

function readUint16BE(arr: Uint8Array, offset: number): number {
  return (arr[offset] << 8) | arr[offset + 1];
}

function readUint32BE(arr: Uint8Array, offset: number): number {
  return (
    ((arr[offset] << 24) |
      (arr[offset + 1] << 16) |
      (arr[offset + 2] << 8) |
      arr[offset + 3]) >>>
    0
  );
}

function writeUint16BE(
  arr: Uint8Array,
  value: number,
  offset: number,
): void {
  arr[offset] = (value >> 8) & 0xff;
  arr[offset + 1] = value & 0xff;
}

function writeUint32BE(
  arr: Uint8Array,
  value: number,
  offset: number,
): void {
  arr[offset] = (value >> 24) & 0xff;
  arr[offset + 1] = (value >> 16) & 0xff;
  arr[offset + 2] = (value >> 8) & 0xff;
  arr[offset + 3] = value & 0xff;
}

function concatBytes(a: Uint8Array, b: Uint8Array): Uint8Array {
  const result = new Uint8Array(a.length + b.length);
  result.set(a);
  result.set(b, a.length);
  return result;
}

function toUint8Array(data: unknown): Uint8Array {
  if (data instanceof Uint8Array) return data;
  if (typeof data === 'string') return new TextEncoder().encode(data);
  // ArrayBuffer, Buffer-like, or array of bytes
  if (data && typeof (data as any).buffer !== 'undefined') {
    return new Uint8Array((data as any).buffer, (data as any).byteOffset, (data as any).byteLength);
  }
  return new Uint8Array(0);
}

// --- End helpers ---

export interface SignalingServerCallbacks {
  onClientConnected: (clientId: string) => void;
  onClientDisconnected: (clientId: string) => void;
  onMessage: (clientId: string, message: SignalingMessage) => void;
  onError: (error: Error) => void;
  onReady: (port: number) => void;
}

interface ClientState {
  socket: any;
  upgraded: boolean;
  buffer: Uint8Array;
  /** Opcode of an in-progress fragmented message, or null when idle. */
  fragmentOpcode: number | null;
  /** Payload accumulated so far for that fragmented message. */
  fragments: Uint8Array;
  /**
   * Handshake bytes, kept raw. Decoding them to a string would destroy any
   * WebSocket frame the client pipelined after the request: frame headers and
   * mask keys are binary, so bytes >= 0x80 that aren't valid UTF-8 become
   * U+FFFD and re-encode to three bytes, desynchronising the frame parser.
   */
  handshake: Uint8Array;
}

/** Index of the CRLFCRLF header terminator, or -1. */
function indexOfHeaderEnd(buf: Uint8Array): number {
  for (let i = 0; i + 3 < buf.length; i++) {
    if (buf[i] === 13 && buf[i + 1] === 10 && buf[i + 2] === 13 && buf[i + 3] === 10) {
      return i;
    }
  }
  return -1;
}

/**
 * Minimal WebSocket server built on TCP sockets.
 * Handles text frames, including fragmented messages. No extensions.
 * Sufficient for JSON signaling messages.
 */
export class SignalingServer {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private server: any = null;
  private clients = new Map<string, ClientState>();
  private callbacks: SignalingServerCallbacks;
  private assignedPort = 0;
  private nextClientId = 0;

  constructor(callbacks: SignalingServerCallbacks) {
    this.callbacks = callbacks;
  }

  /** Start the TCP/WS server on a dynamic port. Returns the assigned port. */
  start(): Promise<number> {
    return new Promise((resolve, reject) => {
      try {
        this.server = TcpSocket.createServer((socket) => {
          this.handleNewConnection(socket);
        });

        this.server.on('error', (err: Error) => {
          log.error(TAG, 'Server error', err);
          this.callbacks.onError(err);
          reject(err);
        });

        // Bind to port 0 for OS-assigned dynamic port
        this.server.listen({ port: 0, host: '0.0.0.0' }, () => {
          const address = this.server?.address();
          if (address && typeof address === 'object') {
            this.assignedPort = address.port;
            log.info(TAG, `Listening on port ${this.assignedPort}`);
            this.callbacks.onReady(this.assignedPort);
            resolve(this.assignedPort);
          } else {
            reject(new Error('Failed to get server address'));
          }
        });
      } catch (err) {
        reject(err);
      }
    });
  }

  /** Send a signaling message to a specific client */
  send(clientId: string, message: SignalingMessage): void {
    const client = this.clients.get(clientId);
    if (!client?.upgraded) {
      log.warn(TAG, `Cannot send to ${clientId}: not upgraded`);
      return;
    }
    const data = JSON.stringify(message);
    const frame = this.encodeFrame(data);
    try {
      client.socket.write(frame);
    } catch (err) {
      log.error(TAG, `Failed to send to ${clientId}`, err);
    }
  }

  /** Broadcast a signaling message to all connected clients */
  broadcast(message: SignalingMessage): void {
    for (const [clientId] of this.clients) {
      this.send(clientId, message);
    }
  }

  /** Get the port the server is listening on */
  /**
   * Close one client's socket. Used to reject a second parent rather than
   * letting it silently displace the one already streaming.
   */
  disconnectClient(clientId: string): void {
    const client = this.clients.get(clientId);
    if (!client) return;
    log.info(TAG, `Disconnecting ${clientId}`);
    try {
      client.socket.destroy();
    } catch (err) {
      log.warn(TAG, `Failed to destroy socket for ${clientId}`, err);
    }
    this.removeClient(clientId);
  }

  getPort(): number {
    return this.assignedPort;
  }

  /** Stop the server and disconnect all clients */
  stop(): void {
    for (const [, client] of this.clients) {
      try {
        client.socket.destroy();
      } catch {
        // Best effort
      }
    }
    this.clients.clear();

    if (this.server) {
      try {
        this.server.close();
      } catch {
        // Best effort
      }
      this.server = null;
    }
    this.assignedPort = 0;
    log.info(TAG, 'Server stopped');
  }

  private handleNewConnection(socket: any): void {
    const clientId = `client-${this.nextClientId++}`;
    const client: ClientState = {
      socket,
      upgraded: false,
      buffer: new Uint8Array(0),
      handshake: new Uint8Array(0),
      fragmentOpcode: null,
      fragments: new Uint8Array(0),
    };
    this.clients.set(clientId, client);
    log.info(TAG, `New TCP connection: ${clientId}`);

    socket.on('data', (data: any) => {
      if (!client.upgraded) {
        // During handshake, accumulate raw bytes -- see ClientState.handshake.
        const incoming =
          typeof data === 'string'
            ? new TextEncoder().encode(data)
            : toUint8Array(data);
        client.handshake = concatBytes(client.handshake, incoming);
        if (client.handshake.length > MAX_HANDSHAKE_BYTES) {
          log.warn(TAG, `Handshake from ${clientId} exceeded ${MAX_HANDSHAKE_BYTES} bytes`);
          client.socket.destroy();
          this.removeClient(clientId);
          return;
        }
        this.tryWebSocketUpgrade(clientId, client);
      } else {
        // After upgrade, accumulate as Uint8Array for frame parsing
        const buf = toUint8Array(data);
        client.buffer = concatBytes(client.buffer, buf);
        if (client.buffer.length > MAX_FRAME_PAYLOAD_BYTES + 14) {
          log.warn(TAG, `Frame buffer from ${clientId} exceeded ${MAX_FRAME_PAYLOAD_BYTES} bytes`);
          client.socket.destroy();
          this.removeClient(clientId);
          return;
        }
        this.processWebSocketFrames(clientId, client);
      }
    });

    socket.on('error', (err: Error) => {
      log.error(TAG, `Client ${clientId} error`, err);
      this.removeClient(clientId);
    });

    socket.on('close', () => {
      log.info(TAG, `Client ${clientId} disconnected`);
      this.removeClient(clientId);
    });
  }

  private tryWebSocketUpgrade(clientId: string, client: ClientState): void {
    const headerEnd = indexOfHeaderEnd(client.handshake);
    if (headerEnd === -1) return; // Wait for complete headers

    const headerStr = new TextDecoder().decode(
      client.handshake.subarray(0, headerEnd),
    );
    // Anything after the terminator is already WebSocket frame data. Slice it
    // as bytes -- never round-trip it through a string.
    const remaining = client.handshake.slice(headerEnd + 4);
    client.handshake = new Uint8Array(0);

    if (remaining.length > 0) {
      client.buffer = concatBytes(client.buffer, remaining);
    }

    log.info(
      TAG,
      `WS handshake headers from ${clientId}: ${headerStr.substring(0, 100)}...`,
    );

    const keyMatch = headerStr.match(/Sec-WebSocket-Key:\s*(.+)/i);
    if (!keyMatch) {
      log.warn(TAG, `Invalid WS handshake from ${clientId} - no key found`);
      client.socket.destroy();
      this.removeClient(clientId);
      return;
    }

    const acceptKey = this.computeAcceptKey(keyMatch[1].trim());
    const response = [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${acceptKey}`,
      '',
      '',
    ].join('\r\n');

    client.socket.write(response);
    client.upgraded = true;
    log.info(TAG, `Client ${clientId} upgraded to WebSocket`);
    this.callbacks.onClientConnected(clientId);

    // Process any remaining data as WebSocket frames
    if (client.buffer.length > 0) {
      this.processWebSocketFrames(clientId, client);
    }
  }

  private processWebSocketFrames(clientId: string, client: ClientState): void {
    while (client.buffer.length >= 2) {
      const firstByte = client.buffer[0];
      const secondByte = client.buffer[1];
      const fin = (firstByte & 0x80) !== 0;
      const opcode = firstByte & 0x0f;
      const masked = (secondByte & 0x80) !== 0;
      let payloadLength = secondByte & 0x7f;
      let offset = 2;

      // RFC 6455 §5.1: server MUST close if client frame is not masked.
      if (!masked) {
        log.warn(TAG, `Unmasked frame from ${clientId} — closing connection`);
        client.socket.destroy();
        this.removeClient(clientId);
        return;
      }

      if (payloadLength === 126) {
        if (client.buffer.length < 4) return;
        payloadLength = readUint16BE(client.buffer, 2);
        offset = 4;
      } else if (payloadLength === 127) {
        if (client.buffer.length < 10) return;
        // 64-bit length: require high 32 bits to be zero (our cap is 1 MiB).
        const highBits = readUint32BE(client.buffer, 2);
        payloadLength = readUint32BE(client.buffer, 6);
        if (highBits !== 0 || payloadLength > MAX_FRAME_PAYLOAD_BYTES) {
          log.warn(TAG, `Oversize frame from ${clientId} — closing connection`);
          client.socket.destroy();
          this.removeClient(clientId);
          return;
        }
        offset = 10;
      }

      if (payloadLength > MAX_FRAME_PAYLOAD_BYTES) {
        log.warn(TAG, `Frame payload ${payloadLength} exceeds cap — closing`);
        client.socket.destroy();
        this.removeClient(clientId);
        return;
      }

      const totalLength = offset + 4 + payloadLength;
      if (client.buffer.length < totalLength) return;

      const mask = client.buffer.slice(offset, offset + 4);
      const payload = new Uint8Array(
        client.buffer.slice(offset + 4, offset + 4 + payloadLength),
      );
      for (let i = 0; i < payload.length; i++) {
        payload[i] ^= mask[i % 4];
      }

      client.buffer = client.buffer.slice(totalLength);

      // Control frames (close/ping/pong) may be interleaved between the
      // fragments of a data message and are never themselves fragmented.
      if (opcode === 0x08) {
        log.info(TAG, `Client ${clientId} sent close frame`);
        client.socket.destroy();
        this.removeClient(clientId);
        return;
      }
      if (opcode === 0x09) {
        // Ping -- respond with pong. Control frames MUST have ≤125 byte payload.
        if (payloadLength > MAX_CONTROL_FRAME_PAYLOAD) {
          log.warn(TAG, `Oversize ping from ${clientId} — closing connection`);
          client.socket.destroy();
          this.removeClient(clientId);
          return;
        }
        const pong = new Uint8Array(2 + payloadLength);
        pong[0] = 0x8a; // FIN + pong
        pong[1] = payloadLength;
        pong.set(payload, 2);
        client.socket.write(pong);
        continue;
      }
      if (opcode === 0x0a) {
        continue; // pong -- nothing to do
      }

      // Data frames. Continuation frames (0x00) used to fall through every
      // branch here: their payload was discarded while the buffer advanced,
      // so any fragmented message -- a large SDP answer, or any client with a
      // small frame size -- vanished with no error on either side and the
      // pairing hung.
      if (opcode === 0x00) {
        if (client.fragmentOpcode === null) {
          log.warn(TAG, `Continuation from ${clientId} with nothing to continue — closing`);
          client.socket.destroy();
          this.removeClient(clientId);
          return;
        }
        client.fragments = concatBytes(client.fragments, payload);
      } else if (opcode === 0x01 || opcode === 0x02) {
        if (client.fragmentOpcode !== null) {
          log.warn(TAG, `Interleaved data frame from ${clientId} — closing`);
          client.socket.destroy();
          this.removeClient(clientId);
          return;
        }
        client.fragmentOpcode = opcode;
        client.fragments = payload;
      } else {
        log.warn(TAG, `Unsupported opcode 0x${opcode.toString(16)} from ${clientId}`);
        continue;
      }

      if (client.fragments.length > MAX_FRAME_PAYLOAD_BYTES) {
        log.warn(TAG, `Fragmented message from ${clientId} exceeds cap — closing`);
        client.socket.destroy();
        this.removeClient(clientId);
        return;
      }

      if (fin) {
        const assembledOpcode = client.fragmentOpcode;
        const assembled = client.fragments;
        client.fragmentOpcode = null;
        client.fragments = new Uint8Array(0);
        if (assembledOpcode === 0x01) {
          this.handleTextMessage(clientId, new TextDecoder().decode(assembled));
        } else {
          log.warn(TAG, `Ignoring binary message from ${clientId}`);
        }
      }
    }
  }

  private handleTextMessage(clientId: string, text: string): void {
    try {
      const message = JSON.parse(text) as SignalingMessage;
      if (!message.type) {
        log.warn(TAG, `Message from ${clientId} missing type field`);
        return;
      }
      this.callbacks.onMessage(clientId, message);
    } catch {
      log.warn(TAG, `Invalid JSON from ${clientId}`);
    }
  }

  private removeClient(clientId: string): void {
    const had = this.clients.delete(clientId);
    if (had) {
      this.callbacks.onClientDisconnected(clientId);
    }
  }

  /** Encode a text message as a WebSocket frame (unmasked, server->client) */
  private encodeFrame(text: string): Uint8Array {
    const payload = new TextEncoder().encode(text);
    const len = payload.length;
    let header: Uint8Array;

    if (len < 126) {
      header = new Uint8Array(2);
      header[0] = 0x81; // FIN + text opcode
      header[1] = len;
    } else if (len < 65536) {
      header = new Uint8Array(4);
      header[0] = 0x81;
      header[1] = 126;
      writeUint16BE(header, len, 2);
    } else {
      header = new Uint8Array(10);
      header[0] = 0x81;
      header[1] = 127;
      writeUint32BE(header, 0, 2);
      writeUint32BE(header, len, 6);
    }

    return concatBytes(header, payload);
  }

  /**
   * Compute the Sec-WebSocket-Accept header value.
   * SHA-1 hash of key + magic GUID, base64 encoded.
   */
  private computeAcceptKey(key: string): string {
    const hash = sha1(key + WS_MAGIC);
    // Convert hex string to base64
    const bytes = new Uint8Array(
      hash.match(/.{2}/g)!.map((b) => parseInt(b, 16)),
    );
    return btoa(String.fromCharCode(...bytes));
  }
}
