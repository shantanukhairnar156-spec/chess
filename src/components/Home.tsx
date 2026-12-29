import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent as ReactMouseEvent } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  Link2,
  ShieldCheck,
  Swords,
  Users,
} from 'lucide-react';
import { GlassScene } from './GlassScene';
import { Logo } from './Logo';
import { MiniBoard } from './MiniBoard';
import { SoundButton } from './SoundButton';
import { ThemePicker } from './ThemePicker';
import { GLASS } from '../lib/glass';
import { AI_LEVELS, type AiLevel } from '../game/aiLevels';
import { THEMES, type ThemeId, type WorldTheme } from '../game/themes';
import type { AckResponse, OnlineSession, RoomState } from '../game/types';

interface HomeProps {
  theme: WorldTheme;
  onChangeTheme: (id: ThemeId) => void;
  soundOn: boolean;
  onToggleSound: () => void;
  initialCode: string;
  inviteError?: string;
  onPlayAI: (level?: AiLevel) => void;
  onCreateRoom: (name: string) => Promise<AckResponse>;
  onJoinRoom: (name: string, code: string) => Promise<AckResponse>;
  onEnterOnline: (session: OnlineSession, state: RoomState) => void;
}

const HERO_FEN = 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 4 6';
const PREVIEW_FEN = 'r2q1rk1/ppp2ppp/2npbn2/4p3/4P3/2NPBN2/PPP2PPP/R2Q1RK1 w - - 5 8';

const STEPS = [
  { number: '01', title: 'Pick your table', copy: 'Play the local engine or open a private room in one click. No account, no email.' },
  { number: '02', title: 'Share six characters', copy: 'Send the room code or invite link to a friend anywhere. The server seats them as Black.' },
  { number: '03', title: 'Play it out', copy: 'Every move is checked by the server, clocks tick live, and rematches swap colors.' },
];

