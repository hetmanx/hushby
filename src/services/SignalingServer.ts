/**
 * WebSocket signaling server that runs on the child device.
 *
 * Uses react-native-tcp-socket to create a TCP server, then performs
 * a simplified WebSocket handshake (HTTP upgrade) and message framing
 * per RFC 6455 (text frames only, no extensions).
 *
 * This allows the parent device to connect as a standard WebSocket client.
 */
import TcpSocket from 'react-native-tcp-socket';
import sha1 from 'js-sha1';
import type { SignalingMessage } from '../types/signaling';
import { childLogger as log } from '../utils/logger';

const TAG = 'SignalingServer';
const WS_MAGIC = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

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
  buffer: Buffer;
}

/**
 * Minimal WebSocket server built on TCP sockets.
 * Supports text frames only (no binary, no fragmentation, no extensions).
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
      buffer: Buffer.alloc(0),
    };
    this.clients.set(clientId, client);
    log.info(TAG, `New TCP connection: ${clientId}`);

    socket.on('data', (data: Buffer | string) => {
      const buf = typeof data === 'string' ? Buffer.from(data) : data;
      client.buffer = Buffer.concat([client.buffer, buf]);

      if (!client.upgraded) {
        this.tryWebSocketUpgrade(clientId, client);
      } else {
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
    const headerEnd = client.buffer.indexOf('\r\n\r\n');
    if (headerEnd === -1) return; // Wait for complete headers

    const headerStr = client.buffer.subarray(0, headerEnd).toString('utf-8');
    client.buffer = client.buffer.subarray(headerEnd + 4);

    const keyMatch = headerStr.match(/Sec-WebSocket-Key:\s*(.+)/i);
    if (!keyMatch) {
      log.warn(TAG, `Invalid WS handshake from ${clientId}`);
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
      const opcode = firstByte & 0x0f;
      const masked = (secondByte & 0x80) !== 0;
      let payloadLength = secondByte & 0x7f;
      let offset = 2;

      if (payloadLength === 126) {
        if (client.buffer.length < 4) return;
        payloadLength = client.buffer.readUInt16BE(2);
        offset = 4;
      } else if (payloadLength === 127) {
        if (client.buffer.length < 10) return;
        // For simplicity, read only lower 32 bits (messages won't exceed 4GB)
        payloadLength = client.buffer.readUInt32BE(6);
        offset = 10;
      }

      const maskLength = masked ? 4 : 0;
      const totalLength = offset + maskLength + payloadLength;

      if (client.buffer.length < totalLength) return;

      let payload: Buffer;
      if (masked) {
        const mask = client.buffer.subarray(offset, offset + 4);
        payload = client.buffer.subarray(offset + 4, offset + 4 + payloadLength);
        for (let i = 0; i < payload.length; i++) {
          payload[i] ^= mask[i % 4];
        }
      } else {
        payload = client.buffer.subarray(offset, offset + payloadLength);
      }

      client.buffer = client.buffer.subarray(totalLength);

      // Handle frame by opcode
      if (opcode === 0x01) {
        // Text frame
        this.handleTextMessage(clientId, payload.toString('utf-8'));
      } else if (opcode === 0x08) {
        // Close frame
        log.info(TAG, `Client ${clientId} sent close frame`);
        client.socket.destroy();
        this.removeClient(clientId);
        return;
      } else if (opcode === 0x09) {
        // Ping -- respond with pong
        const pong = Buffer.alloc(2 + payloadLength);
        pong[0] = 0x8a; // FIN + pong
        pong[1] = payloadLength;
        payload.copy(pong, 2);
        client.socket.write(pong);
      }
      // Ignore pong (0x0A) and other frames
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
  private encodeFrame(text: string): Buffer {
    const payload = Buffer.from(text, 'utf-8');
    const len = payload.length;
    let header: Buffer;

    if (len < 126) {
      header = Buffer.alloc(2);
      header[0] = 0x81; // FIN + text opcode
      header[1] = len;
    } else if (len < 65536) {
      header = Buffer.alloc(4);
      header[0] = 0x81;
      header[1] = 126;
      header.writeUInt16BE(len, 2);
    } else {
      header = Buffer.alloc(10);
      header[0] = 0x81;
      header[1] = 127;
      header.writeUInt32BE(0, 2);
      header.writeUInt32BE(len, 6);
    }

    return Buffer.concat([header, payload]);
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
