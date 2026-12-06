# Project: Poker Web App for Friends

## Context

- I'm a software engineer building a personal project: a No-Limit Texas Hold'em web app for a small group of friends (2–9 players per table).
- Play chips only. No real money, no deposits/withdrawals, no features tied to real money.
- Priorities: free hosting, simplicity, ship fast. Don't over-engineer.

## Stack (decided — don't suggest changes unless I ask)

- Runtime/hosting: Cloudflare Workers (Free plan) + Durable Objects (SQLite-backed).
- Realtime: WebSockets via the **WebSocket Hibernation API** (`ctx.acceptWebSocket`, `webSocketMessage`, `webSocketClose`) so idle tables don't consume duration.
- Frontend: **Svelte 5 (runes) + Vite**, plain SPA, NOT SvelteKit. Built to static assets and served by the Worker via `assets` in the wrangler config.
- Language: TypeScript (strict) on both server and client.
- Hand evaluation: `pokersolver`.
- Deploy: a single Worker, `wrangler deploy`. Config in `wrangler.jsonc`.

## Repo structure

/src/worker/index.ts — fetch handler: serves assets, routes `/ws/:roomId` to the Durable Object
/src/worker/table.ts — `Table` Durable Object class: all game logic and state for one table
/src/worker/engine/ — pure poker logic (no Cloudflare dependencies), easy to unit test
/src/shared/protocol.ts — client↔server message types (discriminated union on `type`)
/web/ — Svelte app (lobby, table view)
/test/ — Vitest tests for the engine

## Architecture rules

1. **The server is the single source of truth.** Clients only send intents (`join`, `sit`, `fold`, `check`, `call`, `bet`, `raise`, `allIn`, `chat`); the server validates and broadcasts state.
2. **Never leak hidden cards.** Each client receives its own view: its own hole cards + public info. Other players' cards are sent only at showdown. The deck never leaves the server.
3. Shuffle with `crypto.getRandomValues` (Fisher–Yates), never `Math.random`.
4. One room = one Durable Object (`idFromName(roomId)`). Persist table state with `ctx.storage` so it survives hibernation/restarts.
5. Turn timeouts use **Durable Object Alarms**: on timeout, auto-check if legal, otherwise auto-fold.
6. Identity: no accounts. Players join via a link containing a secret roomId + a nickname; the server issues a `playerToken` (stored in localStorage) to reconnect to the same seat.
7. The poker engine is a separate pure state machine: `applyAction(state, action) -> newState | error`. It must correctly handle blinds, heads-up (dealer posts small blind), min-raise, all-ins, side pots, split pots (odd chip), and players leaving mid-hand.
8. Stay within Free plan limits: 100k requests/day (WebSocket messages count). Avoid redundant messages; no chatty ping/heartbeat.

## How to work with me

- New engine logic must come with Vitest tests for edge cases (side pots, multi-way all-ins, split pots).
- If my request conflicts with the rules above (especially hidden-card security), point it out before doing it.
- If a Cloudflare/Svelte API may have changed, say you're unsure instead of guessing.
- Be concise; explain only non-obvious design decisions.

## MVP scope (in order)

1. Create room, join room, take a seat, configurable starting stack.
2. One complete Hold'em hand: preflop → flop → turn → river → showdown.
3. Side pots + all-ins.
4. Reconnect, turn timeouts, host can kick/pause.
5. After MVP: chat, hand history, animations, sound.
