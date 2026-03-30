/**
 * All messages exchanged over the WebSocket signaling channel.
 * Both child and parent serialize/deserialize these as JSON strings.
 */

export interface OfferMessage {
  type: 'offer';
  sdp: string;
}

export interface AnswerMessage {
  type: 'answer';
  sdp: string;
}

export interface IceCandidateMessage {
  type: 'ice-candidate';
  candidate: {
    candidate: string;
    sdpMLineIndex: number | null;
    sdpMid: string | null;
  };
}

export interface ByeMessage {
  type: 'bye';
}

export interface ErrorMessage {
  type: 'error';
  code: SignalingErrorCode;
  message: string;
}

export interface ReadyMessage {
  type: 'ready';
  deviceName: string;
}

export type SignalingMessage =
  | OfferMessage
  | AnswerMessage
  | IceCandidateMessage
  | ByeMessage
  | ErrorMessage
  | ReadyMessage;

export type SignalingErrorCode =
  | 'INCOMPATIBLE_VERSION'
  | 'ALREADY_CONNECTED'
  | 'INTERNAL_ERROR';
