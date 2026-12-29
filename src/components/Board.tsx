import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { Chess } from 'chess.js';
import type { Color, LastMove } from '../game/types';
import { FILES, GLYPHS, PIECE_NAMES } from '../game/helpers';

interface BoardProps {
  fen: string;
  orientation: Color;
  selected: string | null;
  targets: string[];
  lastMove: LastMove | null;
  checkSquare: string | null;
  interactive: boolean;
  onSquareClick: (square: string) => void;
}

interface BoardPiece {
  id: number;
  type: string;
  color: Color;
  square: string;
  row: number;
  col: number;
}

interface RetiringPiece extends BoardPiece {
  retireKey: string;
}

interface CaptureImpact {
  key: string;
  row: number;
  col: number;
}

interface MoveMotion {
  seq: number;
  duration: number;
  ease: string;
  arcX: number;
  arcY: number;
}

type PieceLookup = Map<string, { type: string; color: Color }>;

interface PieceIds {
  next: number;
  bySquare: Map<string, number>;
}

const PIECE_MOTION: Record<string, { duration: number; landDuration: number; ease: string }> = {
  p: { duration: 195, landDuration: 165, ease: 'cubic-bezier(0.22, 1, 0.36, 1)' },
  n: { duration: 235, landDuration: 175, ease: 'cubic-bezier(0.25, 0.9, 0.32, 1)' },
  b: { duration: 215, landDuration: 155, ease: 'cubic-bezier(0.2, 0.95, 0.32, 1)' },
  r: { duration: 225, landDuration: 180, ease: 'cubic-bezier(0.2, 0.9, 0.28, 1)' },
  q: { duration: 220, landDuration: 160, ease: 'cubic-bezier(0.18, 0.96, 0.3, 1)' },
  k: { duration: 215, landDuration: 165, ease: 'cubic-bezier(0.22, 0.92, 0.34, 1)' },
};

function squareName(row: number, col: number): string {
  return `${FILES[col]}${8 - row}`;
}

