import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Square } from 'chess.js';
import {
  Bot,
  Check,
  ChevronLeft,
  Copy,
  Flag,
  Handshake,
  Link2,
  LoaderCircle,
  LogOut,
  MessageSquare,
  RotateCcw,
  Send,
  ShieldCheck,
  Users,
  WifiOff,
} from 'lucide-react';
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
import { socket } from '../lib/socket';
import { copyText } from '../lib/clipboard';
import { useSound } from '../hooks/useSound';
import {
  START_FEN,
  findCheckSquare,
  materialInfo,
  otherColor,
  pairMoves,
  resultHeadline,
} from '../game/helpers';
import { AI_LEVELS, type AiLevel } from '../game/aiLevels';
import type { ChatMessage, Color, OnlineSession, RoomState, SimpleAck, ThemeId, WorldTheme } from '../game/types';

interface OnlineGameProps {
  session: OnlineSession;
  initialState: RoomState | null;
  theme: WorldTheme;
  onChangeTheme: (id: ThemeId) => void;
  soundOn: boolean;
  onToggleSound: () => void;
  onExit: () => void;
  onSwitchToAI: (level: AiLevel) => void;
}

interface PromotionDraft {
  from: string;
  to: string;
}

export function OnlineGame({
  session,
  initialState,
  theme,
  onChangeTheme,
  soundOn,
  onToggleSound,
  onExit,
  onSwitchToAI,
}: OnlineGameProps) {
  const play = useSound(soundOn);
  const [room, setRoom] = useState<RoomState | null>(initialState);
  const roomRef = useRef<RoomState | null>(initialState);
  const [connected, setConnected] = useState(socket.connected);
  const [fatal, setFatal] = useState('');
  const [toast, setToast] = useState('');
  const [movePending, setMovePending] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [targets, setTargets] = useState<string[]>([]);
  const [promotion, setPromotion] = useState<PromotionDraft | null>(null);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [aiLevel, setAiLevel] = useState<AiLevel>(2);
  const [aiAutopilot, setAiAutopilot] = useState(false);
  const [chatText, setChatText] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>(() => initialState?.messages ?? []);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const aiWorkerRef = useRef<Worker | null>(null);
  const lastMoveCount = useRef(initialState?.moves.length ?? 0);
  const previousStatus = useRef(initialState?.status ?? null);
  const movesScrollRef = useRef<HTMLDivElement>(null);

  const notify = useCallback((message: string) => {
    setToast(message);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(''), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    let active = true;

    const commitState = (state: RoomState) => {
      roomRef.current = state;
      setRoom(state);
      if (state.messages) setMessages(state.messages);
      setMovePending(false);
      setSelected(null);
      setTargets([]);
      setPromotion(null);
    };

    const resume = () => {
      socket.emit(
        'room:resume',
        { roomId: session.roomId, token: session.token },
        (response: { ok: boolean; error?: string; state?: RoomState }) => {
          if (!active) return;
          if (!response?.ok) {
            setFatal(response?.error ?? 'Your seat at this table could not be restored.');
            return;
          }
          if (response.state) {
            lastMoveCount.current = response.state.moves.length;
            commitState(response.state);
          }
        },
      );
    };

    const handleState = (state: RoomState) => {
      if (!active) return;
      setFatal('');
      commitState(state);
    };
    const handleClock = (payload: { clocks: { w: number; b: number } }) => {
      if (!active) return;
      setRoom((previous) => {
        if (!previous) return previous;
        const next = { ...previous, clocks: payload.clocks };
        roomRef.current = next;
        return next;
      });
    };
    const handleConnect = () => {
      if (!active) return;
      setConnected(true);
      resume();
    };
    const handleDisconnect = () => {
      if (!active) return;
      setConnected(false);
    };

    const handleChat = (msg: ChatMessage) => {
      if (!active) return;
      setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
    };

    socket.on('room:state', handleState);
    socket.on('room:clock', handleClock);
    socket.on('room:chat', handleChat);
    socket.on('connect', handleConnect);
    socket.on('disconnect', handleDisconnect);

    setConnected(socket.connected);
    if (!socket.connected) socket.connect();
    else if (!initialState) resume();

    return () => {
      active = false;
      socket.off('room:state', handleState);
      socket.off('room:clock', handleClock);
      socket.off('room:chat', handleChat);
      socket.off('connect', handleConnect);
      socket.off('disconnect', handleDisconnect);
    };
  }, [session.roomId, session.token, initialState]);

  // Sound for each new move that arrives from the server.
  useEffect(() => {
    if (!room) return;
    if (room.moves.length > lastMoveCount.current) {
      const latest = room.moves[room.moves.length - 1];
      const inCheck = new Chess(room.fen).isCheck();
      if (inCheck) play('check');
      else if (latest?.captured) play('capture');
      else play('move');
    }
    lastMoveCount.current = room.moves.length;
  }, [room, play]);

  // Result sound and overlay, once per finish.
  useEffect(() => {
    if (!room) return;
    if (room.status === 'finished' && previousStatus.current !== 'finished') {
      if (room.result?.winner === 'draw') play('draw');
      else if (room.result) play(room.result.winner === room.yourColor ? 'win' : 'lose');
      setOverlayOpen(true);
    }
    if (room.status === 'playing') setOverlayOpen(false);
    previousStatus.current = room.status;
  }, [room, play]);

  useEffect(() => {
    const el = movesScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [room?.moves.length]);

  useEffect(() => {
    const el = chatScrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  useEffect(() => {
    const w = new Worker(new URL('../game/engine.worker.ts', import.meta.url), { type: 'module' });
    aiWorkerRef.current = w;
    return () => {
      w.terminate();
      aiWorkerRef.current = null;
    };
  }, []);

  const fen = room?.fen ?? START_FEN;
  const yourColor: Color = room?.yourColor ?? 'w';
  const opponentColor = otherColor(yourColor);
  const turn = room?.turn ?? 'w';
  const checkSquare = useMemo(() => findCheckSquare(fen), [fen]);
  const material = useMemo(() => materialInfo(fen), [fen]);
  const pairs = useMemo(() => pairMoves(room?.moves ?? []), [room?.moves]);
  const opponent = room?.players[opponentColor] ?? null;
  const you = room?.players[yourColor] ?? null;
  const waiting = room?.status === 'waiting';
  const playing = room?.status === 'playing';
  const finished = room?.status === 'finished';
  const yourTurn = Boolean(room && playing && turn === yourColor && connected && !movePending && !promotion);

  // AI Autopilot: when enabled in multiplayer, let the engine play on your turn.
  useEffect(() => {
    if (!aiAutopilot || !yourTurn || !room) return;
    const worker = aiWorkerRef.current;
    if (!worker) return;
    let cancelled = false;
    const snapshotFen = room.fen;
    const reqId = Date.now();
    const timer = window.setTimeout(() => {
      worker.onmessage = (event: MessageEvent<{ id: number; move?: { from: string; to: string; promotion?: string } }>) => {
        if (cancelled || event.data?.id !== reqId) return;
        const m = event.data?.move;
        if (m) {
          socket.emit(
            'room:move',
            { roomId: room.roomId, from: m.from, to: m.to, promotion: m.promotion },
            (resp: SimpleAck) => {
              if (!resp?.ok) notify(resp?.error ?? 'AI move rejected.');
            },
          );
        }
      };
      worker.postMessage({ id: reqId, fen: snapshotFen, level: aiLevel });
    }, 180);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [aiAutopilot, yourTurn, room, aiLevel]);
  const drawOffer = room?.drawOffer ?? null;
  const opponentOffersDraw = drawOffer === opponentColor;
  const youOfferedDraw = drawOffer === yourColor;
  const yourVote = Boolean(room?.rematchVotes.includes(yourColor));
  const opponentVote = Boolean(room?.rematchVotes.includes(opponentColor));
  const levelName = room ? `Room ${room.roomId}` : `Room ${session.roomId}`;

  const submitMove = useCallback(
    (from: string, to: string, promotionPiece?: 'q' | 'r' | 'b' | 'n') => {
      if (!room) return;
      setMovePending(true);
      setSelected(null);
      setTargets([]);
      setPromotion(null);
      socket.emit(
        'room:move',
        { roomId: room.roomId, from, to, promotion: promotionPiece },
        (response: SimpleAck) => {
          if (!response?.ok) {
            setMovePending(false);
            notify(response?.error ?? 'That move could not be played.');
            play('invalid');
          }
        },
      );
    },
    [room, notify, play],
  );

  const handleSquareClick = (square: string) => {
    if (!room || !yourTurn) return;
    const game = new Chess(room.fen);
    if (selected) {
      if (square === selected) {
        setSelected(null);
        setTargets([]);
        return;
      }
      if (targets.includes(square)) {
        const candidates = game.moves({ square: selected as Square, verbose: true }).filter((move) => move.to === square);
        if (candidates.length === 0) return;
        if (candidates.some((move) => move.promotion)) {
          setPromotion({ from: selected, to: square });
          return;
        }
        submitMove(selected, square);
        return;
      }
    }
    const piece = game.get(square as Square);
    if (piece && piece.color === yourColor) {
      const destinations: string[] = [];
      for (const move of game.moves({ square: square as Square, verbose: true })) {
        if (!destinations.includes(move.to)) destinations.push(move.to);
      }
      setSelected(square);
      setTargets(destinations);
      play('select');
    } else {
      setSelected(null);
      setTargets([]);
    }
  };

  const completePromotion = (piece: 'q' | 'r' | 'b' | 'n') => {
    if (!promotion) return;
    submitMove(promotion.from, promotion.to, piece);
  };

  const copyInvite = async () => {
    if (!room) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${room.roomId}`;
    const copied = await copyText(url);
    notify(copied ? 'Invite link copied. Send it to your opponent.' : 'Copy failed. Share the room code instead.');
    play(copied ? 'notify' : 'invalid');
  };

  const copyCode = async () => {
    if (!room) return;
    const copied = await copyText(room.roomId);
    notify(copied ? 'Room code copied.' : 'Copy failed. Select the code manually.');
    play(copied ? 'notify' : 'invalid');
  };

  const offerDraw = () => {
    if (!room || !playing || drawOffer) return;
    socket.emit('room:draw-offer', {}, (response: SimpleAck) => {
      if (!response?.ok) notify(response?.error ?? 'Could not offer a draw.');
    });
  };

  const answerDraw = (accept: boolean) => {
    socket.emit('room:draw-respond', { accept }, (response: SimpleAck) => {
      if (!response?.ok) notify(response?.error ?? 'Could not answer the draw offer.');
    });
  };

  const resign = () => {
    socket.emit('room:resign', {}, (response: SimpleAck) => {
      if (!response?.ok) notify(response?.error ?? 'Could not resign.');
    });
    setConfirmResign(false);
    setOverlayOpen(false);
  };

  const rematch = () => {
    socket.emit('room:rematch', {}, (response: SimpleAck) => {
      if (!response?.ok) notify(response?.error ?? 'Could not start a rematch.');
    });
    play('select');
  };

  const requestExit = () => {
    if (playing) setConfirmLeave(true);
    else onExit();
  };

  const sendChat = (text: string) => {
    const clean = text.trim();
    if (!clean || !room || !connected) return;
    socket.emit('room:chat', { text: clean }, (resp: SimpleAck) => {
      if (!resp?.ok) notify(resp?.error ?? 'Could not send message.');
    });
  };

  const capturedByYou = yourColor === 'w' ? material.capturedByWhite : material.capturedByBlack;
  const capturedByOpponent = yourColor === 'w' ? material.capturedByBlack : material.capturedByWhite;
  const yourAdvantage = yourColor === 'w' ? Math.max(0, material.diff) : Math.max(0, -material.diff);
  const opponentAdvantage = yourColor === 'w' ? Math.max(0, -material.diff) : Math.max(0, material.diff);
  const statusTitle = (() => {
    if (!room) return 'Connecting to your table';
    if (waiting) return 'Your table is open';
    if (finished && room.result) return resultHeadline(room.result, yourColor).title;
    if (turn === yourColor) return checkSquare ? 'You are in check' : 'Your move';
    return `${opponent?.name ?? 'Your opponent'} is thinking`;
  })();
  const statusNote = (() => {
    if (!room) return 'Finding your seat and syncing the board.';
    if (waiting) return 'Send the code or invite link to a friend. They will take the Black pieces.';
    if (finished && room.result) return `Game over — ${room.result.reason.toLowerCase()}.`;
    if (!connected) return 'The connection dropped. Your seat is held while we reconnect.';
    if (turn === yourColor && checkSquare) return 'Your king is under attack. Only check-answering moves are legal.';
    if (turn === yourColor) return selected ? 'Choose a glowing square to complete the move.' : 'Select a piece to see its legal moves.';
    if (room.drawOffer === yourColor) return 'Draw offered. The next move or reply will answer it.';
    return 'Every move is verified on the server. The clock is running.';
  })();

  return (
    <GlassScene className="game-scene" backdrop="aurora" colors={theme.aurora} dim={0.26}>
      <div className="game-page online-page">
        <header {...GLASS} className="game-nav glass-pane">
          <button type="button" className="icon-button nav-back" onClick={requestExit} aria-label="Leave the table">
            <ChevronLeft size={20} />
          </button>
          <span className="game-nav-brand"><Logo compact /></span>
          <div className="game-nav-title">
            <strong>Private room</strong>
            <span>{levelName}</span>
          </div>
          <div className="game-nav-tools">
            <span className={`connection-pill ${connected ? 'is-online' : 'is-offline'}`}>
              <span />
              {connected ? 'Live' : 'Reconnecting'}
            </span>
            <ThemePicker theme={theme} onChange={onChangeTheme} />
            <span className="nav-divider" aria-hidden="true" />
            <SoundButton enabled={soundOn} onToggle={onToggleSound} />
          </div>
        </header>

        {!room ? (
          <main className="connect-screen">
            <div {...GLASS} className="connect-card glass-pane">
            {fatal ? (
              <>
                <span className="connect-icon"><WifiOff size={24} /></span>
                <h1>This table is closed</h1>
                <p>{fatal}</p>
                <button type="button" className="btn btn-solid" onClick={onExit}>Back to the lobby</button>
              </>
            ) : (
              <>
                <span className="connect-icon is-spinning"><LoaderCircle size={24} /></span>
                <h1>Finding your seat</h1>
                <p>Restoring room {session.roomId} and syncing the board.</p>
                <button type="button" className="btn btn-quiet" onClick={onExit}>Back to the lobby</button>
              </>
            )}
          </div>
        </main>
      ) : (
        <main className="game-layout">
          <section className="board-column" aria-label="Chess board">
            <div className="board-area">
              <PlayerBar
                name={opponent?.name ?? 'Waiting for a challenger'}
                color={opponentColor}
                connected={opponent?.connected ?? false}
                waiting={!opponent}
                captured={capturedByOpponent}
                advantage={opponentAdvantage}
                clockMs={room.clocks[opponentColor]}
                active={playing && turn === opponentColor}
                thinking={playing && turn === opponentColor}
              />
              <div className="board-stage">
                <EvalBar diff={material.diff} orientation={yourColor} />
                <div className="board-shell">
                  <Board
                    fen={fen}
                    orientation={yourColor}
                    selected={selected}
                    targets={targets}
                    lastMove={room.lastMove}
                    checkSquare={checkSquare}
                    interactive={yourTurn}
                    onSquareClick={handleSquareClick}
                  />
                </div>
              </div>
              <PlayerBar
                name={you?.name ?? session.name}
                color={yourColor}
                isYou
                connected={you?.connected ?? connected}
                captured={capturedByYou}
                advantage={yourAdvantage}
                clockMs={room.clocks[yourColor]}
                active={playing && turn === yourColor}
              />
            </div>
            <div className="board-below">
              <span className="board-room-code" title="Room code">
                <span className="room-dot" /> {room.roomId}
              </span>
              <button type="button" className="text-link" onClick={copyInvite}>
                <Link2 size={14} /> Copy invite link
              </button>
            </div>
          </section>

          <aside className="side-panel">
            {waiting ? (
              <section {...GLASS} className="panel glass-pane waiting-panel">
                <span className="panel-kicker">Private table</span>
                <h2>One code. Anywhere.</h2>
                <p className="waiting-copy">
                  Send this code to your opponent. When they join, you take White, they take Black, and the 10 minute clocks begin.
                </p>
                <div className="room-code-display" aria-label={`Room code ${room.roomId}`}>
                  {room.roomId.split('').map((character, index) => (
                    <span key={`${character}-${index}`}>{character}</span>
                  ))}
                </div>
                <div className="share-actions">
                  <button type="button" className="btn btn-solid" onClick={copyInvite}>
                    <Link2 size={16} /> Copy invite link
                  </button>
                  <button type="button" className="btn btn-quiet" onClick={copyCode}>
                    <Copy size={15} /> Copy code
                  </button>
                </div>
                <input
                  type="text"
                  className="text-input invite-url-box"
                  readOnly
                  value={`${window.location.origin}/?room=${room.roomId}`}
                  aria-label="Shareable invite link"
                  onFocus={(e) => e.currentTarget.select()}
                />
                <div className="waiting-status">
                  <span className="waiting-wave" aria-hidden="true"><i /><i /><i /></span>
                  Waiting for a challenger
                </div>
                <div className="side-divider" />
                <div className="room-ai-box">
                  <span className="panel-kicker">No friend online? Play AI</span>
                  <div className="room-ai-levels" role="group" aria-label="AI difficulty">
                    {AI_LEVELS.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`room-ai-chip ${aiLevel === item.id ? 'is-active' : ''}`}
                        onClick={() => setAiLevel(item.id)}
                        aria-pressed={aiLevel === item.id}
                      >
                        <strong>{item.name}</strong>
                        <small>{item.rating}</small>
                      </button>
                    ))}
                  </div>
                  <button type="button" className="btn btn-quiet btn-wide" onClick={() => onSwitchToAI(aiLevel)}>
                    <Bot size={16} /> Play AI ({AI_LEVELS.find((l) => l.id === aiLevel)?.name})
                  </button>
                </div>
                <div className="side-divider" />
                <ul className="waiting-points">
                  <li><ShieldCheck size={15} /> Legal moves are checked on the server.</li>
                  <li><Users size={15} /> Two players only. The room locks when full.</li>
                  <li><RotateCcw size={15} /> Rematches swap colors automatically.</li>
                </ul>
              </section>
            ) : (
              <>
                <section {...GLASS} className={`panel glass-pane status-panel ${finished ? 'is-finished' : ''}`}>
                  <div className="status-head">
                    <span className={`status-orb ${finished ? 'is-finished' : !connected ? 'is-offline' : turn === yourColor ? 'is-live' : 'is-thinking'}`}>
                      <span />
                    </span>
                    <div>
                      <span className="panel-kicker">Status</span>
                      <h2 className="status-title" aria-live="polite">{statusTitle}</h2>
                    </div>
                  </div>
                  <p className="status-note">{statusNote}</p>

                  {!connected && (
                    <div className="inline-alert">
                      <WifiOff size={15} /> Reconnecting. Your clock keeps running.
                    </div>
                  )}

                  {playing && (opponentOffersDraw || youOfferedDraw) && (
                    <div className={`draw-offer ${opponentOffersDraw ? 'is-incoming' : ''}`}>
                      <div className="draw-offer-copy">
                        <Handshake size={17} />
                        <span>{opponentOffersDraw ? 'Your opponent offers a draw.' : 'Draw offer sent.'}</span>
                      </div>
                      {opponentOffersDraw ? (
                        <div className="draw-offer-actions">
                          <button type="button" className="btn btn-small btn-solid" onClick={() => answerDraw(true)}>Accept</button>
                          <button type="button" className="btn btn-small btn-quiet" onClick={() => answerDraw(false)}>Decline</button>
                        </div>
                      ) : (
                        <small>Waiting for their answer.</small>
                      )}
                    </div>
                  )}

                  {playing && (
                    <div className="game-controls">
                      <button
                        type="button"
                        className={`btn btn-small ${aiAutopilot ? 'btn-solid' : 'btn-quiet'}`}
                        onClick={() => {
                          setAiAutopilot((v) => !v);
                          play('select');
                        }}
                        aria-pressed={aiAutopilot}
                      >
                        <Bot size={15} /> {aiAutopilot ? 'AI Playing: ON' : 'AI Autopilot'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-quiet btn-small"
                        onClick={offerDraw}
                        disabled={Boolean(drawOffer) || movePending || !connected}
                      >
                        <Handshake size={15} /> Offer draw
                      </button>
                      <button
                        type="button"
                        className="btn btn-danger btn-small"
                        onClick={() => setConfirmResign(true)}
                        disabled={!connected}
                      >
                        <Flag size={14} /> Resign
                      </button>
                    </div>
                  )}

                  {playing && aiAutopilot && (
                    <div className="room-ai-box autopilot-levels">
                      <div className="room-ai-levels" role="group" aria-label="Autopilot AI difficulty">
                        {AI_LEVELS.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            className={`room-ai-chip ${aiLevel === item.id ? 'is-active' : ''}`}
                            onClick={() => setAiLevel(item.id)}
                            aria-pressed={aiLevel === item.id}
                          >
                            <strong>{item.name}</strong>
                            <small>{item.rating}</small>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {finished && room.result && (
                    <div className="status-actions">
                      <button type="button" className="btn btn-solid" onClick={() => setOverlayOpen(true)}>
                        Show result
                      </button>
                      <button type="button" className="btn btn-quiet" onClick={onExit}>
                        <LogOut size={15} /> Lobby
                      </button>
                    </div>
                  )}

                  <div className="balance-line">
                    <span className="panel-kicker">Material</span>
                    <strong>{material.diff === 0 ? 'Level' : `${material.diff > 0 ? 'White' : 'Black'} +${Math.abs(material.diff)}`}</strong>
                    <span className="balance-track"><span style={{ width: `${Math.max(6, Math.min(94, 50 + material.diff * 6))}%` }} /></span>
                  </div>
                </section>

                <section {...GLASS} className="panel glass-pane share-panel">
                  <div className="panel-heading">
                    <div>
                      <span className="panel-kicker">This table</span>
                      <h3>Invite a rival</h3>
                    </div>
                    <span className="room-mini-code">{room.roomId}</span>
                  </div>
                  <div className="share-actions is-compact">
                    <button type="button" className="btn btn-quiet btn-small" onClick={copyInvite}>
                      <Link2 size={14} /> Invite link
                    </button>
                    <button type="button" className="btn btn-quiet btn-small" onClick={copyCode}>
                      <Copy size={14} /> Copy code
                    </button>
                  </div>
                  <p className="side-hint">This code is private. Once both seats are filled, nobody else can join the table.</p>
                </section>

                <section {...GLASS} className="panel glass-pane chat-panel">
                  <div className="panel-heading">
                    <div>
                      <span className="panel-kicker">Table chat</span>
                      <h3>Messages</h3>
                    </div>
                    <span className="move-count"><MessageSquare size={12} /> {messages.length}</span>
                  </div>
                  <div className="chat-scroll" ref={chatScrollRef}>
                    {messages.length === 0 ? (
                      <p className="chat-empty">Say hello or react with an emoji.</p>
                    ) : (
                      messages.map((m) => (
                        <div key={m.id} className={`chat-msg ${m.color === yourColor ? 'is-self' : ''}`}>
                          <span className="chat-sender">{m.sender}</span>
                          <span className="chat-text">{m.text}</span>
                        </div>
                      ))
                    )}
                  </div>
                  <div className="emoji-bar" role="group" aria-label="Quick emoji">
                    {['👋', '👏', '🔥', '😮', '😂', '🤝', '♟️', '👑'].map((emoji) => (
                      <button
                        key={emoji}
                        type="button"
                        className="emoji-btn"
                        onClick={() => sendChat(emoji)}
                        disabled={!connected}
                        aria-label={`Send ${emoji}`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                  <form
                    className="chat-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!chatText.trim()) return;
                      sendChat(chatText);
                      setChatText('');
                    }}
                  >
                    <input
                      className="text-input chat-input"
                      value={chatText}
                      onChange={(e) => setChatText(e.target.value.slice(0, 240))}
                      placeholder="Message opponent…"
                      maxLength={240}
                      disabled={!connected}
                    />
                    <button type="submit" className="icon-button chat-send" disabled={!connected || !chatText.trim()} aria-label="Send message">
                      <Send size={15} />
                    </button>
                  </form>
                </section>

                <section {...GLASS} className="panel glass-pane moves-panel">
                  <div className="panel-heading">
                    <div>
                      <span className="panel-kicker">Notation</span>
                      <h3>Move record</h3>
                    </div>
                    <span className="move-count">{room.moves.length} {room.moves.length === 1 ? 'move' : 'moves'}</span>
                  </div>
                  <div className="moves-scroll" ref={movesScrollRef}>
                    {pairs.length === 0 ? (
                      <div className="moves-empty">
                        <span className="moves-empty-glyph" aria-hidden="true">{'\u265F'}</span>
                        <p>{waiting ? 'The board waits for both players.' : 'White opens the game.'}</p>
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
              </>
            )}
          </aside>
        </main>
      )}

      {toast && <div className="toast" role="status"><Check size={15} /> {toast}</div>}

      <PromotionModal
        open={Boolean(promotion)}
        color={yourColor}
        onPick={completePromotion}
        onCancel={() => {
          setPromotion(null);
          setSelected(null);
          setTargets([]);
        }}
      />

      {finished && room?.result && (
        <ResultOverlay
          open={overlayOpen}
          result={room.result}
          perspective={yourColor}
          onRematch={rematch}
          rematchLabel={yourVote ? 'Waiting for opponent…' : opponentVote ? 'Accept rematch' : 'Rematch'}
          rematchDisabled={yourVote}
          rematchNote={
            yourVote
              ? 'Your rematch request is sent. Colors swap when they accept.'
              : opponentVote
                ? 'Your opponent wants another game. Accept to swap colors.'
                : 'A rematch starts a fresh 10 minute game with colors swapped.'
          }
          onExit={onExit}
          onReview={() => setOverlayOpen(false)}
        />
      )}

      <Modal
        open={confirmResign}
        onClose={() => setConfirmResign(false)}
        className="confirm-modal"
        labelledBy="resign-title"
        showClose
      >
        <span className="panel-kicker">Are you sure?</span>
        <h2 id="resign-title">Resign this game?</h2>
        <p className="modal-copy">Your opponent takes the win. The room closes when you leave.</p>
        <div className="result-actions">
          <button type="button" className="btn btn-danger" onClick={resign}>
            <Flag size={15} /> Resign
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => setConfirmResign(false)}>Keep playing</button>
        </div>
      </Modal>

      <Modal
        open={confirmLeave}
        onClose={() => setConfirmLeave(false)}
        className="confirm-modal"
        labelledBy="leave-title"
        showClose
      >
        <span className="panel-kicker">Leaving the table</span>
        <h2 id="leave-title">Forfeit and leave?</h2>
        <p className="modal-copy">A game is in progress. Leaving now counts as a resignation and gives your opponent the win.</p>
        <div className="result-actions">
          <button type="button" className="btn btn-danger" onClick={onExit}>
            <LogOut size={15} /> Leave and forfeit
          </button>
          <button type="button" className="btn btn-quiet" onClick={() => setConfirmLeave(false)}>Stay at the table</button>
        </div>
      </Modal>
      </div>
    </GlassScene>
  );
}
