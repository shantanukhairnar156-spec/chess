export type Color = 'w' | 'b';
export type SideColor = Color;

export interface MoveRecord {
  san: string;
  from: string;
  to: string;
  color: Color;
  captured?: string | null;
}

export interface LastMove {
  from: string;
  to: string;
}

export interface GameResult {
  winner: Color | 'draw';
  reason: string;
}

export interface PlayerInfo {
  name: string;
  connected: boolean;
}

export type RoomStatus = 'waiting' | 'playing' | 'finished';

export interface ChatMessage {
  id: string;
  sender: string;
  color: Color;
  text: string;
  timestamp: number;
}

export interface RoomState {
  roomId: string;
  fen: string;
  turn: Color;
  status: RoomStatus;
  result: GameResult | null;
  yourColor: Color | null;
  players: { w: PlayerInfo | null; b: PlayerInfo | null };
  lastMove: LastMove | null;
  moves: MoveRecord[];
  clocks: { w: number; b: number };
  drawOffer: Color | null;
  rematchVotes: Color[];
  messages?: ChatMessage[];
}

export interface OnlineSession {
  roomId: string;
  token: string;
  name: string;
}

export type AckResponse =
  | { ok: true; roomId: string; token: string; name: string; state: RoomState }
  | { ok: false; error: string };

export type SimpleAck = { ok: true } | { ok: false; error: string };

export type SoundKind = 'select' | 'move' | 'capture' | 'check' | 'win' | 'lose' | 'draw' | 'notify' | 'invalid';

export type { ThemeId, WorldTheme } from './themes';
