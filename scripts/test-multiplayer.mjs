import { io } from 'socket.io-client';

const URL = process.env.TEST_URL || 'http://127.0.0.1:3001';
const results = [];
let failed = 0;

function check(name, condition, detail = '') {
  results.push(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failed += 1;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function waitFor(label, condition, timeoutMs = 3000) {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    if (condition()) return true;
    await sleep(25);
  }
  check(`state arrived: ${label}`, false, `timed out after ${timeoutMs}ms`);
  return false;
}

function connect() {
  return new Promise((resolve, reject) => {
    const socket = io(URL, { transports: ['websocket'], forceNew: true, timeout: 5000 });
    const timer = setTimeout(() => reject(new Error('connect timeout')), 6000);
    socket.on('connect', () => {
      clearTimeout(timer);
      resolve(socket);
    });
    socket.on('connect_error', (error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
}

function emit(socket, event, payload) {
  return new Promise((resolve) => socket.emit(event, payload, resolve));
}

const a = await connect();
const b = await connect();
let lastA = null;
let lastB = null;
a.on('room:state', (state) => {
  lastA = state;
});
b.on('room:state', (state) => {
  lastB = state;
});

const created = await emit(a, 'room:create', { name: 'Tester One' });
check('create room returns host seat as White', created.ok && created.state.yourColor === 'w' && created.roomId.length === 6, created.ok ? created.roomId : created.error);
await waitFor('host initial state', () => lastA?.status === 'waiting');

const badJoin = await emit(b, 'room:join', { name: 'Tester Two', roomId: 'ZZZZZZ' });
check('join with unknown code is rejected', !badJoin.ok, badJoin.error);

const joined = await emit(b, 'room:join', { name: 'Tester Two', roomId: created.roomId });
check('second player joins as Black', joined.ok && joined.state.yourColor === 'b' && joined.state.status === 'playing');
await waitFor('playing state for both', () => lastA?.status === 'playing' && lastB?.status === 'playing' && lastA?.players.b?.name === 'Tester Two');

// Clock ticks should arrive while a game is live.
let clockTicks = 0;
const clockListener = (payload) => {
  if (payload?.clocks?.w > 0) clockTicks += 1;
};
a.on('room:clock', clockListener);
await sleep(1300);
a.off('room:clock', clockListener);
check('server broadcasts live clocks', clockTicks >= 1, `${clockTicks} ticks`);

const third = await connect();
const full = await emit(third, 'room:join', { name: 'Third', roomId: created.roomId });
check('third player cannot join a full room', !full.ok, full.error);
third.disconnect();

const wrongTurn = await emit(b, 'room:move', { roomId: created.roomId, from: 'e7', to: 'e5' });
check('Black cannot move on White turn', !wrongTurn.ok, wrongTurn.error);

const illegal = await emit(a, 'room:move', { roomId: created.roomId, from: 'e2', to: 'e5' });
check('illegal White move is rejected', !illegal.ok, illegal.error);

const whiteMove = await emit(a, 'room:move', { roomId: created.roomId, from: 'e2', to: 'e4' });
check('White move e2-e4 is accepted', whiteMove.ok, whiteMove.error);
await waitFor('black sees e2-e4', () => lastB?.lastMove?.to === 'e4' && lastB?.moves?.length === 1 && lastB?.fen?.includes('4P3'));

const blackMove = await emit(b, 'room:move', { roomId: created.roomId, from: 'e7', to: 'e5' });
check('Black move e7-e5 is accepted', blackMove.ok, blackMove.error);
await waitFor('white sees e7-e5', () => lastA?.lastMove?.to === 'e5' && lastA?.moves?.length === 2);

let chatFromA = null;
b.on('room:chat', (msg) => {
  chatFromA = msg;
});
const chatAck = await emit(a, 'room:chat', { text: 'Good luck! 👋🔥' });
check('player can send chat and emoji', chatAck.ok && chatAck.message?.text === 'Good luck! 👋🔥', chatAck.error);
await waitFor('opponent receives chat message', () => chatFromA?.text === 'Good luck! 👋🔥' && chatFromA?.color === 'w');

const offer = await emit(a, 'room:draw-offer', {});
check('White can offer a draw', offer.ok, offer.error);
await waitFor('black sees draw offer', () => lastB?.drawOffer === 'w');
const offerAgain = await emit(a, 'room:draw-offer', {});
check('same player cannot stack a second offer', !offerAgain.ok, offerAgain.error);
const decline = await emit(b, 'room:draw-respond', { accept: false });
check('Black can decline a draw', decline.ok, decline.error);
await waitFor('draw offer cleared', () => lastA?.drawOffer === null && lastA?.status === 'playing');

const offer2 = await emit(b, 'room:draw-offer', {});
check('Black can offer a draw', offer2.ok, offer2.error);
await waitFor('white sees draw offer', () => lastA?.drawOffer === 'b');
const accept = await emit(a, 'room:draw-respond', { accept: true });
check('White can accept a draw', accept.ok, accept.error);
await waitFor('draw ends the game', () => lastA?.status === 'finished' && lastB?.status === 'finished' && lastA?.result?.winner === 'draw' && lastA?.result?.reason === 'Agreement');

const rematchA = await emit(a, 'room:rematch', {});
check('first rematch vote is accepted', rematchA.ok, rematchA.error);
await waitFor('first rematch vote waits', () => lastA?.status === 'finished' && lastA?.rematchVotes?.length === 1);
const rematchB = await emit(b, 'room:rematch', {});
check('second rematch vote is accepted', rematchB.ok, rematchB.error);
await waitFor('rematch restarts with swapped colors', () => lastA?.status === 'playing' && lastB?.status === 'playing' && lastA?.yourColor === 'b' && lastB?.yourColor === 'w' && lastA?.moves?.length === 0);

// After the swap, B is White and A is Black.
const newWhite = await emit(b, 'room:move', { roomId: created.roomId, from: 'd2', to: 'd4' });
check('swapped colors are enforced after rematch', newWhite.ok, newWhite.error);
await waitFor('black sees new white move', () => lastA?.turn === 'b' && lastA?.moves?.length === 1 && lastA?.lastMove?.to === 'd4');

// Reconnect flow: A drops, reconnects, resumes with its token.
a.disconnect();
await waitFor('opponent marked offline', () => lastB?.players?.b?.connected === false);
const a2 = await connect();
a2.on('room:state', (state) => {
  lastA = state;
});
const resume = await emit(a2, 'room:resume', { roomId: created.roomId, token: created.token });
check('disconnected player can resume the same seat', resume.ok && resume.color === 'b', resume.error || '');
await waitFor('resumed state includes the live board', () => lastA?.turn === 'b' && lastA?.moves?.length === 1 && lastA?.yourColor === 'b');
await waitFor('opponent sees player online again', () => lastB?.players?.b?.connected === true);

const resign = await emit(a2, 'room:resign', {});
check('resignation is accepted', resign.ok, resign.error);
await waitFor('resignation awards win to White', () => lastB?.status === 'finished' && lastB?.result?.winner === 'w' && lastB?.result?.reason === 'Resignation');

const afterFinish = await emit(a2, 'room:move', { roomId: created.roomId, from: 'd4', to: 'd5' });
check('moves are rejected after the game ends', !afterFinish.ok, afterFinish.error);

const leave = await emit(b, 'room:leave', {});
check('player can leave the table', leave.ok);
await sleep(100);

const health = await fetch(`${URL}/api/health`).then((response) => response.json());
check('health endpoint responds', health.ok === true, JSON.stringify(health));

console.log(results.join('\n'));
console.log(`\n${results.length - failed}/${results.length} checks passed`);
a2.disconnect();
process.exit(failed ? 1 : 0);
