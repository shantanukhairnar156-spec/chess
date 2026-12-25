import { useMemo } from 'react';
import { Chess } from 'chess.js';
import { GLYPHS } from '../game/helpers';
import type { Color } from '../game/types';

interface MiniBoardProps {
  fen: string;
  orientation?: Color;
}

export function MiniBoard({ fen, orientation = 'w' }: MiniBoardProps) {
  const board = useMemo(() => new Chess(fen).board(), [fen]);
  const rows = orientation === 'w' ? board : [...board].reverse().map((row) => [...row].reverse());

  return (
    <div className="mini-board" aria-hidden="true">
      {rows.flatMap((row, rowIndex) =>
        row.map((piece, colIndex) => (
          <div key={`${rowIndex}-${colIndex}`} className={`mini-square ${(rowIndex + colIndex) % 2 === 0 ? 'is-light' : 'is-dark'}`}>
            {piece && <span className={`mini-piece piece-${piece.color}`}>{GLYPHS[piece.type]}</span>}
          </div>
        )),
      )}
    </div>
  );
}
