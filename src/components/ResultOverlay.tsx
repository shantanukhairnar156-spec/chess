import type { ReactNode } from 'react';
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

  return (
    <Modal open={open} onClose={onReview} className={`result-modal tone-${headline.tone}`} labelledBy="result-title">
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
