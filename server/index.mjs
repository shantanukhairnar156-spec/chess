import express from 'express';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { existsSync } from 'node:fs';
import { randomInt, randomUUID } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Chess } from 'chess.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const distDir = join(__dirname, '..', 'dist');

const INITIAL_MS = 10 * 60 * 1000;
const TICK_MS = 500;
const EMPTY_ROOM_TTL = 20 * 60 * 1000;
const WAITING_ROOM_TTL = 2 * 60 * 60 * 1000;
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: { origin: true, credentials: true },
  serveClient: false,
});

/** @type {Map<string, any>} */
const rooms = new Map();

const other = (color) => (color === 'w' ? 'b' : 'w');

function cleanName(value) {
  const name = String(value ?? '')
    .replace(/[\u0000-\u001f\u007f<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
  return name || `Guest-${randomInt(1000, 9999)}`;
}

function makeCode() {
  let code = '';
  for (let i = 0; i < 6; i += 1) code += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  return code;
}

function normalizeCode(value) {
  return String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
}

function clampClock(ms) {
  return Math.max(0, Math.round(ms));
}

function currentClocks(room) {
  const clocks = { ...room.clocks };
  if (room.status === 'playing' && room.activeSince != null) {
    const turn = room.chess.turn();
    clocks[turn] = clampClock(room.clocks[turn] - (Date.now() - room.activeSince));
  }
  return clocks;
}

function baseState(room, color) {
  return {
    roomId: room.id,
    fen: room.chess.fen(),
    turn: room.chess.turn(),
    status: room.status,
    result: room.result,
    yourColor: color,
    players: {
      w: room.players.w ? { name: room.players.w.name, connected: room.players.w.connected } : null,
      b: room.players.b ? { name: room.players.b.name, connected: room.players.b.connected } : null,
    },
    lastMove: room.lastMove,
    moves: room.moves,
    clocks: currentClocks(room),
    drawOffer: room.drawOffer,
    rematchVotes: Array.from(room.rematchVotes),
    messages: room.messages ?? [],
  };
}

function broadcastState(room) {
  for (const color of ['w', 'b']) {
    const player = room.players[color];
    if (player?.connected && player.socketId) {
      io.to(player.socketId).emit('room:state', baseState(room, color));
    }
  }
}

function resetClock(room) {
  room.clocks = { w: INITIAL_MS, b: INITIAL_MS };
  room.activeSince = room.status === 'playing' ? Date.now() : null;
}

function finishGame(room, winner, reason) {
  room.status = 'finished';
  room.activeSince = null;
  room.result = { winner, reason };
  room.drawOffer = null;
  room.rematchVotes.clear();
  room.lastActivity = Date.now();
}

function resultAfterMove(room) {
  const game = room.chess;
  if (game.isCheckmate()) {
    finishGame(room, game.turn() === 'w' ? 'b' : 'w', 'Checkmate');
    return true;
  }
  if (game.isStalemate()) {
    finishGame(room, 'draw', 'Stalemate');
    return true;
  }
  if (game.isInsufficientMaterial()) {
    finishGame(room, 'draw', 'Insufficient material');
    return true;
  }
  if (game.isThreefoldRepetition()) {
    finishGame(room, 'draw', 'Threefold repetition');
    return true;
  }
  if (game.isDraw()) {
    finishGame(room, 'draw', 'Draw');
    return true;
  }
  return false;
}

function leaveRoom(socket, forfeit) {
  const roomId = socket.data?.roomId;
  if (!roomId) return null;
  const room = rooms.get(roomId);
  const color = socket.data?.color;
  socket.leave(roomId);
  socket.data = {};
  if (!room || !color) return null;

  const player = room.players[color];
  if (player && player.socketId === socket.id) {
    player.connected = false;
    player.socketId = null;
  }
  room.lastActivity = Date.now();

  if (room.status === 'playing' && forfeit) {
    finishGame(room, other(color), 'Opponent left');
  } else if (room.status === 'waiting') {
    rooms.delete(roomId);
    return room;
  } else if (!room.players.w?.connected && !room.players.b?.connected) {
    rooms.delete(roomId);
    return room;
  }

  if (forfeit) broadcastState(room);
  return room;
}

io.on('connection', (socket) => {
  socket.on('room:create', (payload = {}, ack) => {
    const respond = typeof ack === 'function' ? ack : () => {};
    if (socket.data?.roomId) leaveRoom(socket, false);

    let code = makeCode();
    while (rooms.has(code)) code = makeCode();

    const name = cleanName(payload?.name);
    const token = randomUUID();
    const game = new Chess();
    const room = {
      id: code,
      chess: game,
      status: 'waiting',
      players: {
        w: { name, token, socketId: socket.id, connected: true },
        b: null,
      },
      result: null,
      lastMove: null,
      moves: [],
      clocks: { w: INITIAL_MS, b: INITIAL_MS },
      activeSince: null,
      drawOffer: null,
      rematchVotes: new Set(),
      messages: [],
      createdAt: Date.now(),
      lastActivity: Date.now(),
    };
    rooms.set(code, room);
    socket.join(code);
    socket.data = { roomId: code, color: 'w', token };

    respond({ ok: true, roomId: code, token, name, state: baseState(room, 'w') });
    broadcastState(room);
  });

  socket.on('room:join', (payload = {}, ack) => {
    const respond = typeof ack === 'function' ? ack : () => {};
    const code = normalizeCode(payload?.roomId);
    const room = rooms.get(code);
    if (!room) {
      respond({ ok: false, error: 'No table has that code. Check the code and try again.' });
      return;
    }
    if (room.status === 'finished') {
      respond({ ok: false, error: 'That game is already over. Ask your friend for a new room.' });
      return;
    }
    if (room.players.b) {
      respond({ ok: false, error: 'That table is already full.' });
      return;
    }
    if (socket.data?.roomId) leaveRoom(socket, false);

    const name = cleanName(payload?.name);
    const token = randomUUID();
    room.players.b = { name, token, socketId: socket.id, connected: true };
    room.lastActivity = Date.now();
    room.status = 'playing';
    resetClock(room);
    socket.join(code);
    socket.data = { roomId: code, color: 'b', token };

    respond({ ok: true, roomId: code, token, name, state: baseState(room, 'b') });
    broadcastState(room);
  });

  socket.on('room:resume', (payload = {}, ack) => {
    const respond = typeof ack === 'function' ? ack : () => {};
    const code = normalizeCode(payload?.roomId);
    const token = String(payload?.token ?? '');
    const room = rooms.get(code);
    if (!room) {
      respond({ ok: false, error: 'That table has closed.' });
      return;
    }
    let color = null;
    for (const candidate of ['w', 'b']) {
      if (room.players[candidate]?.token === token) {
        color = candidate;
        break;
      }
    }
    if (!color) {
      respond({ ok: false, error: 'Your seat at this table could not be restored.' });
      return;
    }
    if (socket.data?.roomId && (socket.data.roomId !== code || socket.data.token !== token)) {
      leaveRoom(socket, false);
    }
    const player = room.players[color];
    player.socketId = socket.id;
    player.connected = true;
    room.lastActivity = Date.now();
    socket.join(code);
    socket.data = { roomId: code, color, token };

    respond({ ok: true, color, state: baseState(room, color) });
    broadcastState(room);
  });

  socket.on('room:move', (payload = {}, ack) => {
    const respond = typeof ack === 'function' ? ack : () => {};
    const room = rooms.get(socket.data?.roomId);
    const color = socket.data?.color;
    if (!room || !color) {
      respond({ ok: false, error: 'You are not seated at a table.' });
      return;
    }
    if (room.status !== 'playing') {
      respond({ ok: false, error: 'The game is not in progress.' });
      return;
    }
    if (room.chess.turn() !== color) {
      respond({ ok: false, error: 'It is not your turn.' });
      return;
    }

    const now = Date.now();
    const elapsed = now - (room.activeSince ?? now);
    const remaining = room.clocks[color] - elapsed;
    if (remaining <= 0) {
      room.clocks[color] = 0;
      finishGame(room, other(color), 'Timeout');
      broadcastState(room);
      respond({ ok: false, error: 'Your time ran out.' });
      return;
    }

    const from = String(payload?.from ?? '').toLowerCase();
    const to = String(payload?.to ?? '').toLowerCase();
    const promotionRaw = payload?.promotion ? String(payload.promotion).toLowerCase() : undefined;
    const promotion = promotionRaw && ['q', 'r', 'b', 'n'].includes(promotionRaw) ? promotionRaw : undefined;
    if (!/^[a-h][1-8]$/.test(from) || !/^[a-h][1-8]$/.test(to)) {
      respond({ ok: false, error: 'That move is not valid.' });
      return;
    }

    let move;
    try {
      move = room.chess.move({ from, to, promotion });
    } catch {
      move = null;
    }
    if (!move) {
      respond({ ok: false, error: 'That move is not legal.' });
      return;
    }

    room.clocks[color] = clampClock(remaining);
    room.activeSince = now;
    room.lastMove = { from: move.from, to: move.to };
    room.moves.push({
      san: move.san,
      from: move.from,
      to: move.to,
      color: move.color,
      captured: move.captured ?? null,
    });
    room.drawOffer = null;
    room.lastActivity = now;

    resultAfterMove(room);
    respond({ ok: true });
    broadcastState(room);
  });

  socket.on('room:resign', (_payload, ack) => {
    const respond = typeof ack === 'function' ? ack : () => {};
    const room = rooms.get(socket.data?.roomId);
    const color = socket.data?.color;
    if (!room || !color || room.status !== 'playing') {
      respond({ ok: false, error: 'There is no active game to resign.' });
      return;
    }
    finishGame(room, other(color), 'Resignation');
    respond({ ok: true });
    broadcastState(room);
  });

  socket.on('room:draw-offer', (_payload, ack) => {
    const respond = typeof ack === 'function' ? ack : () => {};
    const room = rooms.get(socket.data?.roomId);
    const color = socket.data?.color;
    if (!room || !color || room.status !== 'playing') {
      respond({ ok: false, error: 'Draw offers are only available during a game.' });
      return;
    }
    if (room.drawOffer) {
      respond({
        ok: false,
        error: room.drawOffer === color ? 'You already offered a draw. Wait for their answer.' : 'Your opponent already offered a draw. Accept or decline it.',
      });
      return;
    }
    room.drawOffer = color;
    room.lastActivity = Date.now();
    respond({ ok: true });
    broadcastState(room);
  });

  socket.on('room:draw-respond', (payload = {}, ack) => {
    const respond = typeof ack === 'function' ? ack : () => {};
    const room = rooms.get(socket.data?.roomId);
    const color = socket.data?.color;
    if (!room || !color || room.status !== 'playing' || !room.drawOffer || room.drawOffer === color) {
      respond({ ok: false, error: 'There is no draw offer to answer.' });
      return;
    }
    if (payload?.accept === true) {
      finishGame(room, 'draw', 'Agreement');
    } else {
      room.drawOffer = null;
    }
    room.lastActivity = Date.now();
    respond({ ok: true });
    broadcastState(room);
  });

  socket.on('room:rematch', (_payload, ack) => {
    const respond = typeof ack === 'function' ? ack : () => {};
    const room = rooms.get(socket.data?.roomId);
    const color = socket.data?.color;
    if (!room || !color || room.status !== 'finished') {
      respond({ ok: false, error: 'A rematch is only available after a finished game.' });
      return;
    }
    if (!room.players.w || !room.players.b) {
      respond({ ok: false, error: 'Both players must be at the table for a rematch.' });
      return;
    }
    room.rematchVotes.add(color);
    room.lastActivity = Date.now();

    if (room.rematchVotes.size === 2) {
      const oldW = room.players.w;
      const oldB = room.players.b;
      room.players = { w: oldB, b: oldW };
      for (const seat of ['w', 'b']) {
        const player = room.players[seat];
        const seatSocket = player.socketId ? io.sockets.sockets.get(player.socketId) : null;
        if (seatSocket) seatSocket.data.color = seat;
      }
      room.chess = new Chess();
      room.status = 'playing';
      room.result = null;
      room.lastMove = null;
      room.moves = [];
      room.drawOffer = null;
      room.rematchVotes.clear();
      room.clocks = { w: INITIAL_MS, b: INITIAL_MS };
      room.activeSince = Date.now();
    }

    respond({ ok: true });
    broadcastState(room);
  });

  socket.on('room:chat', (payload = {}, ack) => {
    const respond = typeof ack === 'function' ? ack : () => {};
    const room = rooms.get(socket.data?.roomId);
    const color = socket.data?.color;
    if (!room || !color) {
      respond({ ok: false, error: 'You are not seated at a table.' });
      return;
    }
    const text = String(payload?.text ?? '')
      .replace(/[\u0000-\u001f\u007f]/g, '')
      .trim()
      .slice(0, 240);
    if (!text) {
      respond({ ok: false, error: 'Message cannot be empty.' });
      return;
    }
    const msg = {
      id: randomUUID(),
      sender: room.players[color]?.name ?? (color === 'w' ? 'White' : 'Black'),
      color,
      text,
      timestamp: Date.now(),
    };
    room.messages.push(msg);
    if (room.messages.length > 100) room.messages.shift();
    room.lastActivity = Date.now();
    respond({ ok: true, message: msg });
    io.to(room.id).emit('room:chat', msg);
  });

  socket.on('room:leave', (_payload, ack) => {
    const respond = typeof ack === 'function' ? ack : () => {};
    leaveRoom(socket, true);
    respond({ ok: true });
  });

  socket.on('disconnect', () => {
    const room = rooms.get(socket.data?.roomId);
    const color = socket.data?.color;
    if (!room || !color) return;
    const player = room.players[color];
    if (player && player.socketId === socket.id) {
      player.connected = false;
      player.socketId = null;
      room.lastActivity = Date.now();
      broadcastState(room);
    }
  });
});

// Authoritative clocks: tick twice a second while a game is live.
setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (room.status !== 'playing' || room.activeSince == null) continue;
    const turn = room.chess.turn();
    const remaining = room.clocks[turn] - (now - room.activeSince);
    if (remaining <= 0) {
      room.clocks[turn] = 0;
      finishGame(room, other(turn), 'Timeout');
      broadcastState(room);
    } else {
      io.to(room.id).emit('room:clock', { clocks: currentClocks(room) });
    }
  }
}, TICK_MS);

