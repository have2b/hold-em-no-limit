# No-Limit Hold'em for Friends

Play-chips-only Texas Hold'em for 2–9 friends. Cloudflare Workers + Durable Objects (WebSocket Hibernation), Svelte 5 SPA.

## Features

- Create a room, share the secret link, join with a nickname, sit at one of 9 seats.
- Full No-Limit Hold'em: blinds, min-raise, all-ins, side pots, split pots, odd chips.
- Reconnect to the same seat (token in `localStorage`), turn timer with auto-check/fold, sit-out.
- Host: settings, pause/resume, kick.
- Chat, hand history (last 100 hands, only shown cards), sounds (mute toggle), animations
  (respect `prefers-reduced-motion`), portrait phone layout.

## Develop

```sh
bun install
bun run dev:worker   # builds the SPA, runs Worker + Durable Object on :8787
bun run dev          # Vite on :5173 with HMR, proxies /ws to :8787
```

## Commands

| Command              | What it does                                         |
| -------------------- | ---------------------------------------------------- |
| `bun run test`       | Vitest (engine tests in `test/`)                     |
| `bun run check`      | `svelte-check` + `tsc` for worker and tests          |
| `bun run lint`       | Prettier + ESLint                                    |
| `bun run deploy`     | `vite build && wrangler deploy`                      |
| `bun run cf-typegen` | Regenerate `Env` + runtime types after config change |

Deploy needs `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` in the environment (or `wrangler login`).

## Layout

- `src/worker/index.ts` — fetch handler: `/ws/:roomId` → `Table` Durable Object, everything else → static assets
- `src/worker/table.ts` — `Table` Durable Object
- `src/worker/engine/` — pure poker logic, no Cloudflare imports
- `src/shared/protocol.ts` — client ↔ server message types
- `web/` — Svelte app
- `test/` — Vitest tests
- `plans/` — development plan per phase

## Request budget (Workers Free plan: 100k requests/day)

Every WebSocket message in either direction counts. One accepted intent produces 1 inbound message plus 1 `state` message per connected socket; there are no pings or timer ticks (clients render countdowns from `deadline` + `serverTime`).

Rough cost: 6 players × ~20 state changes per hand ≈ 140 messages/hand, so about **700 hands/day**. Each socket is rate-limited to 5 messages/s (burst 10) to stop floods.

Rooms with no activity for 24 h and nobody connected are deleted by the Durable Object alarm.
