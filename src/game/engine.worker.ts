import { Chess, type Move } from 'chess.js';
import { MATE_SCORE, evaluate, orderScore, type OrderableMove } from './engineCore';
import type { AiLevel } from './aiLevels';

interface SearchConfig {
  maxDepth: number;
  timeMs: number;
  noise: number;
}

const CONFIG: Record<AiLevel, SearchConfig> = {
  1: { maxDepth: 1, timeMs: 350, noise: 150 },
  2: { maxDepth: 2, timeMs: 700, noise: 35 },
  3: { maxDepth: 3, timeMs: 1500, noise: 8 },
  4: { maxDepth: 4, timeMs: 2600, noise: 0 },
};

let nodes = 0;
let deadline = 0;
let aborted = false;

function outOfTime(): boolean {
  if ((nodes & 511) === 0 && performance.now() > deadline) aborted = true;
  return aborted;
}

function sortMoves(moves: Move[]): Move[] {
  return moves.sort(
    (a, b) => orderScore(b as unknown as OrderableMove) - orderScore(a as unknown as OrderableMove),
  );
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

  if (depth <= 0) return quiesce(game, alpha, beta, 3);

  const moves = game.moves({ verbose: true }) as Move[];
  if (moves.length === 0) return game.isCheck() ? -(MATE_SCORE - ply) : 0;
  if (game.isInsufficientMaterial() || game.isThreefoldRepetition()) return 0;

  sortMoves(moves);
  let best = -Infinity;
  for (const move of moves) {
    game.move(move);
    const score = -negamax(game, depth - 1, -beta, -alpha, ply + 1);
    game.undo();
    if (aborted) return 0;
    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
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

  sortMoves(rootMoves);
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
  // Higher noise = weaker opponent. Pick randomly from the near-best pool.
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