// Remove abandoned rooms so memory stays bounded.
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    const anyConnected = ['w', 'b'].some((seat) => room.players[seat]?.connected);
    if (!anyConnected && now - room.lastActivity > EMPTY_ROOM_TTL) {
      rooms.delete(code);
    } else if (room.status === 'waiting' && now - room.createdAt > WAITING_ROOM_TTL) {
      rooms.delete(code);
    }
  }
}, 60_000);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, rooms: rooms.size, uptime: Math.round(process.uptime()) });
});

if (existsSync(distDir)) {
  app.use(express.static(distDir, { index: false, maxAge: '1h' }));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/socket.io') || req.path.startsWith('/api')) {
      next();
      return;
    }
    res.sendFile('index.html', { root: distDir }, (error) => {
      if (error) next(error);
    });
  });
} else {
  app.get('/', (_req, res) => {
    res
      .status(200)
      .type('text/plain')
      .send('Aurelia API is running. Start the Vite dev server with "npm run dev", or run "npm run build" then "npm start".');
  });
}

const port = Number(process.env.PORT) || 3001;
// Local default is loopback. On a host or container, set HOST=0.0.0.0 (see README).
const host = process.env.HOST || '127.0.0.1';

httpServer.listen(port, host, () => {
  console.log(`Aurelia server ready on http://${host}:${port}`);
  console.log(existsSync(distDir) ? 'Serving the built app from /dist.' : 'No /dist build found: API only (use the Vite dev server).');
});
