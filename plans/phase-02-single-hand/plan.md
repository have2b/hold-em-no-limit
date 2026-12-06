# Phase 02 — One Complete Hand

## Goal

Play one full No-Limit Hold'em hand: blinds → preflop → flop → turn → river → showdown, driven by a pure engine. Hidden cards never leak.

## Scope

**In**

- Pure engine in `src/worker/engine/` with `applyAction(state, action) -> { state } | { error }`.
- Secure shuffle, dealing, blinds, betting rounds, min-raise rules, showdown with `pokersolver`.
- Button rotation and next-hand start.
- Per-player views with hole-card redaction.

**Out**

- Side pots and short all-ins (phase 03). In this phase, an all-in that would need a side pot is still accepted, but pot distribution is only correct for the single-pot case; phase 03 replaces it.
- Turn timeouts (phase 04).

## Tasks

- [ ] `deck.ts`: 52 cards as strings `"As"`, `"Td"` (pokersolver format). Fisher–Yates using `crypto.getRandomValues` with rejection sampling (no modulo bias). Never `Math.random`.
- [ ] `HandState`: `deck`, `board`, `holeCards` by seat, `street`, `buttonSeat`, `toActSeat`, `currentBet`, `lastRaiseSize`, per-seat `committedThisStreet`, `totalCommitted`, `folded`, `allIn`, `actedThisStreet`.
- [ ] `startHand(table)`: move button, post blinds. **Heads-up: button posts SB and acts first preflop, last postflop.** 3+ players: SB left of button, BB next, UTG acts first.
- [ ] Actions: `fold`, `check`, `call`, `bet { amount }`, `raise { to }`, `allIn`.
- [ ] Validation:
  - `check` only if `committedThisStreet == currentBet`.
  - `bet` only if `currentBet == 0`; amount ≥ BB (or all-in).
  - `raise to` ≥ `currentBet + lastRaiseSize` (or all-in for less).
  - Amounts are integers; never exceed stack.
- [ ] Street end: everyone active has acted and matched `currentBet` (or is all-in). Deal burn + board cards from server deck.
- [ ] Hand ends early when one player remains → wins pot, no showdown, cards stay hidden.
- [ ] Showdown: `Hand.solve` / `Hand.winners` from `pokersolver`; reveal only hands that reached showdown.
- [ ] `viewFor` adds: own hole cards always; others' only after showdown reveal. Deck never in any view.
- [ ] UI: cards, board, pot, stacks, bet amounts, action bar (Fold / Check / Call / Bet / Raise / All-in) with slider + min/max clamped to legal values sent by server.
- [ ] Server sends `legalActions` for the player to act so the client doesn't duplicate rules.

## Files

- `src/worker/engine/deck.ts`, `hand.ts`, `actions.ts`, `showdown.ts`, `view.ts`
- `src/worker/table.ts` (wire actions → engine → broadcast)
- `web/components/Card.svelte`, `Seat.svelte`, `ActionBar.svelte`, `Board.svelte`
- `test/engine/*.test.ts`

## Tests

- Shuffle: uses `crypto.getRandomValues` (spy), permutation is valid, rough uniformity check on small deck.
- Heads-up blinds and action order, preflop and postflop.
- 3-handed and 9-handed blinds and UTG.
- Min-raise: raise after a raise must be ≥ last raise size; BB option preflop when limped.
- Illegal actions return errors and leave state unchanged (out of turn, check facing bet, bet below min).
- Everyone folds to BB → BB wins, no cards revealed.
- Showdown winner + tie (exact split, even chips).
- `viewFor`: opponent hole cards absent before showdown; deck absent always.

## Done when

- Two to nine players can play hands back to back on the deployed app.
- All engine tests pass; engine imports nothing from Cloudflare.

## Risks & notes

- `pokersolver` is CommonJS without types: add a small `pokersolver.d.ts`. Confirm it bundles under Workers (no Node built-ins).
- Keep all chip math integer. No floats anywhere.
