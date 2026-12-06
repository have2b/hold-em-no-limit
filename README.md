# No-Limit Hold'em for Friends

Play-chips-only Texas Hold'em for 2–9 friends. Cloudflare Workers + Durable Objects (WebSocket Hibernation), Svelte 5 SPA.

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
