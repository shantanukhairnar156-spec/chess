import { useMemo, type CSSProperties, type ReactNode } from 'react';
import { Crown, Handshake } from 'lucide-react';
import type { Color, GameResult } from '../game/types';
import { resultHeadline } from '../game/helpers';
import { Modal } from './Modal';

interface ResultOverlayProps {
  open: boolean;
  result: GameResult;
  perspective: Color;
  onRematch: () => void;
  rematchLabel: string;
  rematchDisabled?: boolean;
  rematchNote?: ReactNode;
  onExit: () => void;
  onReview: () => void;
  exitLabel?: string;
}

const CONFETTI_COLORS = ['#ffd27a', '#ff7a9c', '#9c8bff', '#6fe8d4', '#fff5e1'];

export function ResultOverlay({
  open,
  result,
  perspective,
  onRematch,
  rematchLabel,
  rematchDisabled = false,
  rematchNote,
  onExit,
  onReview,
  exitLabel = 'Back to lobby',
}: ResultOverlayProps) {
  const headline = resultHeadline(result, perspective);
  const confetti = useMemo(
    () =>
      Array.from({ length: 26 }, (_, index) => ({
        left: 4 + ((index * 37) % 92),
        delay: (index % 9) * 0.09,
        duration: 2.3 + (index % 6) * 0.28,
        color: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
        rotate: (index * 53) % 180,
        width: 5 + (index % 4) * 2,
      })),
    [],
  );

  return (
    <Modal open={open} onClose={onReview} className={`result-modal tone-${headline.tone}`} labelledBy="result-title">
      {headline.tone === 'win' && (
        <div className="confetti" aria-hidden="true">
          {confetti.map((item, index) => (
            <span
              key={index}
              className="confetti-piece"
              style={
                {
                  left: `${item.left}%`,
                  animationDelay: `${item.delay}s`,
                  animationDuration: `${item.duration}s`,
                  background: item.color,
                  transform: `rotate(${item.rotate}deg)`,
                  width: `${item.width}px`,
                } as CSSProperties
              }
            />
          ))}
        </div>
      )}
      <div className="result-crest" aria-hidden="true">
        {headline.tone === 'draw' ? <Handshake size={30} strokeWidth={1.4} /> : <Crown size={32} strokeWidth={1.4} />}
      </div>
      <span className="panel-kicker">Game over · {result.reason}</span>
      <h2 id="result-title">{headline.title}</h2>
      <p className="result-line">{headline.line}</p>
      {rematchNote && <div className="rematch-note">{rematchNote}</div>}
      <div className="result-actions">
        <button type="button" className="btn btn-solid" onClick={onRematch} disabled={rematchDisabled}>
          {rematchLabel}
        </button>
        <button type="button" className="btn btn-quiet" onClick={onExit}>
          {exitLabel}
        </button>
      </div>
      <button type="button" className="text-link" onClick={onReview}>
        Review the board
      </button>
    </Modal>
  );
}
