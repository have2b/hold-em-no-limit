import pokersolver, { type SolvedHand } from 'pokersolver';
import type { Card } from './deck';
import type { HandResult, HandState, PotResult } from './hand';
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

/** Best hands among `seats`. */
export function bestSeats(h: HandState, seats: number[]): number[] {
	const solved = seats.map((seat) => ({
		seat,
		hand: solve(h.players.find((p) => p.seat === seat)!.hole, h.board)
	}));
	const winners = new Set(Hand.winners(solved.map((s) => s.hand)));
	return solved.filter((s) => winners.has(s.hand)).map((s) => s.seat);
}

/** Phase 02: one pot with everything in it, contested by everyone who didn't fold. */
export function showdown(h: HandState): HandResult {
	const contenders = h.players.filter((p) => !p.folded);
	const amount = h.players.reduce((sum, p) => sum + p.committedTotal, 0);
	const eligible = contenders.map((p) => p.seat);
	const pot: PotResult = {
		amount,
		eligible,
		winners: splitPot(amount, bestSeats(h, eligible), h.buttonSeat)
	};
	return {
		pots: [pot],
		shown: contenders.map((p) => ({
			seat: p.seat,
			cards: p.hole.slice(),
			handName: solve(p.hole, h.board).descr
		}))
	};
}
