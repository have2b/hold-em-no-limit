# Development Plan — No-Limit Hold'em for Friends

Each phase lives in its own folder with two files:

- `plan.md` — source of truth. Edit this first.
- `plan.html` — the same content styled with the project palette. Open it straight from disk (`file://`), no build needed. Shared styles in [`plan.css`](plan.css).

Overview page: [`index.html`](index.html).

| #   | Phase                                                    | Goal                                                                                     | Status      |
| --- | -------------------------------------------------------- | ---------------------------------------------------------------------------------------- | ----------- |
| 00  | [Foundation](phase-00-foundation/plan.md)                | Replace SvelteKit scaffold with Vite SPA + Worker + Durable Object, palette, first deploy | Done        |
| 01  | [Rooms & seats](phase-01-rooms-and-seats/plan.md)        | Create/join room, nickname, `playerToken`, sit/stand, starting stack                     | Done        |
| 02  | [Single hand](phase-02-single-hand/plan.md)              | Pure engine: preflop → flop → turn → river → showdown                                     | Done        |
| 03  | [All-ins & side pots](phase-03-all-ins-side-pots/plan.md) | Side pots, split pots, odd chip, multi-way all-ins                                       | Not started |
| 04  | [Resilience & host](phase-04-resilience-host/plan.md)    | Persistence, reconnect, turn timeouts (Alarms), kick/pause                               | Not started |
| 05  | [Polish](phase-05-polish/plan.md)                        | Post-MVP: chat, hand history, animations, sound                                          | Not started |

## Key decisions

- **No containerization.** Cloudflare Workers run code in V8 isolates; `wrangler deploy` uploads a JS bundle, not an image. Details in [phase 00](phase-00-foundation/plan.md#containerization-decision).
- **Poker-table palette.** Felt green, mahogany rail, brass trim, chip colors. Radial "spotlight" felt; no linear gradients and no flat grey SaaS look. Tokens in [phase 00](phase-00-foundation/plan.md#color-system).

## Phase template

Every `plan.md` uses these sections: Goal, Scope (in / out), Tasks, Files, Tests, Done when, Risks & notes.
