# Phase 05 — Polish (post-MVP)

## Goal

Make the table feel like a real card room once the MVP is solid: chat, hand history, animations, sound, mobile layout.

## Scope

**In**

- Chat.
- Hand history (last N hands per room).
- Card and chip animations.
- Sound effects with mute.
- Mobile/portrait layout.

**Out**

- Accounts, leaderboards, anything tied to real money.

## Tasks

- [ ] Chat: `chat { text }` intent, max 200 chars, rate limited, last 50 messages kept in state. Rendered as plain text only (no HTML) to avoid XSS.
- [ ] Hand history: on hand end, append a compact record (players, actions, board, shown hands, pot results) to a SQLite table in the DO. Keep last 100. Only include hole cards that were shown at showdown.
- [ ] History UI: side drawer listing hands; replay text log.
- [ ] Animations (Svelte `transition:` / `animate:`): deal cards from the button, chips slide to pot, pot slides to winner. Respect `prefers-reduced-motion`.
- [ ] Sound: deal, check (knock), chip, fold, your-turn alert. Small OGG/MP3 files in `web/public/sounds/`. Mute toggle saved in `localStorage`.
- [ ] Mobile: portrait layout puts the player's seat at the bottom, action bar full width, seats along a vertical oval.
- [ ] Theme details using the phase 00 palette: chip stacks rendered in chip colors by denomination, brass dealer-button ring, felt radial spotlight.

## Files

- `src/shared/protocol.ts` (`chat`, `history`)
- `src/worker/table.ts` (SQLite history table)
- `web/components/Chat.svelte`, `HandHistory.svelte`, `ChipStack.svelte`
- `web/lib/sound.ts`

## Tests

- Chat validation: length, rate limit, text escaped in UI.
- History record never contains unshown hole cards.

## Done when

- Friends play a full session on mobile and desktop with chat, sound and animations.

## Risks & notes

- Chat messages count toward the 100k requests/day budget. Keep the rate limit.
- Sound assets: use self-made or clearly licensed (CC0) files only.
