# Phase 00 — Foundation

## Goal

Turn the current scaffold into the stack from `CLAUDE.md`: Svelte 5 SPA built by Vite, served as static assets by a single Cloudflare Worker that routes `/ws/:roomId` to a `Table` Durable Object. Lock in the color system. Ship a "hello table" with `wrangler deploy`.

## Current state (why this phase exists)

The repo was generated as a **SvelteKit library** (`@sveltejs/kit`, `adapter-auto`, `svelte-package`, `publint`, `src/routes/*`, `src/app.html`). `CLAUDE.md` says plain SPA, **not** SvelteKit. Converting now is cheap; converting after game code exists is not.

## Scope

**In**

- Remove SvelteKit and library-packaging pieces.
- Vite + Svelte 5 (runes) SPA in `web/`.
- Worker entry, `Table` Durable Object skeleton, `wrangler.jsonc`.
- `src/shared/protocol.ts` with a first message type.
- Vitest split: node project for `test/` (engine), browser project for components (optional).
- Color tokens (CSS variables + Tailwind `@theme`).
- First deploy.

**Out**

- Any game logic (phase 02).
- Rooms/seats (phase 01).

## Tasks

- [ ] Remove deps: `@sveltejs/kit`, `@sveltejs/adapter-auto`, `@sveltejs/package`, `@sveltejs/enhanced-img`, `publint`.
- [ ] Remove `package.json` library fields: `files`, `types`, `svelte`, `exports`, `peerDependencies`, `sideEffects`, `prepack`, `prepare` (`svelte-kit sync`).
- [ ] Delete `src/routes/`, `src/app.html`, `src/app.d.ts`, `src/lib/vitest-examples/`.
- [ ] Create `web/index.html`, `web/main.ts`, `web/App.svelte`, `web/app.css`.
- [ ] `vite.config.ts`: `root: 'web'`, `build.outDir: '../dist'`, plugins `svelte()` (from `@sveltejs/vite-plugin-svelte`) + `tailwindcss()`; keep runes forced on.
- [ ] Add `wrangler` and `@cloudflare/workers-types` (or generated types via `wrangler types`) as dev deps.
- [ ] Dev loop: prefer `@cloudflare/vite-plugin` so `vite dev` runs the Worker + DO in workerd. Fallback: `wrangler dev` on :8787 + Vite proxy for `/ws`. _(Verify current plugin API before wiring — it has changed between versions.)_
- [ ] `src/worker/index.ts`: match `/ws/:roomId`, require `Upgrade: websocket`, forward to `env.TABLE.get(env.TABLE.idFromName(roomId))`; everything else falls through to assets.
- [ ] `src/worker/table.ts`: `Table extends DurableObject`; `fetch` creates `WebSocketPair`, calls `this.ctx.acceptWebSocket(server)`; stub `webSocketMessage` / `webSocketClose`.
- [ ] `src/shared/protocol.ts`: `ClientMsg` / `ServerMsg` discriminated unions on `type`; start with `hello` / `welcome`.
- [ ] `wrangler.jsonc` (below).
- [ ] Color tokens in `web/app.css` (below).
- [ ] Scripts: `dev`, `build`, `deploy` (`vite build && wrangler deploy`), `test` (`vitest`), `check` (`svelte-check` + `tsc`).
- [ ] First `wrangler deploy`; open the `*.workers.dev` URL, see the felt page, connect a WebSocket, get `welcome`.

### Draft `wrangler.jsonc`

```jsonc
{
	"name": "hold-em-no-limit",
	"main": "src/worker/index.ts",
	"compatibility_date": "2026-12-01",
	"assets": {
		"directory": "./dist",
		"not_found_handling": "single-page-application",
		"run_worker_first": ["/ws/*"]
	},
	"durable_objects": {
		"bindings": [{ "name": "TABLE", "class_name": "Table" }]
	},
	"migrations": [{ "tag": "v1", "new_sqlite_classes": ["Table"] }]
}
```

`new_sqlite_classes` is required: the Free plan only allows SQLite-backed Durable Objects. _(Confirm `run_worker_first` array syntax against current Wrangler docs.)_

## Containerization decision

**Decision: do not containerize.**

| Question                         | Answer                                                                                                                                         |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Does Workers deploy use Docker?  | No. `wrangler deploy` bundles TS into JS and uploads it. Code runs in V8 isolates, not containers.                                             |
| What about Cloudflare Containers? | It exists, but targets non-JS workloads and needs the Workers **Paid** plan (verify current pricing). Breaks the "free hosting" rule.          |
| Local dev parity?                | `wrangler dev` / the Cloudflare Vite plugin run the real `workerd` runtime locally, including Durable Objects, SQLite storage and Alarms.       |
| Reproducible toolchain?          | `bun.lock` pins deps. Add `"engines"` + `.nvmrc`/`.bun-version` if needed. Good enough for a friends project.                                   |
| Ever?                            | Only a `.devcontainer` if a contributor's machine can't run Bun/Wrangler. Not part of MVP.                                                     |

