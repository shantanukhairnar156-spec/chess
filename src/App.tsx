import { useCallback, useEffect, useMemo, useState } from 'react';
import { AIGame } from './components/AIGame';
import { Home } from './components/Home';
import { OnlineGame } from './components/OnlineGame';
import { getTheme, type ThemeId } from './game/themes';
import { emitAck, socket } from './lib/socket';
import { playSound, primeAudio } from './lib/sound';
import type { AckResponse, OnlineSession, RoomState } from './game/types';

type View = 'home' | 'ai' | 'online';

const SESSION_KEY = 'aurelia-online-session';
const THEME_KEY = 'aurelia-theme';
const SOUND_KEY = 'aurelia-sound';

function readSession(): OnlineSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OnlineSession;
    if (!parsed?.roomId || !parsed?.token) return null;
    return parsed;
  } catch {
    return null;
  }
}

function readTheme(): ThemeId {
  try {
    return getTheme(localStorage.getItem(THEME_KEY)).id;
  } catch {
    return 'nebula';
  }
}

function readSound(): boolean {
  try {
    return localStorage.getItem(SOUND_KEY) !== 'off';
  } catch {
    return true;
  }
}

export default function App() {
  const [themeId, setThemeId] = useState<ThemeId>(readTheme);
  const [soundOn, setSoundOn] = useState<boolean>(readSound);
  const [session, setSession] = useState<OnlineSession | null>(readSession);
  const [view, setView] = useState<View>(() => (readSession() ? 'online' : 'home'));
  const [initialRoom, setInitialRoom] = useState<RoomState | null>(null);

  const theme = useMemo(() => getTheme(themeId), [themeId]);
  const initialInviteCode = useMemo(() => {
    try {
      return (new URLSearchParams(window.location.search).get('room') ?? '')
        .toUpperCase()
        .replace(/[^A-Z0-9]/g, '')
        .slice(0, 6);
    } catch {
      return '';
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme.id;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme.metaColor);
    try {
      localStorage.setItem(THEME_KEY, theme.id);
    } catch {
      // Theme still applies for this visit.
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(SOUND_KEY, soundOn ? 'on' : 'off');
    } catch {
      // Not critical.
    }
  }, [soundOn]);

  useEffect(() => {
    const prime = () => primeAudio();
    window.addEventListener('pointerdown', prime, { once: true });
    return () => window.removeEventListener('pointerdown', prime);
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (view !== 'home' && window.location.search) {
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [view]);

  const changeTheme = useCallback((id: ThemeId) => {
    setThemeId(id);
  }, []);

  const toggleSound = useCallback(() => {
    setSoundOn((current) => {
      const next = !current;
      if (next) {
        primeAudio();
        playSound('notify', true);
      }
      return next;
    });
  }, []);

  const createRoom = useCallback(async (name: string) => {
    if (!socket.connected) socket.connect();
    return emitAck<AckResponse>('room:create', { name });
  }, []);

  const joinRoom = useCallback(async (name: string, code: string) => {
    if (!socket.connected) socket.connect();
    return emitAck<AckResponse>('room:join', { name, roomId: code });
  }, []);

  const enterOnline = useCallback((nextSession: OnlineSession, state: RoomState) => {
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(nextSession));
    } catch {
      // Session restore is optional.
    }
    setSession(nextSession);
    setInitialRoom(state);
    setView('online');
  }, []);

  const exitOnline = useCallback(() => {
    if (socket.connected) socket.emit('room:leave', {});
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // Nothing to clear.
    }
    setSession(null);
    setInitialRoom(null);
    setView('home');
  }, []);

  if (view === 'ai') {
    return (
      <AIGame
        theme={theme}
        onChangeTheme={changeTheme}
        soundOn={soundOn}
        onToggleSound={toggleSound}
        onExit={() => setView('home')}
      />
    );
  }

  if (view === 'online' && session) {
    return (
      <OnlineGame
        key={`${session.roomId}-${session.token}`}
        session={session}
        initialState={initialRoom}
        theme={theme}
        onChangeTheme={changeTheme}
        soundOn={soundOn}
        onToggleSound={toggleSound}
        onExit={exitOnline}
      />
    );
  }

  return (
    <Home
      theme={theme}
      onChangeTheme={changeTheme}
      soundOn={soundOn}
      onToggleSound={toggleSound}
      initialCode={initialInviteCode}
      onPlayAI={() => setView('ai')}
      onCreateRoom={createRoom}
      onJoinRoom={joinRoom}
      onEnterOnline={enterOnline}
    />
  );
}
