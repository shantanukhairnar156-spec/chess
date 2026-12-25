import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { GlassScene } from './GlassScene';
import { GLASS } from '../lib/glass';
import { getTheme } from '../game/themes';

interface ModalProps {
  open: boolean;
  onClose?: () => void;
  children: ReactNode;
  className?: string;
  showClose?: boolean;
  labelledBy?: string;
}

export function Modal({ open, onClose, children, className = '', showClose = false, labelledBy }: ModalProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && onClose) onClose();
    };
    window.addEventListener('keydown', onKey);
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = previous;
    };
  }, [open, onClose]);

  if (!open) return null;

  const activeTheme = getTheme(typeof document !== 'undefined' ? document.documentElement.dataset.theme : undefined);

  return createPortal(
    <div
      className="modal-layer"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && onClose) onClose();
      }}
    >
      <GlassScene className="modal-glass-scene" backdrop="aurora" colors={activeTheme.aurora} dim={0.22}>
        <div {...GLASS} className={`modal-card glass-pane ${className}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
          {showClose && onClose && (
            <button type="button" className="modal-close icon-button" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          )}
          {children}
        </div>
      </GlassScene>
    </div>,
    document.body,
  );
}
