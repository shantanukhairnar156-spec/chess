import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import type { AiLevel } from '../game/aiLevels';
import type { Color, GameResult, LastMove, MoveRecord, SoundKind } from '../game/types';
import { START_FEN, findCheckSquare, materialInfo, resultFromChess } from '../game/helpers';

type GameStatus = 'playing' | 'finished';

interface PromotionDraft {
  from: string;
  to: string;
}

interface EngineReply {
  id: number;
  move?: { from: string; to: string; promotion?: string };
  error?: string;
}

export function useAIGame(play: (kind: SoundKind) => void, initialLevel: AiLevel = 2) {
  const gameRef = useRef(new Chess());
  const playerColorRef = useRef<Color>('w');
  const requestId = useRef(0);

  const [fen, setFen] = useState(START_FEN);
  const [moves, setMoves] = useState<MoveRecord[]>([]);
  const [lastMove, setLastMove] = useState<LastMove | null>(null);
  const [status, setStatus] = useState<GameStatus>('playing');
  const [result, setResult] = useState<GameResult | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [targets, setTargets] = useState<string[]>([]);
  const [thinking, setThinking] = useState(false);
  const [playerColor, setPlayerColor] = useState<Color>('w');
  const [level, setLevel] = useState<AiLevel>(initialLevel);
  const [promotion, setPromotion] = useState<PromotionDraft | null>(null);
  const [gameKey, setGameKey] = useState(0);

  const applyMove = useCallback(
    (input: { from: string; to: string; promotion?: string }): boolean => {
      const game = gameRef.current;
      let move;
      try {
        move = game.move({ from: input.from as Square, to: input.to as Square, promotion: input.promotion });
      } catch {
        return false;
      }
      if (!move) return false;

      const record: MoveRecord = {
        san: move.san,
        from: move.from,
        to: move.to,
        color: move.color as Color,
        captured: move.captured ?? null,
      };
      setFen(game.fen());
      setMoves((previous) => [...previous, record]);
      setLastMove({ from: move.from, to: move.to });
      setSelected(null);
      setTargets([]);
      setPromotion(null);
      setThinking(false);

      if (game.isGameOver()) {
        setResult(resultFromChess(game));
        setStatus('finished');
      } else if (game.isCheck()) {
        play('check');
      } else {
        play(move.captured ? 'capture' : 'move');
      }
      return true;
    },
    [play],
  );

  const newGame = useCallback((nextColor?: Color) => {
    requestId.current += 1;
    gameRef.current = new Chess();
    setFen(START_FEN);
    setMoves([]);
    setLastMove(null);
    setStatus('playing');
    setResult(null);
    setSelected(null);
    setTargets([]);
    setPromotion(null);
    setThinking(false);
    if (nextColor) {
      playerColorRef.current = nextColor;
      setPlayerColor(nextColor);
    }
    setGameKey((key) => key + 1);
  }, []);

  // Persistent worker for instant replies with zero spawn delay.
  const workerRef = useRef<Worker | null>(null);
  useEffect(() => {
    const w = new Worker(new URL('../game/engine.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = w;
    return () => {
      w.terminate();
      workerRef.current = null;
    };
  }, []);

  // The engine moves only when it is the engine's turn.
  useEffect(() => {
    if (status !== 'playing') return;
    const game = gameRef.current;
    if (game.turn() === playerColorRef.current) {
      setThinking(false);
      return;
    }

    let cancelled = false;
    const snapshotFen = game.fen();
    const id = requestId.current + 1;
    requestId.current = id;
    setThinking(true);

    const timer = window.setTimeout(() => {
      const worker = workerRef.current;
      if (!worker) {
        setThinking(false);
        return;
      }
      worker.onmessage = (event: MessageEvent<EngineReply>) => {
        if (cancelled || requestId.current !== id) return;
        if (gameRef.current.fen() !== snapshotFen) {
          setThinking(false);
          return;
        }
        if (event.data?.move) {
          applyMove(event.data.move);
          return;
        }
        setThinking(false);
      };
      worker.onerror = () => {
        if (cancelled || gameRef.current.fen() !== snapshotFen) return;
        const fallback = gameRef.current.moves({ verbose: true });
        if (fallback.length > 0) {
          const pick = fallback[Math.floor(Math.random() * fallback.length)];
          applyMove({ from: pick.from, to: pick.to, promotion: pick.promotion });
        } else {
          setThinking(false);
        }
      };
      worker.postMessage({ id, fen: snapshotFen, level });
    }, 165);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [fen, status, level, gameKey, applyMove]);

  // Win / loss / draw stingers.
  useEffect(() => {
    if (status !== 'finished' || !result) return;
    if (result.winner === 'draw') play('draw');
    else play(result.winner === playerColor ? 'win' : 'lose');
  }, [status, result, playerColor, play]);

  const selectSquare = useCallback((square: string) => {
    const game = gameRef.current;
    const destinations: string[] = [];
    for (const move of game.moves({ square: square as Square, verbose: true })) {
      if (!destinations.includes(move.to)) destinations.push(move.to);
    }
    setSelected(square);
    setTargets(destinations);
    play('select');
  }, [play]);

  const handleSquareClick = useCallback(
    (square: string) => {
      if (status !== 'playing' || thinking || promotion) return;
      const game = gameRef.current;
      if (game.turn() !== playerColorRef.current) return;

      if (selected) {
        if (square === selected) {
          setSelected(null);
          setTargets([]);
          return;
        }
        if (targets.includes(square)) {
          const candidates = game.moves({ square: selected as Square, verbose: true }).filter((move) => move.to === square);
          if (candidates.length === 0) return;
          if (candidates.some((move) => move.promotion)) {
            setPromotion({ from: selected, to: square });
            return;
          }
          const plain = candidates.find((move) => !move.promotion) ?? candidates[0];
          applyMove({ from: selected, to: square, promotion: plain.promotion });
          return;
        }
      }

      const piece = game.get(square as Square);
      if (piece && piece.color === playerColorRef.current) {
        selectSquare(square);
      } else {
        setSelected(null);
        setTargets([]);
      }
    },
    [status, thinking, promotion, selected, targets, applyMove, selectSquare],
  );

  const completePromotion = useCallback(
    (piece: 'q' | 'r' | 'b' | 'n') => {
      if (!promotion) return;
      applyMove({ from: promotion.from, to: promotion.to, promotion: piece });
    },
    [promotion, applyMove],
  );

  const cancelPromotion = useCallback(() => {
    setPromotion(null);
    setSelected(null);
    setTargets([]);
  }, []);

  const checkSquare = useMemo(() => findCheckSquare(fen), [fen]);
  const material = useMemo(() => materialInfo(fen), [fen]);
  const turn = useMemo(() => new Chess(fen).turn() as Color, [fen]);

  return {
    fen,
    turn,
    moves,
    lastMove,
    status,
    result,
    selected,
    targets,
    thinking,
    playerColor,
    level,
    promotion,
    checkSquare,
    material,
    setLevel,
    newGame,
    handleSquareClick,
    completePromotion,
    cancelPromotion,
  };
}
