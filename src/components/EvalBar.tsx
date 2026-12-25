import type { Color } from '../game/types';
import { clamp } from '../game/helpers';

interface EvalBarProps {
  diff: number;
  orientation: Color;
}

export function EvalBar({ diff, orientation }: EvalBarProps) {
  const whiteShare = clamp(50 + diff * 6, 4, 96);
  const label = diff === 0 ? 'Material even' : `${diff > 0 ? 'White' : 'Black'} ahead by ${Math.abs(diff)}`;
  return (
    <div
      className={`eval-bar ${orientation === 'b' ? 'is-flipped' : ''}`}
      role="img"
      aria-label={`${label}. White ${Math.round(whiteShare)} percent.`}
      title={label}
    >
      <div className="eval-white" style={{ height: `${whiteShare}%` }} />
      <span className="eval-notch" style={{ bottom: orientation === 'w' ? `${whiteShare}%` : undefined, top: orientation === 'b' ? `${100 - whiteShare}%` : undefined }} />
    </div>
  );
}
