# Phase 03 — All-ins & Side Pots

## Goal

Correct chip distribution in every all-in situation: short all-ins, multiple side pots, split pots, odd chips, and players leaving mid-hand.

## Scope

**In**

- Pot building from `totalCommitted` per player.
- Short all-in raise rules (does not reopen betting).
- Split pots with odd-chip rule.
- Board runout when no more betting is possible.
- Leaving mid-hand.

**Out**

- Timeouts and kick (phase 04 reuses the "leave" path built here).

## Tasks

- [ ] `pots.ts`: `buildPots(players) -> Pot[]` where `Pot = { amount, eligible: seat[] }`.
  - Sort distinct `totalCommitted` levels of all-in players; slice contributions per level.
  - Folded players' chips go into pots but they are never eligible.
  - Merge adjacent pots with identical eligible sets.
- [ ] Short all-in: an all-in raise smaller than the min-raise does **not** reopen action for players who already acted this street; they may only call or fold.
- [ ] Uncalled bet: return the unmatched portion to the bettor before building pots.
- [ ] Runout: when ≤ 1 player can still act, deal the remaining streets with no betting, then showdown.
- [ ] Distribution per pot: winners among eligible; `floor(amount / n)` each; odd chips one by one to winners in seat order starting left of the button.
- [ ] Leaving mid-hand: player is folded immediately; committed chips stay in the pot; if it was their turn, action advances. Seat freed after the hand.
- [ ] Showdown reveal order: last aggressor first, else first active left of button (cosmetic; all eligible hands revealed).
- [ ] UI: show main pot + side pots separately; highlight which pot each winner took.

## Files

- `src/worker/engine/pots.ts`, `showdown.ts`, `actions.ts`
- `web/components/Pots.svelte`
- `test/engine/pots.test.ts`, `test/engine/allin.test.ts`, `test/engine/split.test.ts`

## Tests (required by CLAUDE.md)

- Two players, one all-in for less → one pot, excess returned.
- Three-way all-in with three different stacks → main + 2 side pots, correct eligibility.
- Four-way with a folded contributor → folded chips in pot, not eligible.
- Short stack wins main pot, bigger stack wins side pot.
- Split main pot, side pot to one player.
- Odd chip: 3-way split of an amount not divisible by 3 → extra chips go left of button.
- Short all-in raise doesn't reopen action; full raise does.
- Player disconnects/leaves on their turn → folded, action moves.
- Chip conservation: sum of stacks + pots is constant across every test (helper assertion).

## Done when

- All tests above pass.
- Manual 3-player all-in on deployed app shows correct side pots.

## Risks & notes

- Most bugs here are off-by-one in levels and eligibility. Write the conservation check first and run it in every engine test.
