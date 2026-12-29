import type { Chess } from 'chess.js';

export const MATE_SCORE = 100_000;
export const PIECE_VALUE: Record<string, number> = { p: 100, n: 320, b: 335, r: 500, q: 900, k: 0 };

// Position tables are written from White's view, with row 0 = rank 8.
const PAWN_TABLE = [
  0, 0, 0, 0, 0, 0, 0, 0,
  50, 50, 50, 50, 50, 50, 50, 50,
  12, 14, 24, 34, 34, 24, 14, 12,
  6, 8, 16, 28, 28, 16, 8, 6,
  0, 2, 10, 24, 24, 10, 2, 0,
  5, -5, -10, 2, 2, -10, -5, 5,
  5, 10, 10, -22, -22, 10, 10, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT_TABLE = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 0, 0, 0, -20, -40,
  -30, 0, 12, 18, 18, 12, 0, -30,
  -30, 6, 18, 24, 24, 18, 6, -30,
  -30, 4, 18, 24, 24, 18, 4, -30,
  -30, 6, 14, 18, 18, 14, 6, -30,
  -40, -20, 0, 6, 6, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const BISHOP_TABLE = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 4, 0, 0, 0, 0, 4, -10,
  -10, 0, 8, 12, 12, 8, 0, -10,
  -10, 6, 8, 14, 14, 8, 6, -10,
  -10, 4, 12, 14, 14, 12, 4, -10,
  -10, 12, 12, 12, 12, 12, 12, -10,
  -10, 8, 0, 0, 0, 0, 8, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const ROOK_TABLE = [
  0, 0, 0, 0, 0, 0, 0, 0,
  8, 14, 14, 14, 14, 14, 14, 8,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  0, 0, 4, 8, 8, 4, 0, 0,
];

const QUEEN_TABLE = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -5, 0, 5, 6, 6, 5, 0, -5,
  0, 0, 5, 6, 6, 5, 0, -5,
  -10, 5, 5, 5, 5, 5, 0, -10,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const KING_MIDDLE_TABLE = [
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  20, 20, 0, 0, 0, 0, 20, 20,
  20, 32, 12, 0, 0, 12, 32, 20,
];

const KING_END_TABLE = [
  -50, -40, -30, -20, -20, -30, -40, -50,
  -30, -20, -10, 0, 0, -10, -20, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 30, 40, 40, 30, -10, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -30, 0, 0, 0, 0, -30, -30,
  -50, -30, -30, -30, -30, -30, -30, -50,
];

const TABLES: Record<string, number[]> = {
  p: PAWN_TABLE,
  n: KNIGHT_TABLE,
  b: BISHOP_TABLE,
  r: ROOK_TABLE,
  q: QUEEN_TABLE,
};

/** Static evaluation in centipawns. Positive is good for White. */
export function evaluate(chess: Chess): number {
  const board = chess.board();
  let score = 0;
  let whiteBishops = 0;
  let blackBishops = 0;
  let nonPawnMaterial = 0;
  const whitePawnsByCol = [0, 0, 0, 0, 0, 0, 0, 0];
  const blackPawnsByCol = [0, 0, 0, 0, 0, 0, 0, 0];
  let wKingIdx = 60;
  let bKingIdx = 4;

  for (let row = 0; row < 8; row += 1) {
    for (let col = 0; col < 8; col += 1) {
      const piece = board[row][col];
      if (!piece) continue;
      const index = piece.color === 'w' ? row * 8 + col : (7 - row) * 8 + col;
      if (piece.type === 'k') {
        if (piece.color === 'w') wKingIdx = index;
        else bKingIdx = index;
        continue;
      }
      if (piece.type !== 'p') nonPawnMaterial += PIECE_VALUE[piece.type];
      const table = TABLES[piece.type];
      const value = PIECE_VALUE[piece.type] + table[index];
      if (piece.color === 'w') {
        score += value;
        if (piece.type === 'b') whiteBishops += 1;
        if (piece.type === 'p') whitePawnsByCol[col] += 1;
      } else {
        score -= value;
        if (piece.type === 'b') blackBishops += 1;
        if (piece.type === 'p') blackPawnsByCol[col] += 1;
      }
    }
  }

  // Smooth endgame interpolation for King activity
  const endgameWeight = Math.max(0, Math.min(1, 1 - nonPawnMaterial / 4800));
  const wKingScore = KING_MIDDLE_TABLE[wKingIdx] * (1 - endgameWeight) + KING_END_TABLE[wKingIdx] * endgameWeight;
  const bKingScore = KING_MIDDLE_TABLE[bKingIdx] * (1 - endgameWeight) + KING_END_TABLE[bKingIdx] * endgameWeight;
  score += wKingScore - bKingScore;

  // Bishop pair
  if (whiteBishops >= 2) score += 32;
  if (blackBishops >= 2) score -= 32;

  // Doubled & isolated pawn penalties
  for (let col = 0; col < 8; col += 1) {
    if (whitePawnsByCol[col] > 1) score -= 14 * (whitePawnsByCol[col] - 1);
    if (blackPawnsByCol[col] > 1) score += 14 * (blackPawnsByCol[col] - 1);
    if (whitePawnsByCol[col] > 0) {
      const hasNeighbor = (col > 0 && whitePawnsByCol[col - 1] > 0) || (col < 7 && whitePawnsByCol[col + 1] > 0);
      if (!hasNeighbor) score -= 12;
    }
    if (blackPawnsByCol[col] > 0) {
      const hasNeighbor = (col > 0 && blackPawnsByCol[col - 1] > 0) || (col < 7 && blackPawnsByCol[col + 1] > 0);
      if (!hasNeighbor) score += 12;
    }
  }

  return Math.round(score);
}

export interface OrderableMove {
  promotion?: string;
  captured?: string;
  piece: string;
  san?: string;
}

/** Captures, promotions, and checks are searched first for stronger alpha-beta pruning. */
export function orderScore(move: OrderableMove): number {
  let score = 0;
  if (move.captured) score += 10_000 + PIECE_VALUE[move.captured] * 10 - PIECE_VALUE[move.piece];
  if (move.promotion) score += 8_000 + PIECE_VALUE[move.promotion];
  if (move.san && (move.san.includes('+') || move.san.includes('#'))) score += 400;
  return score;
}
