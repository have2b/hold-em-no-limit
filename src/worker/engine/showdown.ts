import pokersolver, { type SolvedHand } from 'pokersolver';
import type { Card } from './deck';
import type { HandResult, HandState, PotResult } from './hand';
import { buildPots } from './pots';
import { clockwiseFrom } from './seats';

const { Hand } = pokersolver;

/** Split `amount` between `seats`; odd chips go one at a time starting left of the button. */
export function splitPot(
	amount: number,
	seats: number[],
	buttonSeat: number
): { seat: number; amount: number }[] {
	const order = clockwiseFrom(
		seats.map((seat) => ({ seat })),
		buttonSeat
	).map((s) => s.seat);
	const share = Math.floor(amount / order.length);
	let odd = amount - share * order.length;
	return order.map((seat) => ({ seat, amount: share + (odd-- > 0 ? 1 : 0) }));
}

export function solve(hole: Card[], board: Card[]): SolvedHand {
	return Hand.solve([...hole, ...board]);
}

/** Every pot is awarded to the best hand(s) among its eligible players. */
export function showdown(h: HandState): HandResult {
	const contenders = h.players.filter((p) => !p.folded);
	const solved = new Map(contenders.map((p) => [p.seat, solve(p.hole, h.board)]));

	const pots: PotResult[] = buildPots(
		h.players.map((p) => ({ seat: p.seat, committed: p.committedTotal, folded: p.folded }))
	).map((pot) => {
		const hands = pot.eligible.map((seat) => solved.get(seat)!);
		const best = new Set(Hand.winners(hands));
		const winners = pot.eligible.filter((seat) => best.has(solved.get(seat)!));
		return { ...pot, winners: splitPot(pot.amount, winners, h.buttonSeat) };
	});

	// Reveal order: last aggressor first, else first live player left of the button.
	const first = h.lastAggressor ?? h.buttonSeat;
	const order = contenders.find((p) => p.seat === first)
		? [
				first,
				...clockwiseFrom(contenders, first)
					.map((p) => p.seat)
					.filter((s) => s !== first)
			]
		: clockwiseFrom(contenders, h.buttonSeat).map((p) => p.seat);

	return {
		pots,
		shown: order.map((seat) => {
			const p = contenders.find((c) => c.seat === seat)!;
			return { seat, cards: p.hole.slice(), handName: solved.get(seat)!.descr };
		})
	};
}
