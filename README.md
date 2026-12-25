# Aurelia — Chess, refracted

A chess.com-style table with a ray-traced Liquid Glass lobby, a local four-level engine, and private real-time rooms. Open a room, share one six-character code (or the invite link), and a friend anywhere in the world can join from their browser. No account, no database, no sign-up.

## What is inside

- **Engine duel** — a home-grown alpha-beta engine with quiescence search, move ordering, piece-square tables, four levels (Novice ~600 to Master ~1950), a short "thinking" pause, color choice, and promotion choices. It runs in a Web Worker, so the board never freezes. It also works offline after the page has loaded.
- **Private rooms** — 6-character codes, host plays White, joiner plays Black, 10+0 rapid clocks, draw offers, resignation, rematch with colors swapped, and automatic seat resume after a refresh or brief disconnect.
- **Server-authoritative online chess** — `chess.js` validates every move, clock and result on the Node server, not in the browser. Room state is in memory: no database to set up.
- **Liquid Glass** — the locally bundled `@zerowing/liquid-glass` Web Component (no CDN) renders the floating nav, hero buttons and hero board card over a GPU aurora backdrop. The engine's WebGL path stays on even on slow connections; there is no network-speed downgrade.
- **Four worlds** — Nebula, Emerald, Royal and Solar. Each changes the aurora, accent colors, board palette and piece contrast. The choice is saved in `localStorage`.
- **Crafted details** — click-to-move with legal-move dots, capture rings, sliding pieces on a stable-identity board, check glow, captured-piece tray, material balance bar, synthesized Web Audio sounds with a mute toggle, result overlay with restrained confetti, keyboard-accessible squares and reduced-motion support.

## Run it locally

Requires **Node 22 LTS or newer** (Vite 8 needs Node 20.19+ / 22.12+).

```bash
npm install
npm run dev
```

- App: http://127.0.0.1:5173
- Table server (auto-started by `npm run dev`): http://127.0.0.1:3001
- Vite proxies `/socket.io` and `/api` to the table server, so one URL is enough.

Test multiplayer on one computer: open http://127.0.0.1:5173 in two browser tabs (or one normal and one private window so they do not share `sessionStorage`). In tab A choose **Create a private room**, copy the code, then in tab B enter the code and choose **Join**.

> Use a private window or a different browser profile for the second player. `sessionStorage` is per tab, but the browser profile shares `localStorage` (only the remembered display name and theme are shared).

### Production-style local run

```bash
npm run build
npm start
```

Open http://127.0.0.1:3001. One Node process serves the built app and the Socket.IO endpoint.

### Test from a phone or another device on the same Wi-Fi

Build first, then expose the server on your LAN interface (Git Bash / macOS / Linux):

```bash
npm run build
HOST=0.0.0.0 npm start
```

Open `http://<your-computer-IP>:3001` on the other device and allow Node through your firewall if asked. For playing across the internet, deploy instead (below). The Vite dev server stays on loopback on purpose.

## Deploy so friends can join from anywhere

Deploy **one Node web service** that runs the Socket.IO server and serves the Vite build. The repo is ready for that with no code changes.

Typical host settings (Render, Railway, Fly.io, Heroku, a VPS, etc.):

| Setting | Value |
| --- | --- |
| Build command | `npm install && npm run build` |
| Start command | `npm start` |
| Environment variables | `HOST=0.0.0.0` and `NODE_VERSION=22.12.0` (or newer) |
| Port | Most hosts inject `PORT` automatically; the server reads it. Locally it defaults to `3001`. |

**Render (manual setup):** create a new **Web Service** from this repository, use the build/start commands above, add `HOST=0.0.0.0`, choose Node 22+, and deploy. WebSocket support is on by default.

**Railway / Heroku-style hosts:** same build and start commands. Add `HOST=0.0.0.0`; make sure WebSockets are allowed (they are by default on Railway). On Heroku the app must bind `0.0.0.0:$PORT`, which `HOST=0.0.0.0` does.

**Fly.io / VPS:** expose the app on port `3001` internally, with `HOST=0.0.0.0` and `internal_port = 3001`, or set `PORT` to the port your proxy expects.

Once deployed, open the public `https://…` URL, create a room, and send the invite link (`https://your-app/?room=CODE`) to your friend. The link pre-fills the code; they only enter a name and press **Join**.

### Hosting notes

- **Rooms are in memory.** A single instance handles many rooms fine. A server restart or new deploy ends games in progress. If you need multiple instances, add the Socket.IO Redis adapter and sticky sessions, and move room state to Redis.
- **Same origin is simplest.** The client connects to its own origin by default. If you host the Socket.IO server on a different domain, set `VITE_SERVER_URL=https://your-table-server.example` at build time; the server already sends permissive CORS headers for Socket.IO.
- **HTTPS** is the normal setup on hosts; invite links then use `https://`. If you host manually behind a reverse proxy, enable WebSocket upgrade for `/socket.io/`.
- **No secrets or database are required.**

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the table server (with watch) and Vite together |
| `npm run build` | Type-checks, then builds the app into `dist/` |
| `npm start` | Serves `dist/` and Socket.IO on one port (`HOST`, `PORT`) |
| `npm run test:multiplayer` | Two-client integration test against a running server (`TEST_URL`, default `http://127.0.0.1:3001`) |

## Multiplayer protocol (short version)

Socket.IO events: `room:create`, `room:join`, `room:resume`, `room:move`, `room:resign`, `room:draw-offer`, `room:draw-respond`, `room:rematch`, `room:leave`. The server broadcasts personalized `room:state` snapshots and `room:clock` ticks. A player gets a private resume token stored in `sessionStorage`; returning with that token restores the same seat and color. Room codes use an unambiguous 32-character alphabet (no `0/O`, `1/I`), six characters long.

## Project map

```
server/index.mjs              Express + Socket.IO table server, authoritative chess and clocks
src/App.tsx                   View routing, theme/sound prefs, session restore
src/components/Home.tsx       Liquid Glass hero, modes, worlds, how-it-works
src/components/AIGame.tsx     Engine duel UI
src/components/OnlineGame.tsx Private room UI, clocks, draw/resign/rematch flows
src/components/Board.tsx      Accessible click-to-move board with sliding piece identities
src/hooks/useAIGame.ts        Local game state and Web Worker orchestration
src/game/engineCore.ts        Evaluation, piece-square tables, move ordering
src/game/engine.worker.ts     Iterative-deepening alpha-beta + quiescence search
src/game/helpers.ts           Results, material, move pairs, clock formatting
src/styles.css                Theme tokens, glass layout, board optics, responsive + motion rules
scripts/test-multiplayer.mjs  Integration test for rooms, clocks, draw, rematch, resume, resign
```

## Good to know

- **Engine** — levels are capped by depth and time (Novice 1 ply with a wide random margin, Club 2 ply, Expert 3 ply, Master up to 4 ply with a 2.6 s think budget). Expect Club to make human-like imperfect choices occasionally.
- **Sound** — generated with the Web Audio API on first gesture. Use the speaker button in the nav to mute.
- **Liquid Glass** — at most four glass panes sit in a scene (hero: nav, two buttons, board card; game header: nav). The pane backgrounds are transparent so the WebGL refraction stays pure; the browser's built-in CSS fallback from the component is used only when WebGL is unavailable.
- **Accessibility** — squares are buttons with piece labels and legal-move announcements; modals close with Escape or a backdrop click; `prefers-reduced-motion` disables animation and the glass component freezes its scene.
