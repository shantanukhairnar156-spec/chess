import { useMemo, useRef, useState, type CSSProperties, type FormEvent, type MouseEvent as ReactMouseEvent } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  Bot,
  Check,
  Clock3,
  Globe2,
  Link2,
  Palette,
  ShieldCheck,
  Sparkles,
  Swords,
  Users,
  Zap,
} from 'lucide-react';
import { GlassScene } from './GlassScene';
import { Logo } from './Logo';
import { MiniBoard } from './MiniBoard';
import { SoundButton } from './SoundButton';
import { ThemePicker } from './ThemePicker';
import { GLASS } from '../lib/glass';
import { AI_LEVELS } from '../game/aiLevels';
import { THEMES, type ThemeId, type WorldTheme } from '../game/themes';
import type { AckResponse, OnlineSession, RoomState } from '../game/types';

interface HomeProps {
  theme: WorldTheme;
  onChangeTheme: (id: ThemeId) => void;
  soundOn: boolean;
  onToggleSound: () => void;
  initialCode: string;
  onPlayAI: () => void;
  onCreateRoom: (name: string) => Promise<AckResponse>;
  onJoinRoom: (name: string, code: string) => Promise<AckResponse>;
  onEnterOnline: (session: OnlineSession, state: RoomState) => void;
}

const HERO_FEN = 'r1bq1rk1/ppp2ppp/2np1n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQ1RK1 w - - 4 6';
const PREVIEW_FEN = 'r2q1rk1/ppp2ppp/2npbn2/4p3/4P3/2NPBN2/PPP2PPP/R2Q1RK1 w - - 5 8';

const FEATURES = [
  { icon: Bot, label: 'Four engine levels', detail: 'From forgiving to fierce' },
  { icon: Globe2, label: 'Private room codes', detail: 'Share one code, play anywhere' },
  { icon: Clock3, label: '10 minute rapid', detail: 'Real clocks. Real pressure.' },
  { icon: Palette, label: 'Four crafted worlds', detail: 'Each one recolors the board' },
];

const STEPS = [
  { number: '01', title: 'Pick your table', copy: 'Challenge the engine, or open a private room in one click. No account, no email, no noise.' },
  { number: '02', title: 'Share six characters', copy: 'Send the room code or invite link to a friend on any continent. The server seats them as Black.' },
  { number: '03', title: 'Play it out', copy: 'Every move is checked by the server, both clocks tick live, and rematches swap colors fairly.' },
];