function squareCoords(square: string): { row: number; col: number } {
  return {
    row: 8 - Number(square[1]),
    col: FILES.indexOf(square[0]),
  };
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function Board({ fen, orientation, selected, targets, lastMove, checkSquare, interactive, onSquareClick }: BoardProps) {
  const board = useMemo(() => new Chess(fen).board(), [fen]);
  const idRef = useRef<PieceIds>({ next: 1, bySquare: new Map() });
  const previousFen = useRef(fen);
  const previousBoard = useRef<PieceLookup | null>(null);
  const previousOrientation = useRef(orientation);
  const moveSeqRef = useRef(0);
  const moveSeqById = useRef<Map<number, number>>(new Map());

  const [hoveredSquare, setHoveredSquare] = useState<string | null>(null);
  const [activeMoves, setActiveMoves] = useState<Map<number, MoveMotion>>(() => new Map());
  const [retiringPieces, setRetiringPieces] = useState<RetiringPiece[]>([]);
  const [captureImpacts, setCaptureImpacts] = useState<CaptureImpact[]>([]);
  const [instantFlip, setInstantFlip] = useState(false);

  const boardMap = useMemo(() => {
    const map: PieceLookup = new Map();
    board.forEach((row, rowIndex) => {
      row.forEach((piece, colIndex) => {
        if (piece) map.set(squareName(rowIndex, colIndex), { type: piece.type, color: piece.color });
      });
    });
    return map;
  }, [board]);

  const pendingTransition = useRef<{
    moved: Map<number, MoveMotion>;
    maxTotalMs: number;
    retired: RetiringPiece[];
    impacts: CaptureImpact[];
  } | null>(null);

  if (previousFen.current !== fen) {
    const oldBoard = previousBoard.current;
    const oldIds = idRef.current.bySquare;
    const nextIds = new Map<string, number>();
    let nextId = idRef.current.next;
    const handled = new Set<string>();
    const movedTargets: Array<{ id: number; type: string; from: string; to: string }> = [];

    if (oldBoard && lastMove) {
      // The piece that arrived keeps the identity of the piece that left.
      const movedId = oldIds.get(lastMove.from);
      const arriving = boardMap.get(lastMove.to);
      if (movedId != null && arriving) {
        nextIds.set(lastMove.to, movedId);
        handled.add(lastMove.to);
        movedTargets.push({ id: movedId, type: arriving.type, from: lastMove.from, to: lastMove.to });
      }

      // Carry the rook's identity through castling so both pieces glide.
      if (arriving?.type === 'k') {
        const fromFile = FILES.indexOf(lastMove.from[0]);
        const toFile = FILES.indexOf(lastMove.to[0]);
        if (Math.abs(toFile - fromFile) === 2) {
          const rank = lastMove.from[1];
          const rookFrom = `${toFile > fromFile ? 'h' : 'a'}${rank}`;
          const rookTo = `${toFile > fromFile ? 'f' : 'd'}${rank}`;
          const rookId = oldIds.get(rookFrom);
          if (rookId != null && boardMap.has(rookTo)) {
            nextIds.set(rookTo, rookId);
            handled.add(rookTo);
            movedTargets.push({ id: rookId, type: 'r', from: rookFrom, to: rookTo });
          }
        }
      }
    }

    if (oldBoard) {
      // Untouched squares keep their identity, so only the moving piece animates.
      for (const [square, piece] of boardMap) {
        if (handled.has(square)) continue;
        const oldPiece = oldBoard.get(square);
        const oldId = oldIds.get(square);
        if (oldPiece && oldId != null && oldPiece.type === piece.type && oldPiece.color === piece.color) {
          nextIds.set(square, oldId);
          handled.add(square);
        }
      }
    }

    for (const square of boardMap.keys()) {
      if (nextIds.has(square)) continue;
      nextIds.set(square, nextId);
      nextId += 1;
    }

    // Detect captured pieces (present in oldIds, absent from nextIds) for fade-out + impact.
    const nextIdSet = new Set(nextIds.values());
    const missingPieces: Array<{ id: number; square: string; type: string; color: Color }> = [];
    if (oldBoard) {
      for (const [square, oldPiece] of oldBoard) {
        const oldId = oldIds.get(square);
        if (oldId != null && !nextIdSet.has(oldId)) {
          missingPieces.push({ id: oldId, square, type: oldPiece.type, color: oldPiece.color });
        }
      }
    }

    const reduce = prefersReducedMotion();
    const movedMap = new Map<number, MoveMotion>();
    let maxTotalMs = 0;

    if (!reduce && movedTargets.length > 0) {
      for (const entry of movedTargets) {
        const motion = PIECE_MOTION[entry.type] ?? PIECE_MOTION.q;
        moveSeqRef.current += 1;
        const seq = moveSeqRef.current;
        moveSeqById.current.set(entry.id, seq);

        let arcX = 0;
        let arcY = 0;
        if (entry.type === 'n') {
          const fromPos = squareCoords(entry.from);
          const toPos = squareCoords(entry.to);
          const dRow = orientation === 'w' ? toPos.row - fromPos.row : fromPos.row - toPos.row;
          const dCol = orientation === 'w' ? toPos.col - fromPos.col : fromPos.col - toPos.col;
          const len = Math.hypot(dCol, dRow) || 1;
          // Perpendicular curve biased slightly upward so the knight's leap reads clearly.
          const perpX = -dRow / len;
          const perpY = dCol / len;
          const sign = perpY <= 0 ? 1 : -1;
          arcX = Math.round(perpX * sign * 18);
          arcY = Math.round(perpY * sign * 18);
        }

        movedMap.set(entry.id, {
          seq,
          duration: motion.duration,
          ease: motion.ease,
          arcX,
          arcY,
        });
        maxTotalMs = Math.max(maxTotalMs, motion.duration + motion.landDuration + 40);
      }
    }

    const retired: RetiringPiece[] = [];
    const impacts: CaptureImpact[] = [];
    // Only animate captures for single-move transitions (skip full-board resets / multi-piece jumps).
    if (!reduce && lastMove && missingPieces.length > 0 && missingPieces.length <= 2) {
      const batchId = ++moveSeqRef.current;
      for (const mp of missingPieces) {
        const pos = squareCoords(mp.square);
        retired.push({
          id: mp.id,
          type: mp.type,
          color: mp.color,
          square: mp.square,
          row: pos.row,
          col: pos.col,
          retireKey: `retire-${batchId}-${mp.id}`,
        });
        impacts.push({
          key: `impact-${batchId}-${mp.id}`,
          row: pos.row,
          col: pos.col,
        });
      }
    }

    pendingTransition.current = {
      moved: movedMap,
      maxTotalMs,
      retired,
      impacts,
    };

    idRef.current = { next: nextId, bySquare: nextIds };
    previousBoard.current = boardMap;
    previousFen.current = fen;
  } else if (!previousBoard.current) {
    // First render: give every piece a fresh identity.
    const map = new Map<string, number>();
    let nextId = idRef.current.next;
    for (const square of boardMap.keys()) {
      map.set(square, nextId);
      nextId += 1;
    }
    idRef.current = { next: nextId, bySquare: map };
    previousBoard.current = boardMap;
  }

  useEffect(() => {
    const transition = pendingTransition.current;
    if (!transition) return;
    pendingTransition.current = null;

    setActiveMoves(transition.moved);

    if (transition.retired.length > 0) {
      const retiredKeys = new Set(transition.retired.map((r) => r.retireKey));
      const impactKeys = new Set(transition.impacts.map((i) => i.key));
      setRetiringPieces((prev) => [...prev, ...transition.retired]);
      setCaptureImpacts((prev) => [...prev, ...transition.impacts]);

      const retireTimer = window.setTimeout(() => {
        setRetiringPieces((prev) => prev.filter((r) => !retiredKeys.has(r.retireKey)));
        setCaptureImpacts((prev) => prev.filter((i) => !impactKeys.has(i.key)));
      }, 300);

      if (transition.moved.size === 0) {
        return () => window.clearTimeout(retireTimer);
      }

      const moveTimer = window.setTimeout(() => {
        setActiveMoves((prev) => (prev === transition.moved ? new Map() : prev));
      }, transition.maxTotalMs);

      return () => {
        window.clearTimeout(retireTimer);
        window.clearTimeout(moveTimer);
      };
    }

    if (transition.moved.size === 0) return;

    const moveTimer = window.setTimeout(() => {
      setActiveMoves((prev) => (prev === transition.moved ? new Map() : prev));
    }, transition.maxTotalMs);

    return () => window.clearTimeout(moveTimer);
  }, [fen]);

  useEffect(() => {
    if (previousOrientation.current === orientation) return;
    previousOrientation.current = orientation;
    setInstantFlip(true);
    const raf = window.requestAnimationFrame(() => setInstantFlip(false));
    return () => window.cancelAnimationFrame(raf);
  }, [orientation]);

  useEffect(() => {
    if (!interactive) setHoveredSquare(null);
  }, [interactive]);

  const pieces: BoardPiece[] = [];
  for (const [square, piece] of boardMap) {
    const fileIndex = FILES.indexOf(square[0]);
    const row = 8 - Number(square[1]);
    const id = idRef.current.bySquare.get(square) ?? 0;
    pieces.push({ id, type: piece.type, color: piece.color, square, row, col: fileIndex });
  }

  const rows = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const cols = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];

  return (
    <div className={`board ${interactive ? 'is-interactive' : 'is-locked'} ${instantFlip ? 'is-instant-flip' : ''}`} data-orientation={orientation}>
      <div className="board-squares">
        {rows.map((row) =>
          cols.map((col) => {
            const square = squareName(row, col);
            const piece = boardMap.get(square);
            const isTarget = targets.includes(square);
            const isCapture = isTarget && Boolean(piece);
            const classes = [
              'square',
              (row + col) % 2 === 0 ? 'is-light' : 'is-dark',
              lastMove && (lastMove.from === square || lastMove.to === square) ? 'is-last' : '',
              selected === square ? 'is-selected' : '',
              checkSquare === square ? 'is-check' : '',
              isTarget ? 'is-target' : '',
              isCapture ? 'is-capture-target' : '',
            ]
              .filter(Boolean)
              .join(' ');
            const label = `${square}${piece ? `, ${piece.color === 'w' ? 'white' : 'black'} ${PIECE_NAMES[piece.type]}` : ''}${
              isTarget ? ', legal move' : ''
            }`;
            return (
              <button
                key={square}
                type="button"
                className={classes}
                onClick={() => onSquareClick(square)}
                onMouseEnter={() => {
                  if (interactive) setHoveredSquare(square);
                }}
                onMouseLeave={() => {
                  setHoveredSquare((prev) => (prev === square ? null : prev));
                }}
                aria-label={label}
                aria-pressed={selected === square}
                tabIndex={interactive ? 0 : -1}
              >
                {isTarget && <span className={isCapture ? 'capture-ring' : 'move-dot'} aria-hidden="true" />}
                {col === cols[0] && <span className="coord coord-rank">{8 - row}</span>}
                {row === rows[7] && <span className="coord coord-file">{FILES[col]}</span>}
              </button>
            );
          }),
        )}
      </div>
      <div className="board-pieces" aria-hidden="true">
        {captureImpacts.map((impact) => {
          const displayRow = orientation === 'w' ? impact.row : 7 - impact.row;
          const displayCol = orientation === 'w' ? impact.col : 7 - impact.col;
          return (
            <span
              key={impact.key}
              className="capture-impact"
              style={{ transform: `translate(${displayCol * 100}%, ${displayRow * 100}%)` }}
            />
          );
        })}
        {retiringPieces.map((piece) => {
          const displayRow = orientation === 'w' ? piece.row : 7 - piece.row;
          const displayCol = orientation === 'w' ? piece.col : 7 - piece.col;
          return (
            <span
              key={piece.retireKey}
              className={`piece piece-${piece.color} piece-type-${piece.type} is-retiring`}
              style={{ transform: `translate(${displayCol * 100}%, ${displayRow * 100}%)` }}
            >
              <span className="piece-arc">
                <span className="piece-glyph">{GLYPHS[piece.type]}</span>
              </span>
            </span>
          );
        })}
        {pieces.map((piece) => {
          const displayRow = orientation === 'w' ? piece.row : 7 - piece.row;
          const displayCol = orientation === 'w' ? piece.col : 7 - piece.col;
          const isSelected = selected === piece.square;
          const isHovered = interactive && hoveredSquare === piece.square && !isSelected;
          const motion = activeMoves.get(piece.id);
          const isMoving = Boolean(motion);
          const seq = moveSeqById.current.get(piece.id) ?? 0;

          const style: CSSProperties & Record<string, string | number> = {
            transform: `translate(${displayCol * 100}%, ${displayRow * 100}%)`,
          };
          if (motion) {
            style['--move-duration'] = `${motion.duration}ms`;
            style['--move-ease'] = motion.ease;
            style['--arc-x'] = `${motion.arcX}%`;
            style['--arc-y'] = `${motion.arcY}%`;
          }

          return (
            <span
              key={piece.id}
              className={`piece piece-${piece.color} piece-type-${piece.type} ${isSelected ? 'is-selected' : ''} ${
                isHovered ? 'is-hovered' : ''
              } ${isMoving ? 'is-moving' : ''} ${checkSquare === piece.square ? 'is-checked' : ''}`}
              style={style}
            >
              <span key={seq} className="piece-arc">
                <span className="piece-glyph">{GLYPHS[piece.type]}</span>
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
