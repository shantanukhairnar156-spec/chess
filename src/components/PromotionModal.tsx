import type { Color } from '../game/types';
import { GLYPHS, PIECE_NAMES } from '../game/helpers';
import { Modal } from './Modal';

interface PromotionModalProps {
  open: boolean;
  color: Color;
  onPick: (piece: 'q' | 'r' | 'b' | 'n') => void;
  onCancel: () => void;
}

const OPTIONS: Array<'q' | 'r' | 'b' | 'n'> = ['q', 'r', 'b', 'n'];

export function PromotionModal({ open, color, onPick, onCancel }: PromotionModalProps) {
  return (
    <Modal open={open} onClose={onCancel} className="promotion-modal" showClose={false}>
      <span className="panel-kicker">A pawn reaches the end</span>
      <h2 id="promotion-title">Choose your new piece</h2>
      <p className="modal-copy">The pawn becomes the piece you select.</p>
      <div className="promotion-options">
        {OPTIONS.map((piece, index) => (
          <button
            key={piece}
            type="button"
            className="promotion-option"
            onClick={() => onPick(piece)}
            autoFocus={index === 0}
            aria-label={`Promote to ${PIECE_NAMES[piece]}`}
          >
            <span className={`promotion-glyph piece-${color}`}>{GLYPHS[piece]}</span>
            <span>{PIECE_NAMES[piece]}</span>
          </button>
        ))}
      </div>
      <button type="button" className="text-link" onClick={onCancel}>
        Cancel
      </button>
    </Modal>
  );
}
