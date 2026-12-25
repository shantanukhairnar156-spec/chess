import { Bot, UserRound } from 'lucide-react';
import type { Color } from '../game/types';
import { GLYPHS, PIECE_NAMES, formatClock, otherColor } from '../game/helpers';
import { GLASS } from '../lib/glass';

interface PlayerBarProps {
  name: string;
  color: Color;
  isYou?: boolean;
  isEngine?: boolean;
  connected?: boolean;
  waiting?: boolean;
  captured: string[];
  advantage: number;
  clockMs?: number;
  active?: boolean;
  thinking?: boolean;
}

export function PlayerBar({
  name,
  color,
  isYou = false,
  isEngine = false,
  connected = true,
  waiting = false,
  captured,
  advantage,
  clockMs,
  active = false,
  thinking = false,
}: PlayerBarProps) {
  const capturedColor = otherColor(color);
  const sortedCaptured = [...captured].sort((a, b) => (PIECE_NAMES[a] > PIECE_NAMES[b] ? 1 : -1));

  return (
    <div {...GLASS} className={`player-bar glass-pane ${active ? 'is-active' : ''} ${waiting ? 'is-waiting' : ''}`}>
      <span className={`player-avatar is-${color}`} aria-hidden="true">
        {isEngine ? <Bot size={18} strokeWidth={1.8} /> : <UserRound size={17} strokeWidth={1.8} />}
        <span className="presence-dot" />
      </span>
      <div className="player-copy">
        <div className="player-name-line">
          <span className="player-name">{name}</span>
          {isYou && <span className="you-tag">You</span>}
          {isEngine && <span className="engine-tag">Engine</span>}
          {!connected && !waiting && <span className="offline-tag">Offline</span>}
          {waiting && <span className="waiting-tag">Waiting</span>}
        </div>
        <div className="captured-line">
          {sortedCaptured.map((type, index) => (
            <span key={`${type}-${index}`} className={`captured-piece is-${capturedColor}`} title={PIECE_NAMES[type]}>
              {GLYPHS[type]}
            </span>
          ))}
          {advantage > 0 && <span className="material-plus">+{advantage}</span>}
          {!waiting && captured.length === 0 && advantage === 0 && <span className="material-even">Material even</span>}
        </div>
      </div>
      {clockMs != null ? (
        <div className={`clock ${active ? 'is-running' : ''} ${clockMs < 30_000 ? 'is-low' : ''}`} aria-label={`${name} clock`}>
          {formatClock(clockMs)}
        </div>
      ) : (
        active && (
          <span className={`turn-chip ${thinking ? 'is-thinking' : ''}`}>
            <span className="turn-dot" />
            {thinking ? 'Thinking' : 'To move'}
          </span>
        )
      )}
    </div>
  );
}