A Dockerfile would add a build step and an image nobody deploys. Skip it.

## Color system

Inspired by a real card room: green baize felt under a spotlight, mahogany rail, brass trim, clay chips, ivory cards. No flat grey "SaaS" palette and **no linear gradients**. The only gradient is a radial one on the felt, imitating a lamp over the table.

### Tokens

| Token          | Hex       | Use                                                    |
| -------------- | --------- | ------------------------------------------------------ |
| `--felt-900`   | `#06331F` | Page background, outer felt edge                       |
| `--felt-700`   | `#0B5233` | Felt mid tone                                          |
| `--felt-500`   | `#11734A` | Felt center (radial highlight)                         |
| `--rail-900`   | `#2A170E` | Rail shadow, header, code blocks                       |
| `--rail-700`   | `#4A2A1A` | Mahogany rail, panels, seat plates                     |
| `--brass-400`  | `#C9A24A` | Rail trim, dealer-button ring, focus ring, Bet/Raise   |
| `--cream-100`  | `#F3EBD3` | Primary text                                           |
| `--cream-300`  | `#CFC4A4` | Secondary text                                         |
| `--card-face`  | `#FAF7F0` | Card face, dealer button                               |
| `--suit-red`   | `#C62828` | Hearts, diamonds                                       |
| `--suit-black` | `#141414` | Spades, clubs                                          |
| `--chip-white` | `#ECE8DC` | Chip denomination 1                                    |
| `--chip-red`   | `#B3261E` | Chip 5, Fold button, errors                            |
| `--chip-blue`  | `#1F4E9C` | Chip 10, info                                          |
| `--chip-green` | `#2A7330` | Chip 25, Check/Call button                             |
| `--chip-black` | `#1A1A1A` | Chip 100, All-in button                                |
| `--chip-purple`| `#6A3D9A` | Chip 500                                               |

### Usage rules

- Felt: `radial-gradient(ellipse at 50% 30%, var(--felt-500), var(--felt-700) 55%, var(--felt-900))`.
- Rail and panels: solid `--rail-700`, 1px `--brass-400` border, 3px inset `--rail-900` shadow.
- Buttons map to chips: **Fold** red, **Check/Call** green, **Bet/Raise** brass with `--rail-900` text, **All-in** black with brass ring.
- Active seat (whose turn): brass ring + soft brass glow.
- Cards: `--card-face` background, suit colors above.

### Contrast (WCAG AA ≥ 4.5:1 for normal text, measured)

| Pair                              | Ratio |
| --------------------------------- | ----- |
| `cream-100` on `felt-500`         | 4.93  |
| `cream-100` on `felt-900`         | 11.75 |
| `cream-100` on `rail-700`         | 10.77 |
| `cream-100` on `chip-red`         | 5.49  |
| `cream-100` on `chip-green`       | 4.91  |
| `rail-900` on `brass-400`         | 7.13  |
| `suit-red` on `card-face`         | 5.25  |

Do **not** use `cream-300` on `felt-500` (3.38) or cream text on brass (2.02).

### Wiring in code

```css
/* web/app.css */
@import 'tailwindcss';

@theme {
	--color-felt-900: #06331f;
	--color-felt-700: #0b5233;
	--color-felt-500: #11734a;
	--color-rail-900: #2a170e;
	--color-rail-700: #4a2a1a;
	--color-brass-400: #c9a24a;
	--color-cream-100: #f3ebd3;
	--color-cream-300: #cfc4a4;
	--color-card-face: #faf7f0;
	--color-suit-red: #c62828;
	--color-suit-black: #141414;
	--color-chip-white: #ece8dc;
	--color-chip-red: #b3261e;
	--color-chip-blue: #1f4e9c;
	--color-chip-green: #2a7330;
	--color-chip-black: #1a1a1a;
	--color-chip-purple: #6a3d9a;
}
```

This gives Tailwind utilities like `bg-felt-700`, `text-cream-100`, `ring-brass-400`.

## Files

- `package.json`, `vite.config.ts`, `tsconfig.json`, `wrangler.jsonc` (new)
- `web/index.html`, `web/main.ts`, `web/App.svelte`, `web/app.css`
- `src/worker/index.ts`, `src/worker/table.ts`
- `src/shared/protocol.ts`
- Remove: `src/routes/`, `src/app.html`, `src/app.d.ts`, `src/lib/`

## Tests

- `test/smoke.test.ts` (node env) proves the Vitest setup runs.
- Manual: WebSocket round-trip `hello` → `welcome` locally and on `workers.dev`.

## Done when

- `bun run build` emits `dist/` with no SvelteKit output.
- `bun run deploy` succeeds on the Free plan.
- Deployed page shows the felt background and a working WebSocket echo.
- No `linear-gradient` in `web/`.

## Risks & notes

- Cloudflare tooling moves fast: re-check `@cloudflare/vite-plugin`, `run_worker_first` and `wrangler types` docs at implementation time.
- `tsconfig.json` needs separate type environments: Workers types for `src/worker`, DOM for `web`. Use two tsconfigs or project references if globals clash.
