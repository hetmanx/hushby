/**
 * Manages a single RTCPeerConnection instance.
 * Handles offer/answer creation, ICE candidate exchange, and track management.
 *
 * The child is the offerer (captures media, creates offer).
 * The parent is the answerer (receives offer, creates answer).
 *
 * No STUN/TURN server needed -- LAN-only operation.
 */
import {
  RTCPeerConnection,
  RTCSessionDescription,
  RTCIceCandidate,
  MediaStream,
} from 'react-native-webrtc';

import type {
  RTCIceConnectionState,
  RTCPeerConnectionState,
} from '../types/connection';

export interface WebRTCServiceConfig {
  onRemoteStream: (stream: MediaStream) => void;
  onConnectionStateChange: (state: RTCPeerConnectionState) => void;
  onIceConnectionStateChange: (state: RTCIceConnectionState) => void;
  onIceCandidate: (candidate: RTCIceCandidateInit) => void;
  onError: (error: Error) => void;
}

interface RTCIceCandidateInit {
  candidate: string;
  sdpMLineIndex: number | null;
  sdpMid: string | null;
}

const RTC_CONFIG = {
  iceServers: [] as Array<{ urls: string[] }>,
  iceCandidatePoolSize: 0,
};

export class WebRTCService {
  private pc: RTCPeerConnection | null = null;
  private config: WebRTCServiceConfig;
  private pendingCandidates: RTCIceCandidateInit[] = [];

  constructor(config: WebRTCServiceConfig) {
    this.config = config;
  }

  /** Initialize peer connection (no STUN/TURN -- LAN only) */
  initialize(): void {
    this.close();
    this.pendingCandidates = [];

    this.pc = new RTCPeerConnection(RTC_CONFIG);

    const pc = this.pc as any;

    pc.onicecandidate = (event: { candidate: RTCIceCandidateInit | null }) => {
      if (event.candidate) {
        this.config.onIceCandidate({
          candidate: event.candidate.candidate,
          sdpMLineIndex: event.candidate.sdpMLineIndex,
          sdpMid: event.candidate.sdpMid,
        });
      }
    };

    pc.onconnectionstatechange = () => {
      if (this.pc) {
        this.config.onConnectionStateChange(
          (this.pc as any).connectionState as RTCPeerConnectionState,
        );
      }
    };

    pc.oniceconnectionstatechange = () => {
      if (this.pc) {
        this.config.onIceConnectionStateChange(
          this.pc.iceConnectionState as RTCIceConnectionState,
        );
      }
    };

    pc.ontrack = (event: { streams: MediaStream[] }) => {
      if (event.streams && event.streams.length > 0) {
        this.config.onRemoteStream(event.streams[0]);
      }
    };
  }

  /** Add local media tracks to the peer connection */
  addStream(stream: MediaStream): void {
    if (!this.pc) {
      this.config.onError(new Error('PeerConnection not initialized'));
      return;
    }
    stream.getTracks().forEach((track) => {
      this.pc!.addTrack(track, stream);
    });
  }

  /** Create SDP offer (child calls this after parent connects) */
  async createOffer(): Promise<{ type: string; sdp: string }> {
    if (!this.pc) {
      throw new Error('PeerConnection not initialized');
    }
    const offer = await this.pc.createOffer({
      offerToReceiveAudio: false,
      offerToReceiveVideo: false,
    });
    await this.pc.setLocalDescription(offer);
    return { type: 'offer', sdp: (offer as { sdp: string }).sdp };
  }

  /** Create SDP answer (parent calls this after receiving offer) */
  async createAnswer(offerSdp: string): Promise<{ type: string; sdp: string }> {
    if (!this.pc) {
      throw new Error('PeerConnection not initialized');
    }
    const offer = new RTCSessionDescription({ type: 'offer', sdp: offerSdp });
    await this.pc.setRemoteDescription(offer);
    await this.flushPendingCandidates();

    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    return { type: 'answer', sdp: (answer as { sdp: string }).sdp };
  }

  /** Apply remote SDP answer (child calls this) */
  async setRemoteAnswer(answerSdp: string): Promise<void> {
    if (!this.pc) {
      throw new Error('PeerConnection not initialized');
    }
    const answer = new RTCSessionDescription({ type: 'answer', sdp: answerSdp });
    await this.pc.setRemoteDescription(answer);
    await this.flushPendingCandidates();
  }

  /** Add remote ICE candidate, buffering if remote description not yet set */
  async addIceCandidate(candidate: RTCIceCandidateInit): Promise<void> {
    if (!this.pc) return;

    if (this.pc.remoteDescription) {
      await this.pc.addIceCandidate(
        new RTCIceCandidate({
          candidate: candidate.candidate,
          sdpMLineIndex: candidate.sdpMLineIndex ?? undefined,
          sdpMid: candidate.sdpMid ?? undefined,
        }),
      );
    } else {
      this.pendingCandidates.push(candidate);
    }
  }

  /** Get current connection state */
  getConnectionState(): RTCPeerConnectionState | null {
    return (this.pc?.connectionState as RTCPeerConnectionState) ?? null;
  }

  /** Tear down peer connection and release resources */
  close(): void {
    if (this.pc) {
      this.pc.close();
      this.pc = null;
    }
    this.pendingCandidates = [];
  }

  private async flushPendingCandidates(): Promise<void> {
    if (!this.pc) return;
    for (const candidate of this.pendingCandidates) {
      try {
        await this.pc.addIceCandidate(
          new RTCIceCandidate({
            candidate: candidate.candidate,
            sdpMLineIndex: candidate.sdpMLineIndex ?? undefined,
            sdpMid: candidate.sdpMid ?? undefined,
          }),
        );
      } catch {
        // Ignore candidates that fail to add after remote description is set
      }
    }
    this.pendingCandidates = [];
  }
}
