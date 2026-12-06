import { describe, expect, it } from 'vitest';
import { shuffledDeck } from '../../src/worker/engine/deck';
import {
	applyAction,
	foldPlayer,
	legalActions,
	startHand,
	type Action,
	type HandState
} from '../../src/worker/engine/hand';

// Deterministic PRNG for choosing actions (the deck itself uses crypto).
function rng(seed: number) {
	return () => {
		seed = (seed * 1664525 + 1013904223) >>> 0;
		return seed / 2 ** 32;
	};
}

function randomAction(h: HandState, r: () => number): Action {
	const legal = legalActions(h, h.toAct!)!;
	const options: Action[] = [{ type: 'fold' }];
	if (legal.check) options.push({ type: 'check' }, { type: 'check' });
	if (legal.call) options.push({ type: 'call' }, { type: 'call' });
	if (legal.allIn) options.push({ type: 'allIn' });
	if (legal.raise) {
		const { min, max } = legal.raise;
		const to = min + Math.floor(r() * (max - min + 1));
		options.push(h.currentBet === 0 ? { type: 'bet', amount: to } : { type: 'raise', to });
	}
	return options[Math.floor(r() * options.length)]!;
}

describe('random hands (property test)', () => {
	it('conserve chips, terminate, and never go negative', () => {
		const r = rng(42);
		for (let hand = 0; hand < 3000; hand++) {
			const n = 2 + Math.floor(r() * 8);
			const seats = [...Array(9).keys()].sort(() => r() - 0.5).slice(0, n);
			const players = seats.map((seat) => ({
				seat,
				playerId: `p${seat}`,
				stack: 1 + Math.floor(r() * 400)
			}));
			const total = players.reduce((s, p) => s + p.stack, 0);
			let h = startHand({
				handNo: hand,
				players,
				prevButton: null,
				smallBlind: 1,
				bigBlind: 2,
				deck: shuffledDeck()
			});

			for (let steps = 0; !h.result; steps++) {
				expect(steps).toBeLessThan(500);
				if (r() < 0.02) {
					const leaver = h.players[Math.floor(r() * h.players.length)]!;
					h = foldPlayer(h, leaver.seat);
					continue;
				}
				const res = applyAction(h, { ...randomAction(h, r), seat: h.toAct! });
				if (!res.ok) throw new Error(`legal action rejected: ${res.code}`);
				h = res.state;
				if (!h.result) {
					const inPlay = h.players.reduce((s, p) => s + p.stack + p.committedTotal, 0);
					expect(inPlay).toBe(total);
				}
				for (const p of h.players) expect(p.stack).toBeGreaterThanOrEqual(0);
			}

			const after = h.players.reduce((s, p) => s + p.stack, 0);
			expect(after).toBe(total);
			for (const pot of h.result.pots) {
				expect(pot.winners.reduce((s, w) => s + w.amount, 0)).toBe(pot.amount);
				for (const w of pot.winners) expect(pot.eligible).toContain(w.seat);
				for (const s of pot.eligible)
					expect(h.players.find((p) => p.seat === s)!.folded).toBe(false);
			}
		}
	});
});
