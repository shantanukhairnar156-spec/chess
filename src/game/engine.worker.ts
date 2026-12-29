import { Chess, type Move } from 'chess.js';
import { MATE_SCORE, evaluate, orderScore, type OrderableMove } from './engineCore';
import type { AiLevel } from './aiLevels';

interface SearchConfig {
  maxDepth: number;
  timeMs: number;
  noise: number;
  useBook: boolean;
}

const CONFIG: Record<AiLevel, SearchConfig> = {
  1: { maxDepth: 2, timeMs: 320, noise: 85, useBook: false },
  2: { maxDepth: 3, timeMs: 800, noise: 18, useBook: true },
  3: { maxDepth: 4, timeMs: 1600, noise: 0, useBook: true },
  4: { maxDepth: 6, timeMs: 2800, noise: 0, useBook: true },
};

// Lightweight opening book (FEN first 4 fields -> strong replies)
const OPENING_BOOK: Record<string, string[]> = {
  'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq -': ['e2e4', 'd2d4', 'c2c4', 'g1f3'],
  'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq -': ['e7e5', 'c7c5', 'e7e6', 'c7c6'],
  'rnbqkbnr/pppppppp/8/8/3P4/8/PPP1PPPP/RNBQKBNR b KQkq -': ['d7d5', 'g8f6', 'e7e6'],
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['g1f3', 'f1c4'],
  'rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq -': ['b8c6', 'g8f6'],
  'r1bqkbnr/pppp1ppp/2n5/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq -': ['f1b5', 'f1c4', 'd2d4'],
  'rnbqkbnr/pp1ppppp/8/2p5/4P3/8/PPPP1PPP/RNBQKBNR w KQkq -': ['g1f3', 'b1c3'],
  'rnbqkbnr/ppp1pppp/8/3p4/3P4/8/PPP1PPPP/RNBQKBNR w KQkq -': ['c2c4', 'g1f3'],
};

const EXACT = 0;
const LOWER = 1;
const UPPER = 2;

interface TTEntry {
  depth: number;
  score: number;
  flag: number;
  bestLan?: string;
}

const tt = new Map<string, TTEntry>();
const killers: Array<[string | undefined, string | undefined]> = Array.from({ length: 32 }, () => [undefined, undefined]);

let nodes = 0;
let deadline = 0;
let aborted = false;

function ttKey(game: Chess): string {
  return game.fen().split(' ').slice(0, 4).join(' ');
}

function outOfTime(): boolean {
  if ((nodes & 511) === 0 && performance.now() > deadline) aborted = true;
  return aborted;
}

function sortMoves(moves: Move[], ttBestLan?: string, ply = 0): Move[] {
  const [k1, k2] = killers[ply] ?? [];
  return moves.sort((a, b) => {
    const aLan = a.from + a.to + (a.promotion ?? '');
    const bLan = b.from + b.to + (b.promotion ?? '');
    if (aLan === ttBestLan) return -1;
    if (bLan === ttBestLan) return 1;
    let as = orderScore(a as unknown as OrderableMove);
    let bs = orderScore(b as unknown as OrderableMove);
    if (aLan === k1) as += 900;
    else if (aLan === k2) as += 700;
    if (bLan === k1) bs += 900;
    else if (bLan === k2) bs += 700;
    return bs - as;
  });
}

