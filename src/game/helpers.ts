import { Chess, type PieceSymbol } from 'chess.js';
import type { Color, GameResult, MoveRecord, PlayerInfo } from './types';

export const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
export const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
export const GLYPHS: Record<string, string> = {
  k: '\u265A',
  q: '\u265B',
  r: '\u265C',
  b: '\u265D',
  n: '\u265E',
  p: '\u265F',
};
export const PIECE_NAMES: Record<string, string> = {
  k: 'king',
  q: 'queen',
  r: 'rook',
  b: 'bishop',
  n: 'knight',
  p: 'pawn',
};

export function otherColor(color: Color): Color {
  return color === 'w' ? 'b' : 'w';
}

export function resultFromChess(game: Chess): GameResult {
  if (game.isCheckmate()) return { winner: otherColor(game.turn() as Color), reason: 'Checkmate' };
  if (game.isStalemate()) return { winner: 'draw', reason: 'Stalemate' };
  if (game.isThreefoldRepetition()) return { winner: 'draw', reason: 'Threefold repetition' };
  if (game.isInsufficientMaterial()) return { winner: 'draw', reason: 'Insufficient material' };
  if (game.isDraw()) return { winner: 'draw', reason: 'Draw' };
  return { winner: 'draw', reason: 'Draw' };
}

/** Returns the square of the king that is in check, or null. */
export function findCheckSquare(fen: string): string | null {
  const game = new Chess(fen);
  if (!game.isCheck()) return null;
  const turn = game.turn();
  for (const row of game.board()) {
    for (const piece of row) {
      if (piece && piece.type === 'k' && piece.color === turn) return piece.square;
    }
  }
  return null;
}

export function gameStatus(fen: string): GameResult | null {
  const game = new Chess(fen);
  if (game.isGameOver()) return resultFromChess(game);
  return null;
}

const MATERIAL_VALUE: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const START_COUNTS: Record<string, number> = { p: 8, n: 2, b: 2, r: 2, q: 1 };

export interface MaterialInfo {
  /** Positive when White is ahead, measured in pawns. */
  diff: number;
  /** Pieces captured by White (they are Black pieces). */
  capturedByWhite: PieceSymbol[];
  /** Pieces captured by Black (they are White pieces). */
  capturedByBlack: PieceSymbol[];
}

export function materialInfo(fen: string): MaterialInfo {
  const game = new Chess(fen);
  const counts: Record<Color, Record<string, number>> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
  };
  for (const row of game.board()) {
    for (const piece of row) {
      if (piece) counts[piece.color][piece.type] += 1;
    }
  }

  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];
  let whiteMaterial = 0;
  let blackMaterial = 0;

  for (const type of ['q', 'r', 'b', 'n', 'p'] as PieceSymbol[]) {
    const whiteMissing = Math.max(0, START_COUNTS[type] - counts.w[type]);
    const blackMissing = Math.max(0, START_COUNTS[type] - counts.b[type]);
    for (let i = 0; i < blackMissing; i += 1) capturedByWhite.push(type);
    for (let i = 0; i < whiteMissing; i += 1) capturedByBlack.push(type);
    whiteMaterial += counts.w[type] * MATERIAL_VALUE[type];
    blackMaterial += counts.b[type] * MATERIAL_VALUE[type];
  }

  return { diff: whiteMaterial - blackMaterial, capturedByWhite, capturedByBlack };
}

export interface MovePair {
  number: number;
  white?: MoveRecord;
  black?: MoveRecord;
}

export function pairMoves(moves: MoveRecord[]): MovePair[] {
  const pairs: MovePair[] = [];
  for (const move of moves) {
    if (move.color === 'w') {
      pairs.push({ number: pairs.length + 1, white: move });
    } else {
      const last = pairs[pairs.length - 1];
      if (last && !last.black) last.black = move;
      else pairs.push({ number: pairs.length + 1, black: move });
    }
  }
  return pairs;
}

export function playerLabel(players: { w: PlayerInfo | null; b: PlayerInfo | null }, color: Color): string {
  return players[color]?.name ?? (color === 'w' ? 'White' : 'Black');
}

export function formatClock(ms: number): string {
  const safe = Math.max(0, ms);
  const totalSeconds = Math.floor(safe / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function resultHeadline(result: GameResult, perspective: Color | null): { title: string; tone: 'win' | 'lose' | 'draw'; line: string } {
  if (result.winner === 'draw') {
    return { title: 'A fine balance', tone: 'draw', line: `Draw by ${result.reason.toLowerCase()}.` };
  }
  if (!perspective) {
    const side = result.winner === 'w' ? 'White' : 'Black';
    return { title: `${side} wins`, tone: 'win', line: `Victory by ${result.reason.toLowerCase()}.` };
  }
  if (result.winner === perspective) {
    const lines: Record<string, string> = {
      Checkmate: 'The king has nowhere left to go.',
      Timeout: 'The clock ran out on the other side.',
      Resignation: 'Your opponent tipped their king.',
      'Opponent left': 'Your opponent left the table.',
    };
    return { title: 'Victory', tone: 'win', line: lines[result.reason] ?? `You win by ${result.reason.toLowerCase()}.` };
  }
  const lines: Record<string, string> = {
    Checkmate: 'The king has nowhere left to go.',
    Timeout: 'Your flag fell. The next one is yours.',
    Resignation: 'You tipped your king. A graceful exit.',
    'Opponent left': 'You left the table.',
  };
  return { title: 'Defeat', tone: 'lose', line: lines[result.reason] ?? `Your opponent wins by ${result.reason.toLowerCase()}.` };
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
