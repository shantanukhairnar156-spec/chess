import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, ChevronLeft } from 'lucide-react';
import { useAIGame } from '../hooks/useAIGame';
import { useSound } from '../hooks/useSound';
import { AI_LEVELS, getLevelInfo, type AiLevel } from '../game/aiLevels';
import { Board } from './Board';
import { EvalBar } from './EvalBar';
import { GlassScene } from './GlassScene';
import { Logo } from './Logo';
import { Modal } from './Modal';
import { PlayerBar } from './PlayerBar';
import { PromotionModal } from './PromotionModal';
import { ResultOverlay } from './ResultOverlay';
import { SoundButton } from './SoundButton';
import { ThemePicker } from './ThemePicker';
import { GLASS } from '../lib/glass';
import { otherColor, pairMoves, resultHeadline } from '../game/helpers';
import type { Color } from '../game/types';
import type { ThemeId, WorldTheme } from '../game/themes';

interface AIGameProps {
  theme: WorldTheme;
  onChangeTheme: (id: ThemeId) => void;
  soundOn: boolean;
  onToggleSound: () => void;
  onExit: () => void;
  initialLevel?: AiLevel;
  askDifficulty?: boolean;
}

export function AIGame({ theme, onChangeTheme, soundOn, onToggleSound, onExit, initialLevel = 2, askDifficulty = false }: AIGameProps) {
  const play = useSound(soundOn);
  const game = useAIGame(play, initialLevel);
  const [setupOpen, setSetupOpen] = useState(askDifficulty);
  const [pendingLevel, setPendingLevel] = useState<AiLevel>(initialLevel);
  const [pendingColor, setPendingColor] = useState<Color>('w');
  const [overlayOpen, setOverlayOpen] = useState(false);
  const movesScrollRef = useRef<HTMLDivElement>(null);

  const { status, result, playerColor, level, material, moves, thinking, checkSquare, fen, turn, lastMove, selected, targets, promotion } = game;
  const levelInfo = getLevelInfo(level);
  const engineColor = otherColor(playerColor);
  const pairs = useMemo(() => pairMoves(moves), [moves]);
  const checked = Boolean(checkSquare && status === 'playing');
  const yourTurn = status === 'playing' && turn === playerColor && !thinking && !promotion;

  useEffect(() => {
    if (status === 'finished') setOverlayOpen(true);
  }, [status]);

  useEffect(() => {
    const el = movesScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [moves.length]);

  const startFresh = useCallback(
    (nextColor?: Color) => {
      setOverlayOpen(false);
      game.newGame(nextColor);
    },
    [game],
  );

  const changeLevel = (next: AiLevel) => {
    game.setLevel(next);
    play('select');
  };

  const statusTitle = (() => {
    if (status === 'finished' && result) return resultHeadline(result, playerColor).title;
    if (promotion) return 'Choose a new piece';
    if (turn === engineColor) return thinking ? 'Engine is thinking' : 'Engine to move';
    if (checked) return 'You are in check';
    return moves.length === 0 ? 'Your move. Take your time.' : 'Your move';
  })();

  const statusNote = (() => {
    if (status === 'finished' && result) return `Game over — ${result.reason.toLowerCase()}. Start another round whenever you like.`;
    if (promotion) return 'Your pawn reached the last rank. Pick a queen, rook, bishop, or knight.';
    if (turn === engineColor) return thinking ? `${levelInfo.name} is weighing the position and will reply in a moment.` : 'The engine will move after a short pause.';
    if (checked) return 'Your king is under attack. Only moves that answer the check are legal.';
    if (selected) return 'Pick a glowing square to move. Tap the piece again to cancel.';
    return 'Select one of your pieces to see every legal move.';
  })();

  const capturedByPlayer = playerColor === 'w' ? material.capturedByWhite : material.capturedByBlack;
  const capturedByEngine = playerColor === 'w' ? material.capturedByBlack : material.capturedByWhite;
  const playerAdvantage = playerColor === 'w' ? Math.max(0, material.diff) : Math.max(0, -material.diff);
  const engineAdvantage = playerColor === 'w' ? Math.max(0, -material.diff) : Math.max(0, material.diff);
  const balanceLabel = material.diff === 0 ? 'Level' : `${material.diff > 0 ? 'White' : 'Black'} +${Math.abs(material.diff)}`;

  return (
    <GlassScene className="game-scene" backdrop="aurora" colors={theme.aurora} dim={0.26}>
      <div className="game-page">
        <header {...GLASS} className="game-nav glass-pane">
          <button type="button" className="icon-button nav-back" onClick={onExit} aria-label="Back to lobby">
            <ChevronLeft size={20} />
          </button>
          <span className="game-nav-brand"><Logo compact /></span>
          <div className="game-nav-title">
            <strong>Engine duel</strong>
            <span>{levelInfo.name} · {levelInfo.rating}</span>
          </div>
          <div className="game-nav-tools">
            <ThemePicker theme={theme} onChange={onChangeTheme} />
            <span className="nav-divider" aria-hidden="true" />
            <SoundButton enabled={soundOn} onToggle={onToggleSound} />
          </div>
        </header>

        <main className="game-layout">
        <section className="board-column" aria-label="Chess board">
          <div className="board-area">
            <PlayerBar
              name={`Aurelia ${levelInfo.name}`}
              color={engineColor}
              isEngine
              captured={capturedByEngine}
              advantage={engineAdvantage}
              active={status === 'playing' && turn === engineColor}
              thinking={thinking}
            />
            <div className="board-stage">
              <EvalBar diff={material.diff} orientation={playerColor} />
              <div className="board-shell">
                <Board
                  fen={fen}
                  orientation={playerColor}
                  selected={selected}
                  targets={targets}
                  lastMove={lastMove}
                  checkSquare={checkSquare}
                  interactive={yourTurn}
                  onSquareClick={game.handleSquareClick}
                />
              </div>
            </div>
            <PlayerBar
              name="You"
              color={playerColor}
              isYou
              captured={capturedByPlayer}
              advantage={playerAdvantage}
              active={yourTurn}
              thinking={false}
            />
          </div>
        </section>

        <aside className="side-panel">
          <section {...GLASS} className={`panel glass-pane status-panel ${status === 'finished' ? 'is-finished' : ''}`}>
            <div className="status-head">
              <span className={`status-orb ${status === 'finished' ? 'is-finished' : thinking ? 'is-thinking' : checked ? 'is-check' : 'is-live'}`}>
                <span />
              </span>
              <div>
                <span className="panel-kicker">Status</span>
                <h2 className="status-title" aria-live="polite">{statusTitle}</h2>
              </div>
            </div>
            <p className="status-note">{statusNote}</p>
            {status === 'finished' && result ? (
              <div className="status-actions">
                <button type="button" className="btn btn-solid" onClick={() => startFresh()}>
                  <RotateCcw size={16} /> Play again
                </button>
                <button type="button" className="btn btn-quiet" onClick={onExit}>Lobby</button>
                {!overlayOpen && (
                  <button type="button" className="text-link" onClick={() => setOverlayOpen(true)}>
                    Show result
                  </button>
                )}
              </div>
            ) : (
              <div className="balance-line">
                <span className="panel-kicker">Balance</span>
                <strong>{balanceLabel}</strong>
                <span className="balance-track"><span style={{ width: `${Math.max(6, Math.min(94, 50 + material.diff * 6))}%` }} /></span>
              </div>
            )}
          </section>

          <section {...GLASS} className="panel glass-pane engine-panel">
            <div className="panel-heading">
              <div>
                <span className="panel-kicker">Opponent</span>
                <h3>Engine strength</h3>
              </div>
              <span className="engine-badge">Local AI</span>
            </div>
            <div className="level-grid" role="group" aria-label="Engine strength">
              {AI_LEVELS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className={`level-option ${item.id === level ? 'is-active' : ''}`}
                  onClick={() => changeLevel(item.id)}
                  aria-pressed={item.id === level}
                >
                  <span className="level-option-bars" aria-hidden="true">
                    {[1, 2, 3, 4].map((bar) => (
                      <i key={bar} className={bar <= item.id ? 'is-on' : ''} />
                    ))}
                  </span>
                  <strong>{item.name}</strong>
                  <small>{item.rating}</small>
                </button>
              ))}
            </div>
            <p className="level-blurb">{levelInfo.blurb}</p>

            <div className="side-divider" />

            <div className="panel-heading">
              <div>
                <span className="panel-kicker">Your seat</span>
                <h3>Play as</h3>
              </div>
              <button type="button" className="btn btn-quiet btn-small" onClick={() => startFresh()}>
                <RotateCcw size={14} /> New game
              </button>
            </div>
            <div className="side-toggle" role="group" aria-label="Choose your side">
              {(['w', 'b'] as Color[]).map((color) => (
                <button
                  key={color}
                  type="button"
                  className={`side-toggle-btn ${playerColor === color ? 'is-active' : ''}`}
                  onClick={() => {
                    if (playerColor === color) return;
                    startFresh(color);
                  }}
                  aria-pressed={playerColor === color}
                >
                  <span className={`side-swatch is-${color}`} aria-hidden="true" />
                  {color === 'w' ? 'White' : 'Black'}
                </button>
              ))}
            </div>
            <p className="side-hint">Switching sides starts a fresh game. As Black, the engine opens.</p>
          </section>

          <section {...GLASS} className="panel glass-pane moves-panel">
            <div className="panel-heading">
              <div>
                <span className="panel-kicker">Notation</span>
                <h3>Move record</h3>
              </div>
              <span className="move-count">{moves.length} {moves.length === 1 ? 'move' : 'moves'}</span>
            </div>
            <div className="moves-scroll" ref={movesScrollRef}>
              {pairs.length === 0 ? (
                <div className="moves-empty">
                  <span className="moves-empty-glyph" aria-hidden="true">{'\u265F'}</span>
                  <p>No moves yet. White opens the game.</p>
                </div>
              ) : (
                <table className="moves-table">
                  <tbody>
                    {pairs.map((pair) => (
                      <tr key={pair.number} className={pair.number === pairs.length ? 'is-latest' : ''}>
                        <td className="move-number">{pair.number}.</td>
                        <td className="move-white">{pair.white?.san ?? ''}</td>
                        <td className="move-black">{pair.black?.san ?? ''}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </section>
        </aside>
      </main>

      <PromotionModal open={Boolean(promotion)} color={playerColor} onPick={game.completePromotion} onCancel={game.cancelPromotion} />
      <Modal
        open={setupOpen}
        onClose={() => setSetupOpen(false)}
        className="setup-modal"
        labelledBy="setup-title"
        showClose
      >
        <span className="panel-kicker">Engine duel</span>
        <h2 id="setup-title">Choose difficulty</h2>
        <p className="modal-copy">Pick how hard the engine plays and your starting color.</p>
        <div className="level-grid setup-level-grid" role="group" aria-label="Choose difficulty">
          {AI_LEVELS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`level-option ${item.id === pendingLevel ? 'is-active' : ''}`}
              onClick={() => {
                setPendingLevel(item.id);
                play('select');
              }}
              aria-pressed={item.id === pendingLevel}
            >
              <span className="level-option-bars" aria-hidden="true">
                {[1, 2, 3, 4].map((bar) => (
                  <i key={bar} className={bar <= item.id ? 'is-on' : ''} />
                ))}
              </span>
              <strong>{item.name}</strong>
              <small>{item.rating}</small>
            </button>
          ))}
        </div>
        <div className="side-toggle setup-side-toggle" role="group" aria-label="Choose your color">
          {(['w', 'b'] as Color[]).map((c) => (
            <button
              key={c}
              type="button"
              className={`side-toggle-btn ${pendingColor === c ? 'is-active' : ''}`}
              onClick={() => setPendingColor(c)}
              aria-pressed={pendingColor === c}
            >
              <span className={`side-swatch is-${c}`} aria-hidden="true" />
              {c === 'w' ? 'White' : 'Black'}
            </button>
          ))}
        </div>
        <div className="result-actions">
          <button
            type="button"
            className="btn btn-solid"
            onClick={() => {
              game.setLevel(pendingLevel);
              setSetupOpen(false);
              if (pendingColor !== playerColor || moves.length > 0) {
                game.newGame(pendingColor);
              }
            }}
          >
            Start match
          </button>
          <button type="button" className="btn btn-quiet" onClick={onExit}>
            Lobby
          </button>
        </div>
      </Modal>
      {status === 'finished' && result && (
        <ResultOverlay
          open={overlayOpen}
          result={result}
          perspective={playerColor}
          onRematch={() => startFresh()}
          rematchLabel="Play again"
          rematchNote={`${levelInfo.name} at ${levelInfo.rating} is ready for another round.`}
          onExit={onExit}
          onReview={() => setOverlayOpen(false)}
        />
      )}
      </div>
    </GlassScene>
  );
}