function quiesce(game: Chess, alpha: number, beta: number, depthLeft: number): number {
  if (outOfTime()) return 0;
  const sign = game.turn() === 'w' ? 1 : -1;
  const standPat = sign * evaluate(game);
  if (standPat >= beta) return beta;
  if (standPat > alpha) alpha = standPat;
  if (depthLeft <= 0) return alpha;

  const tactical = (game.moves({ verbose: true }) as Move[]).filter((move) => move.captured || move.promotion);
  if (tactical.length === 0) return alpha;
  sortMoves(tactical);

  for (const move of tactical) {
    game.move(move);
    const score = -quiesce(game, -beta, -alpha, depthLeft - 1);
    game.undo();
    if (aborted) return 0;
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(game: Chess, depth: number, alpha: number, beta: number, ply: number): number {
  nodes += 1;
  if (outOfTime()) return 0;

  if (game.isInsufficientMaterial() || game.isThreefoldRepetition()) return 0;

  const key = ttKey(game);
  const origAlpha = alpha;
  const cached = tt.get(key);
  if (cached && cached.depth >= depth) {
    if (cached.flag === EXACT) return cached.score;
    if (cached.flag === LOWER && cached.score > alpha) alpha = cached.score;
    else if (cached.flag === UPPER && cached.score < beta) beta = cached.score;
    if (alpha >= beta) return cached.score;
  }

  const inCheck = game.isCheck();
  const effectiveDepth = inCheck && ply < 10 ? depth + 1 : depth;

  if (effectiveDepth <= 0) return quiesce(game, alpha, beta, 5);

  const moves = game.moves({ verbose: true }) as Move[];
  if (moves.length === 0) return inCheck ? -(MATE_SCORE - ply) : 0;

  sortMoves(moves, cached?.bestLan, ply);
  let best = -Infinity;
  let bestLan: string | undefined;

  for (const move of moves) {
    game.move(move);
    const score = -negamax(game, effectiveDepth - 1, -beta, -alpha, ply + 1);
    game.undo();
    if (aborted) return 0;
    if (score > best) {
      best = score;
      bestLan = move.from + move.to + (move.promotion ?? '');
    }
    if (score > alpha) alpha = score;
    if (alpha >= beta) {
      if (!move.captured && ply < killers.length) {
        const lan = move.from + move.to + (move.promotion ?? '');
        if (killers[ply][0] !== lan) {
          killers[ply][1] = killers[ply][0];
          killers[ply][0] = lan;
        }
      }
      break;
    }
  }

  if (tt.size > 60_000) tt.clear();
  const flag = best <= origAlpha ? UPPER : best >= beta ? LOWER : EXACT;
  tt.set(key, { depth: effectiveDepth, score: best, flag, bestLan });
  return best;
}

interface RootScore {
  move: Move;
  score: number;
}

function findBestMove(fen: string, level: AiLevel) {
  const config = CONFIG[level] ?? CONFIG[2];
  const game = new Chess(fen);
  const rootMoves = game.moves({ verbose: true }) as Move[];
  if (rootMoves.length === 0) return null;

  if (config.useBook) {
    const bookList = OPENING_BOOK[ttKey(game)];
    if (bookList && bookList.length > 0) {
      const candidate = bookList[Math.floor(Math.random() * bookList.length)];
      const match = rootMoves.find((m) => m.from + m.to + (m.promotion ?? '') === candidate);
      if (match) {
        return {
          move: { from: match.from, to: match.to, promotion: match.promotion },
          score: 0,
          depth: 0,
          nodes: 1,
        };
      }
    }
  }

  sortMoves(rootMoves, tt.get(ttKey(game))?.bestLan, 0);
  nodes = 0;
  aborted = false;
  deadline = performance.now() + config.timeMs;
  const rootSign = game.turn() === 'w' ? 1 : -1;

  let ordered = rootMoves.slice();
  let completed: RootScore[] = [];
  let completedDepth = 0;

  for (let depth = 1; depth <= config.maxDepth; depth += 1) {
    const scored: RootScore[] = [];
    let alpha = -Infinity;
    for (const move of ordered) {
      game.move(move);
      const score = -negamax(game, depth - 1, -Infinity, -alpha, 1);
      game.undo();
      if (aborted) break;
      scored.push({ move, score });
      if (score > alpha) alpha = score;
    }
    if (aborted) {
      if (depth === 1 && scored.length > 0) {
        completed = scored;
        completedDepth = 1;
      }
      break;
    }
    scored.sort((a, b) => b.score - a.score);
    completed = scored;
    completedDepth = depth;
    ordered = scored.map((item) => item.move);
    if (Math.abs(scored[0].score) > MATE_SCORE - 1000) break;
  }

  if (completed.length === 0) return null;

  const bestScore = completed[0].score;
  const pool = completed.filter((item) => item.score >= bestScore - config.noise);
  const pick = pool[Math.floor(Math.random() * pool.length)];
  const move = pick.move;

  return {
    move: { from: move.from, to: move.to, promotion: move.promotion },
    score: rootSign * pick.score,
    depth: completedDepth,
    nodes,
  };
}

const scope = self as unknown as {
  onmessage: ((event: MessageEvent) => void) | null;
  postMessage: (data: unknown) => void;
};

scope.onmessage = (event: MessageEvent) => {
  const { id, fen, level } = event.data as { id: number; fen: string; level: AiLevel };
  try {
    const result = findBestMove(fen, level);
    scope.postMessage({ id, ...(result ?? {}) });
  } catch (error) {
    scope.postMessage({ id, error: error instanceof Error ? error.message : 'Engine error' });
  }
};