export function Home({
  theme,
  onChangeTheme,
  soundOn,
  onToggleSound,
  initialCode,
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
  const [pending, setPending] = useState<'create' | 'join' | null>(null);
  const [error, setError] = useState('');
  const onlineCardRef = useRef<HTMLElement>(null);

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

  const featuredTheme = useMemo(() => theme, [theme]);

  return (
    <div className="home">
      <GlassScene className="hero-scene" backdrop="aurora" colors={theme.aurora} dim={0.2}>
        <nav {...GLASS} className="site-nav glass-pane" aria-label="Main">
          <a className="brand-link" href="#top" aria-label="Aurelia home" onClick={(event) => { event.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }}>
            <Logo />
          </a>
          <div className="nav-links">
            <a href="#modes" onClick={scrollToModes}>Play</a>
            <a href="#worlds" onClick={scrollToWorlds}>Worlds</a>
            <a href="#how" onClick={(event) => { event.preventDefault(); document.getElementById('how')?.scrollIntoView({ behavior: 'smooth' }); }}>How it works</a>
          </div>
          <div className="nav-tools">
            <ThemePicker theme={theme} onChange={onChangeTheme} />
            <span className="nav-divider" aria-hidden="true" />
            <SoundButton enabled={soundOn} onToggle={onToggleSound} />
          </div>
        </nav>

        <div className="hero-inner" id="top">
          <div className="hero-copy">
            <span className="hero-eyebrow">
              <Sparkles size={14} strokeWidth={1.8} />
              Ray-traced chess, distilled
            </span>
            <h1>
              Every move,
              <br />
              <em>beautifully clear.</em>
            </h1>
            <p className="hero-lede">
              A private chess salon for your browser. Duel a four-level engine, or send one code to a friend on the other side of the world and watch the game unfold in real time.
            </p>
            <div className="hero-actions">
              <button {...GLASS} type="button" className="btn btn-hero glass-pane" onClick={onPlayAI}>
                Challenge the engine
                <ArrowRight size={18} strokeWidth={2} />
              </button>
              <a
                {...GLASS}
                href="#modes"
                className="btn btn-hero-ghost glass-pane"
                onClick={(event) => {
                  event.preventDefault();
                  onlineCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  window.setTimeout(() => document.getElementById('player-name')?.focus({ preventScroll: true }), 500);
                }}
              >
                <Users size={17} strokeWidth={1.9} />
                Play with a friend
              </a>
            </div>
            <ul className="hero-assurances">
              <li><Check size={14} /> No sign-up</li>
              <li><Check size={14} /> Works on phone and desktop</li>
              <li><Check size={14} /> Legal moves verified by the server</li>
            </ul>
          </div>

          <div className="hero-visual">
            <span className="float-glyph float-one" aria-hidden="true">{'\u265E'}</span>
            <span className="float-glyph float-two" aria-hidden="true">{'\u265B'}</span>
            <span className="float-glyph float-three" aria-hidden="true">{'\u265D'}</span>
            <div {...GLASS} className="hero-board-card glass-pane">
              <div className="hero-card-head">
                <span className="hero-card-title">The Vienna Game</span>
                <span className="live-badge"><span className="live-dot" /> Live board</span>
              </div>
              <div className="hero-board-frame">
                <MiniBoard fen={HERO_FEN} />
              </div>
              <div className="hero-card-foot">
                <div className="hero-card-players">
                  <span className="mini-avatar is-w">A</span>
                  <span className="mini-vs">vs</span>
                  <span className="mini-avatar is-b">A</span>
                  <span className="hero-card-names">You &amp; Aurelia</span>
                </div>
                <span className="hero-card-eval">+0.3</span>
              </div>
            </div>
            <div className="hero-float-card hero-float-top" aria-hidden="true">
              <span className="hero-float-icon"><Zap size={14} /></span>
              <div>
                <strong>Engine ready</strong>
                <small>Master · 1.2s per move</small>
              </div>
            </div>
            <div className="hero-float-card hero-float-bottom" aria-hidden="true">
              <span className="hero-float-icon"><ShieldCheck size={14} /></span>
              <div>
                <strong>Room K7M2QX</strong>
                <small>Opponent joined · live</small>
              </div>
            </div>
          </div>
        </div>

        <div className="hero-scroll" aria-hidden="true">
          <span>Scroll to choose your table</span>
          <span className="hero-scroll-line" />
        </div>
      </GlassScene>

      <section className="feature-band" aria-label="At a glance">
        {FEATURES.map(({ icon: Icon, label, detail }) => (
          <div className="feature-item" key={label}>
            <span className="feature-icon"><Icon size={18} strokeWidth={1.7} /></span>
            <div>
              <strong>{label}</strong>
              <span>{detail}</span>
            </div>
          </div>
        ))}
      </section>

      <section className="section modes-section" id="modes">
        <div className="section-heading reveal">
          <span className="kicker">Choose your table</span>
          <h2>Two ways to sit down.</h2>
          <p>Solo study or a duel across the planet. Both start in seconds.</p>
        </div>

        <div className="modes-grid">
          <article className="mode-card mode-card-ai reveal">
            <div className="mode-glow mode-glow-ai" aria-hidden="true" />
            <div className="mode-top">
              <span className="mode-icon"><Bot size={24} strokeWidth={1.6} /></span>
              <span className="mode-tag">Solo · No clock</span>
            </div>
            <h3>Engine duel</h3>
            <p className="mode-copy">
              A home-grown chess engine that runs entirely in your browser. Pick a strength, pick a color, and take your time. Every reply arrives with a natural pause.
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
              <button type="button" className="btn btn-solid btn-wide" onClick={onPlayAI}>
                Start a duel
                <ArrowUpRight size={17} />
              </button>
              <span className="mode-footnote">Runs offline. No account needed.</span>
            </div>
          </article>

          <article className="mode-card mode-card-online reveal" ref={onlineCardRef}>
            <div className="mode-glow mode-glow-online" aria-hidden="true" />
            <div className="mode-top">
              <span className="mode-icon"><Swords size={24} strokeWidth={1.6} /></span>
              <span className="mode-tag">Online · 10 min rapid</span>
            </div>
            <h3>Private room</h3>
            <p className="mode-copy">
              Open a table and get a six-character code. Your friend enters it from anywhere, takes the Black pieces, and the clocks start.
            </p>

            <div className="online-form">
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
              <p className="online-security"><ShieldCheck size={14} /> Moves and clocks are checked on the server, not in the browser.</p>
            </div>
          </article>
        </div>
      </section>

      <section className="section worlds-section" id="worlds">
        <div className="worlds-copy">
          <span className="kicker">Four worlds</span>
          <h2>A new atmosphere for every game.</h2>
          <p>
            Change the world and the whole room follows: the aurora behind the glass, the accent light, the board, and the pieces. Your choice is remembered on this device.
          </p>
          <div className="world-options" role="group" aria-label="Choose a world">
            {THEMES.map((item) => {
              const active = item.id === theme.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`world-option ${active ? 'is-active' : ''}`}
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
            <Palette size={15} /> Now wearing <strong>{featuredTheme.name}</strong> — {featuredTheme.tagline.toLowerCase()}
          </p>
        </div>
        <div className="world-stage">
          <div className="world-orbit orbit-one" aria-hidden="true" />
          <div className="world-orbit orbit-two" aria-hidden="true" />
          <div className="world-preview">
            <div className="world-preview-head">
              <span>{theme.name} board</span>
              <span className="world-preview-tag">Live preview</span>
            </div>
            <div className="world-preview-board">
              <MiniBoard fen={PREVIEW_FEN} />
            </div>
            <div className="world-preview-foot">
              <span>Pieces adapt for contrast</span>
              <span className="world-preview-coords">a–h · 1–8</span>
            </div>
          </div>
        </div>
      </section>

      <section className="section how-section" id="how">
        <div className="section-heading reveal">
          <span className="kicker">How it works</span>
          <h2>Three steps to your first move.</h2>
        </div>
        <div className="how-grid">
          {STEPS.map((step) => (
            <article className="how-step" key={step.number}>
              <span className="how-number">{step.number}</span>
              <h3>{step.title}</h3>
              <p>{step.copy}</p>
            </article>
          ))}
        </div>
        <div className="how-cta">
          <div>
            <span className="kicker">Ready when you are</span>
            <h3>The board is set.</h3>
          </div>
          <button type="button" className="btn btn-solid" onClick={onPlayAI}>
            Play the engine now
            <ArrowRight size={17} />
          </button>
        </div>
      </section>

      <footer className="site-footer">
        <div className="footer-brand">
          <Logo compact />
          <p>Crafted for the love of the game. No sign-up. No noise.</p>
        </div>
        <div className="footer-links">
          <button type="button" className="text-link" onClick={onPlayAI}>Play the engine</button>
          <button
            type="button"
            className="text-link"
            onClick={() => {
              onlineCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
              window.setTimeout(() => document.getElementById('player-name')?.focus({ preventScroll: true }), 500);
            }}
          >
            Open a private room
          </button>
          <span className="footer-note"><Sparkles size={13} /> Local play is free forever</span>
        </div>
      </footer>
    </div>
  );
}
