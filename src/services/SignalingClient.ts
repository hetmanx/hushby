/**
 * WebSocket signaling client that runs on the parent device.
 * Connects to the child's SignalingServer to exchange SDP/ICE messages.
 *
 * Uses React Native's built-in WebSocket client -- no extra dependency needed.
 */
import type { SignalingMessage } from '../types/signaling';
import { parentLogger as log } from '../utils/logger';

const TAG = 'SignalingClient';

export interface SignalingClientCallbacks {
  onConnected: () => void;
  onDisconnected: (reason: string) => void;
  onMessage: (message: SignalingMessage) => void;
  onError: (error: Error) => void;
}

export class SignalingClient {
  private ws: WebSocket | null = null;
  private callbacks: SignalingClientCallbacks;
  private url = '';
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private intentionallyClosed = false;

  constructor(callbacks: SignalingClientCallbacks) {
    this.callbacks = callbacks;
  }

  /** Connect to child's signaling server */
  connect(host: string, port: number): void {
    this.intentionallyClosed = false;
    this.url = `ws://${host}:${port}`;
    log.info(TAG, `Connecting to ${this.url}`);

    try {
      this.ws = new WebSocket(this.url);

      this.ws.onopen = () => {
        log.info(TAG, 'Connected');
        this.callbacks.onConnected();
      };

      this.ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data as string) as SignalingMessage;
          if (!message.type) {
            log.warn(TAG, 'Received message without type field');
            return;
          }
          this.callbacks.onMessage(message);
        } catch {
          log.warn(TAG, 'Invalid JSON received');
        }
      };

      this.ws.onerror = (event) => {
        log.error(TAG, 'WebSocket error', event);
        this.callbacks.onError(new Error('WebSocket connection error'));
      };

      this.ws.onclose = (event) => {
        const reason = event.reason || 'Connection closed';
        log.info(TAG, `Disconnected: ${reason} (code: ${event.code})`);
        this.ws = null;
        if (!this.intentionallyClosed) {
          this.callbacks.onDisconnected(reason);
        }
      };
    } catch (err) {
      log.error(TAG, 'Failed to create WebSocket', err);
      this.callbacks.onError(
        err instanceof Error ? err : new Error('Failed to connect'),
      );
    }
  }

  /** Send a signaling message */
  send(message: SignalingMessage): void {
    if (!this.ws || this.ws.readyState !== 1 /* WebSocket.OPEN */) {
      log.warn(TAG, 'Cannot send: WebSocket not open');
      return;
    }
    try {
      this.ws.send(JSON.stringify(message));
    } catch (err) {
      log.error(TAG, 'Failed to send message', err);
    }
  }

  /** Check if WebSocket is connected */
  isConnected(): boolean {
    return this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  /** Disconnect and clean up */
  disconnect(): void {
    this.intentionallyClosed = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Best effort
      }
      this.ws = null;
    }
    log.info(TAG, 'Disconnected intentionally');
  }
}
