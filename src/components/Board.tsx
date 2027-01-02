import { useEffect, useMemo, useRef, useState } from 'react';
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

type PieceLookup = Map<string, { type: string; color: Color }>;

interface PieceIds {
  next: number;
  bySquare: Map<string, number>;
}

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
  const retireSeqRef = useRef(0);

  const [retiringPieces, setRetiringPieces] = useState<RetiringPiece[]>([]);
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

  const pendingRetired = useRef<RetiringPiece[]>([]);
  let castlingRookTo: string | null = null;

  if (lastMove) {
    const arriving = boardMap.get(lastMove.to);
    if (arriving?.type === 'k') {
      const fromFile = FILES.indexOf(lastMove.from[0]);
      const toFile = FILES.indexOf(lastMove.to[0]);
      if (Math.abs(toFile - fromFile) === 2) {
        castlingRookTo = `${toFile > fromFile ? 'f' : 'd'}${lastMove.from[1]}`;
      }
    }
  }

  if (previousFen.current !== fen) {
    const oldBoard = previousBoard.current;
    const oldIds = idRef.current.bySquare;
    const nextIds = new Map<string, number>();
    let nextId = idRef.current.next;
    const handled = new Set<string>();

    if (oldBoard && lastMove) {
      // The piece that arrived keeps the identity of the piece that left.
      const movedId = oldIds.get(lastMove.from);
      const arriving = boardMap.get(lastMove.to);
      if (movedId != null && arriving) {
        nextIds.set(lastMove.to, movedId);
        handled.add(lastMove.to);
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

    // Detect captured pieces (present in oldIds, absent from nextIds) for clean fade-out.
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

    const retired: RetiringPiece[] = [];
    if (!prefersReducedMotion() && lastMove && missingPieces.length > 0 && missingPieces.length <= 2) {
      const batchId = ++retireSeqRef.current;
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
      }
    }

    pendingRetired.current = retired;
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
    const retired = pendingRetired.current;
    if (retired.length === 0) return;
    pendingRetired.current = [];

    const retiredKeys = new Set(retired.map((r) => r.retireKey));
    setRetiringPieces((prev) => [...prev, ...retired]);

    const timer = window.setTimeout(() => {
      setRetiringPieces((prev) => prev.filter((r) => !retiredKeys.has(r.retireKey)));
    }, 130);

    return () => window.clearTimeout(timer);
  }, [fen]);

  useEffect(() => {
    if (previousOrientation.current === orientation) return;
    previousOrientation.current = orientation;
    setInstantFlip(true);
    const raf = window.requestAnimationFrame(() => setInstantFlip(false));
    return () => window.cancelAnimationFrame(raf);
  }, [orientation]);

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
        {retiringPieces.map((piece) => {
          const displayRow = orientation === 'w' ? piece.row : 7 - piece.row;
          const displayCol = orientation === 'w' ? piece.col : 7 - piece.col;
          return (
            <span
              key={piece.retireKey}
              className={`piece piece-${piece.color} piece-type-${piece.type} is-retiring`}
              style={{ transform: `translate3d(${displayCol * 100}%, ${displayRow * 100}%, 0)` }}
            >
              <span className="piece-glyph">{GLYPHS[piece.type]}</span>
            </span>
          );
        })}
        {pieces.map((piece) => {
          const displayRow = orientation === 'w' ? piece.row : 7 - piece.row;
          const displayCol = orientation === 'w' ? piece.col : 7 - piece.col;
          const isSelected = selected === piece.square;
          const isMoving = lastMove?.to === piece.square || castlingRookTo === piece.square;

          return (
            <span
              key={piece.id}
              className={`piece piece-${piece.color} piece-type-${piece.type} ${isSelected ? 'is-selected' : ''} ${
                isMoving ? 'is-moving' : ''
              } ${checkSquare === piece.square ? 'is-checked' : ''}`}
              style={{ transform: `translate3d(${displayCol * 100}%, ${displayRow * 100}%, 0)` }}
            >
              <span className="piece-glyph">{GLYPHS[piece.type]}</span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