export function Home({
  theme,
  onChangeTheme,
  soundOn,
  onToggleSound,
  initialCode,
  inviteError = '',
  onPlayAI,
  onCreateRoom,
  onJoinRoom,
  onEnterOnline,
}: HomeProps) {
  const [name, setName] = useState(() => {
    try {
      return localStorage.getItem('aurelia-name') ?? '';
    } catch {
      return '';
    }
  });
  const [code, setCode] = useState(initialCode);
  const [roomAiLevel, setRoomAiLevel] = useState<AiLevel>(2);
  const [pending, setPending] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState(inviteError);
  const onlineCardRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (inviteError) setError(inviteError);
  }, [inviteError]);

  useEffect(() => {
    if (!initialCode) return;
    setCode(initialCode);
    const timer = window.setTimeout(() => {
      onlineCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('player-name')?.focus({ preventScroll: true });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [initialCode]);

  const enterRoom = (session: OnlineSession, state: RoomState) => {
    try {
      localStorage.setItem('aurelia-name', session.name);
    } catch {
      // Private mode can block storage. The game still works.
    }
    onEnterOnline(session, state);
  };

  const handleCreate = async () => {
    if (pending) return;
    setError('');
    setPending('create');
    try {
      const response = await onCreateRoom(name.trim());
      if (!response.ok) {
        setError(response.error);
        return;
      }
      enterRoom({ roomId: response.roomId, token: response.token, name: response.name }, response.state);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not reach the table server.');
    } finally {
      setPending(null);
    }
  };

  const handleJoin = async (event?: FormEvent) => {
    event?.preventDefault();
    if (pending) return;
    const clean = code.toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (clean.length !== 6) {
      setError('Enter the full 6-character room code.');
      onlineCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setError('');
    setPending('join');
    try {
      const response = await onJoinRoom(name.trim(), clean);
      if (!response.ok) {
        setError(response.error);
        return;
      }
      enterRoom({ roomId: response.roomId, token: response.token, name: response.name }, response.state);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not reach the table server.');
    } finally {
      setPending(null);
    }
  };

  const scrollToModes = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    document.getElementById('modes')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const scrollToWorlds = (event: ReactMouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    document.getElementById('worlds')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const focusRoomCard = () => {
    onlineCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => document.getElementById('player-name')?.focus({ preventScroll: true }), 450);
  };

  const featuredTheme = useMemo(() => theme, [theme]);

  return (
    <div className="home">
      <GlassScene className="hero-scene" backdrop="aurora" colors={theme.aurora} dim={0.2}>
        <nav {...GLASS} className="site-nav glass-pane" aria-label="Main">
          <a
            className="brand-link"
            href="#top"
            aria-label="Aurelia home"
            onClick={(event) => {
              event.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            <Logo />
          </a>
          <div className="nav-links">
            <a href="#modes" onClick={scrollToModes}>Play</a>
            <a href="#worlds" onClick={scrollToWorlds}>Worlds</a>
            <a
              href="#how"
              onClick={(event) => {
                event.preventDefault();
                document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' });
              }}
            >
              How it works
            </a>
          </div>
          <div className="nav-tools">
            <ThemePicker theme={theme} onChange={onChangeTheme} />
            <span className="nav-divider" aria-hidden="true" />
            <SoundButton enabled={soundOn} onToggle={onToggleSound} />
          </div>
        </nav>

        <div className="hero-inner" id="top">
          <div className="hero-copy">
            <h1>
              Every move,
              <br />
              <em>beautifully clear.</em>
            </h1>
            <p className="hero-lede">
              A private chess salon for your browser. Duel a four-level engine locally, or send one code to a friend anywhere and play in real time.
            </p>
            <div className="hero-actions">
              <button {...GLASS} type="button" className="btn btn-hero glass-pane" onClick={() => onPlayAI()}>
                Challenge the engine
                <ArrowRight size={18} strokeWidth={2} />
              </button>
              <a
                {...GLASS}
                href="#modes"
                className="btn btn-hero-ghost glass-pane"
                onClick={(event) => {
                  event.preventDefault();
                  focusRoomCard();
                }}
              >
                <Users size={17} strokeWidth={1.9} />
                Play with a friend
              </a>
            </div>
            <ul className="hero-assurances">
              <li><Check size={14} /> No sign-up</li>
              <li><Check size={14} /> Phone &amp; desktop</li>
              <li><Check size={14} /> Server-verified moves</li>
            </ul>
          </div>

          <div className="hero-visual">
            <div {...GLASS} className="hero-board-card glass-pane">
              <div className="hero-card-head">
                <span className="hero-card-title">The Vienna Game</span>
                <span className="hero-card-eval">+0.3</span>
              </div>
              <div className="hero-board-frame">
                <MiniBoard fen={HERO_FEN} />
              </div>
              <div className="hero-card-foot">
                <span className="hero-card-names">White to move · Move 6</span>
                <span className="hero-card-meta">10+0 rapid</span>
              </div>
            </div>
          </div>
        </div>
      </GlassScene>

      <GlassScene className="modes-scene" backdrop="aurora" colors={theme.aurora} dim={0.22}>
        <section className="section modes-section" id="modes">
          <div className="section-heading reveal">
            <span className="kicker">Choose your table</span>
            <h2>Two ways to sit down.</h2>
            <p>Solo study or a duel across the planet. Both start in seconds.</p>
          </div>

          <div className="modes-grid">
            <article {...GLASS} className="mode-card mode-card-ai glass-pane reveal">
              <div className="mode-top">
                <span className="mode-icon"><Bot size={22} strokeWidth={1.6} /></span>
                <span className="mode-tag">Solo · No clock</span>
              </div>
              <h3>Engine duel</h3>
              <p className="mode-copy">
                A home-grown chess engine that runs entirely in your browser. Pick a strength, pick a color, and take your time.
              </p>
              <div className="level-preview" aria-label="Engine levels">
                {AI_LEVELS.map((level, index) => (
                  <div className="level-chip" key={level.id}>
                    <span className="level-bars" aria-hidden="true">
                      {[1, 2, 3, 4].map((bar) => (
                        <i key={bar} className={bar <= index + 1 ? 'is-on' : ''} />
                      ))}
                    </span>
                    <div>
                      <strong>{level.name}</strong>
                      <small>{level.rating}</small>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mode-footer">
                <button type="button" className="btn btn-solid btn-wide" onClick={() => onPlayAI()}>
                  Start a duel
                  <ArrowUpRight size={17} />
                </button>
                <span className="mode-footnote">Runs offline. No account needed.</span>
              </div>
            </article>

            <article {...GLASS} className="mode-card mode-card-online glass-pane reveal" ref={onlineCardRef}>
              <div className="mode-top">
                <span className="mode-icon"><Swords size={22} strokeWidth={1.6} /></span>
                <span className="mode-tag">Online · 10 min rapid</span>
              </div>
              <h3>Private room</h3>
              <p className="mode-copy">
                Open a table and get a six-character code. Your friend joins from anywhere, takes Black, and the clocks start.
              </p>

              <div className="online-form">
                {initialCode && (
                  <p className="invite-banner" role="status">
                    Invited to room <strong>{initialCode}</strong> — enter your name and press <strong>Join</strong>.
                  </p>
                )}
                <label className="field-label" htmlFor="player-name">Your display name <span>optional</span></label>
                <input
                  id="player-name"
                  className="text-input"
                  value={name}
                  onChange={(event) => setName(event.target.value.slice(0, 24))}
                  placeholder="e.g. Maya"
                  maxLength={24}
                  autoComplete="nickname"
                />
                <button type="button" className="btn btn-solid btn-wide" onClick={handleCreate} disabled={pending !== null}>
                  {pending === 'create' ? <span className="btn-spinner" aria-hidden="true" /> : <Link2 size={17} />}
                  {pending === 'create' ? 'Opening your table…' : 'Create a private room'}
                </button>

                <div className="form-divider"><span>or join with a code</span></div>

                <form className="join-row" onSubmit={handleJoin}>
                  <input
                    className="text-input code-input"
                    value={code}
                    onChange={(event) => setCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                    placeholder="ROOM CODE"
                    aria-label="Room code"
                    maxLength={6}
                    autoCapitalize="characters"
                    autoComplete="off"
                    spellCheck={false}
                  />
                  <button type="submit" className="btn btn-outline join-button" disabled={pending !== null}>
                    {pending === 'join' ? <span className="btn-spinner" aria-hidden="true" /> : <ArrowRight size={17} />}
                    {pending === 'join' ? 'Joining…' : 'Join'}
                  </button>
                </form>
                {error && <p className="form-error" role="alert">{error}</p>}

                <div className="form-divider"><span>or play vs AI opponent</span></div>

                <div className="room-ai-box">
                  <div className="room-ai-levels" role="group" aria-label="AI difficulty">
                    {AI_LEVELS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`room-ai-chip ${roomAiLevel === item.id ? 'is-active' : ''}`}
                        onClick={() => setRoomAiLevel(item.id)}
                        aria-pressed={roomAiLevel === item.id}
                      >
                        <strong>{item.name}</strong>
                        <small>{item.rating}</small>
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    className="btn btn-quiet btn-wide"
                    onClick={() => onPlayAI(roomAiLevel)}
                  >
                    <Bot size={16} />
                    Play AI ({AI_LEVELS.find((l) => l.id === roomAiLevel)?.name})
                  </button>
                </div>

                <p className="online-security"><ShieldCheck size={14} /> Moves and clocks are checked on the server.</p>
              </div>
            </article>
          </div>
        </section>
      </GlassScene>

      <GlassScene className="worlds-scene" backdrop="aurora" colors={theme.aurora} dim={0.24}>
        <section className="section worlds-section" id="worlds">
          <div className="worlds-copy">
            <span className="kicker">Four worlds</span>
            <h2>A new atmosphere for every game.</h2>
            <p>
              Switch the world and the whole app shifts: the aurora behind the glass, the accent light, the board, and the pieces.
            </p>
            <div className="world-options" role="group" aria-label="Choose a world">
              {THEMES.map((item) => {
                const active = item.id === theme.id;
                return (
                  <button
                    {...GLASS}
                    key={item.id}
                    type="button"
                    className={`world-option glass-pane ${active ? 'is-active' : ''}`}
                    onClick={() => onChangeTheme(item.id)}
                    aria-pressed={active}
                  >
                    <span
                      className="world-swatch"
                      style={{ '--sw-a': item.swatch[0], '--sw-b': item.swatch[1], '--sw-c': item.swatch[2] } as CSSProperties}
                      aria-hidden="true"
                    />
                    <span className="world-option-copy">
                      <strong>{item.name}</strong>
                      <small>{item.tagline}</small>
                    </span>
                    {active && <span className="world-check"><Check size={14} strokeWidth={2.4} /></span>}
                  </button>
                );
              })}
            </div>
            <p className="world-current">
              Active world: <strong>{featuredTheme.name}</strong> — {featuredTheme.tagline.toLowerCase()}
            </p>
          </div>
          <div className="world-stage">
            <div {...GLASS} className="world-preview glass-pane">
              <div className="world-preview-head">
                <span>{theme.name} board</span>
                <span className="world-preview-coords">a–h · 1–8</span>
              </div>
              <div className="world-preview-board">
                <MiniBoard fen={PREVIEW_FEN} />
              </div>
              <div className="world-preview-foot">
                <span>Pieces adapt for contrast</span>
                <span className="world-preview-coords">{featuredTheme.name}</span>
              </div>
            </div>
          </div>
        </section>
      </GlassScene>

      <GlassScene className="how-scene" backdrop="aurora" colors={theme.aurora} dim={0.28}>
        <section className="section how-section" id="how">
          <div className="section-heading reveal">
            <span className="kicker">How it works</span>
            <h2>Three steps to your first move.</h2>
          </div>
          <div className="how-grid">
            {STEPS.map((step) => (
              <article {...GLASS} className="how-step glass-pane" key={step.number}>
                <span className="how-number">{step.number}</span>
                <h3>{step.title}</h3>
                <p>{step.copy}</p>
              </article>
            ))}
          </div>
          <div {...GLASS} className="how-cta glass-pane">
            <div>
              <span className="kicker">Ready when you are</span>
              <h3>The board is set.</h3>
            </div>
            <button type="button" className="btn btn-solid" onClick={() => onPlayAI()}>
              Play the engine now
              <ArrowRight size={17} />
            </button>
          </div>
        </section>

        <footer {...GLASS} className="site-footer glass-pane">
          <div className="footer-brand">
            <Logo compact />
            <p>No sign-up. No noise.</p>
          </div>
          <div className="footer-links">
            <button type="button" className="text-link" onClick={() => onPlayAI()}>Play the engine</button>
            <button type="button" className="text-link" onClick={focusRoomCard}>Open a private room</button>
          </div>
        </footer>
      </GlassScene>
    </div>
  );
}
