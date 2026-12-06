# Phase 04 — Resilience, Timeouts & Host Controls

## Goal

Tables survive hibernation and restarts, players reconnect to their seat, slow players time out, and the host can kick and pause. Stay well inside Free plan limits.

## Scope

**In**

- Persist table + hand state with `ctx.storage`.
- Reconnect with `playerToken`.
- Turn timer with Durable Object Alarms.
- Host: kick, pause/resume.
- Request budget review.

**Out**

- Host transfer if host leaves (nice-to-have, add if trivial).

## Tasks

- [ ] Persistence: after every accepted action, write the full `TableState` (it is small) via `ctx.storage.put('state', state)` (KV API on SQLite-backed storage). On constructor, load it inside `ctx.blockConcurrencyWhile`.
- [ ] Deck and hole cards are persisted too (server-only storage; never sent).
- [ ] Hibernation: WebSocket → player mapping via `serializeAttachment` / `deserializeAttachment`; rebuild on wake with `ctx.getWebSockets()`.
- [ ] Reconnect: `join { playerToken }` with a known token → reattach to same player and seat, send fresh `state`. Old socket for the same player is closed.
- [ ] Disconnected player keeps seat; their turns are handled by the timer.
- [ ] Turn timer:
  - On each new `toActSeat`, set `deadline = now + turnSeconds` in state and `ctx.storage.setAlarm(deadline)`.
  - `alarm()`: if the same player is still to act and deadline passed → auto-`check` if legal, else auto-`fold`.
  - Store a `turnId` so stale alarms are ignored.
  - Client renders countdown from `deadline`; no tick messages.
- [ ] Sit-out: after N consecutive timeouts, mark player sitting out (skipped when dealing).
- [ ] Host controls: `kick { playerId }` (uses leave path from phase 03), `pause` / `resume` (pause between hands; mid-hand pause freezes the timer).
- [ ] Budget: count messages per hand (1 intent in + 1 broadcast per player per change). 6 players × ~20 state changes ≈ 140 messages/hand → ~700 hands/day max. Document it; add per-socket rate limit (e.g. 5 msgs/s) for abuse.
- [ ] Clean-up: alarm deletes state for rooms idle > 24 h.

## Files

- `src/worker/table.ts` (storage, alarms, reconnect)
- `src/worker/engine/timeout.ts` (pure: `timeoutAction(state) -> Action`)
- `src/shared/protocol.ts` (`kick`, `pause`, `resume`, `deadline` in view)
- `web/components/TurnTimer.svelte`, `HostMenu.svelte`

## Tests

- `timeoutAction`: check when legal, fold when facing a bet.
- Stale `turnId` alarm → no-op (engine-level test of the guard).
- Kick on turn = fold + advance; kick off turn = folded at next decision.
- Pause blocks new hand start.
- Manual: deploy, start hand, close tab, reopen → same seat & cards. Wait for timeout → auto-fold visible to others.

## Done when

- A redeploy mid-hand doesn't lose the hand.
- Timeouts work while all sockets are hibernated.
- Host kick and pause work from the UI.

## Risks & notes

- Only one alarm per Durable Object: the turn timer and the idle clean-up must share it (store both deadlines, schedule the earlier).
- _(Verify Hibernation API details — `ctx.acceptWebSocket`, `getWebSockets`, `serializeAttachment`, `setWebSocketAutoResponse` — against current docs at implementation time.)_
