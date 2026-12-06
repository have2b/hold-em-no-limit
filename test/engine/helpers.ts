import { expect } from 'vitest';
import { join } from '../../src/worker/engine/room';
import { newTable, type Result, type TableState } from '../../src/worker/engine/types';

export function unwrap<T>(res: Result<T>): T {
	if (!res.ok) throw new Error(`expected ok, got ${res.code}: ${res.message}`);
	return res.state;
}

export function expectErr<T>(res: Result<T>, code: string): void {
	expect(res.ok).toBe(false);
	if (!res.ok) expect(res.code).toBe(code);
}

/** Table with players p0..pN-1 joined (p0 is host). */
export function tableWith(names: string[]): TableState {
	let table = newTable();
	names.forEach((nickname, i) => {
		table = unwrap(join(table, { nickname }, { id: `p${i}`, token: `t${i}` })).table;
	});
	return table;
}

// ---------- hand helpers ----------
import { freshDeck, type Card } from '../../src/worker/engine/deck';
import { applyAction, startHand, type Action, type HandState } from '../../src/worker/engine/hand';

/**
 * Deck that deals `holes` (in deal order: left of button first, button last) then the board.
 * Burn cards and the rest are filled with unused cards.
 */
export function stackedDeck(holes: Card[][], board: Card[] = []): Card[] {
	const used = new Set([...holes.flat(), ...board]);
	const rest = freshDeck().filter((c) => !used.has(c));
	const deck: Card[] = [];
	for (let r = 0; r < 2; r++) for (const h of holes) deck.push(h[r] ?? rest.shift()!);
	const b = [...board];
	const take = () => b.shift() ?? rest.shift()!;
	deck.push(rest.shift()!, take(), take(), take()); // burn + flop
	deck.push(rest.shift()!, take()); // burn + turn
	deck.push(rest.shift()!, take()); // burn + river
	return [...deck, ...rest];
}

export function newHand(
	stacks: Record<number, number>,
	opts: {
		holes?: Card[][];
		board?: Card[];
		prevButton?: number | null;
		sb?: number;
		bb?: number;
	} = {}
): HandState {
	const players = Object.entries(stacks).map(([seat, stack]) => ({
		seat: Number(seat),
		playerId: `s${seat}`,
		stack
	}));
	return startHand({
		handNo: 1,
		players,
		prevButton: opts.prevButton ?? null,
		smallBlind: opts.sb ?? 5,
		bigBlind: opts.bb ?? 10,
		deck: stackedDeck(opts.holes ?? [], opts.board ?? [])
	});
}

export function chipsIn(h: HandState): number {
	return h.players.reduce((s, p) => s + p.stack + (h.result ? 0 : p.committedTotal), 0);
}

/** Apply actions for whoever is to act, asserting each is legal and chips are conserved. */
export function play(h: HandState, ...actions: Action[]): HandState {
	const total = chipsIn(h);
	for (const a of actions) {
		if (h.toAct === null) throw new Error(`no one to act for ${a.type}`);
		h = unwrap(applyAction(h, { ...a, seat: h.toAct }));
		expect(chipsIn(h)).toBe(total);
	}
	return h;
}

export const stackOf = (h: HandState, seat: number) =>
	h.players.find((p) => p.seat === seat)!.stack;
