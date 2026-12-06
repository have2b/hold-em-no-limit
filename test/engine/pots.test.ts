import { describe, expect, it } from 'vitest';
import { buildPots } from '../../src/worker/engine/pots';

const c = (seat: number, committed: number, folded = false) => ({ seat, committed, folded });
const total = (pots: { amount: number }[]) => pots.reduce((s, p) => s + p.amount, 0);

describe('buildPots', () => {
	it('equal contributions → one pot', () => {
		expect(buildPots([c(0, 100), c(1, 100), c(2, 100)])).toEqual([
			{ amount: 300, eligible: [0, 1, 2] }
		]);
	});

	it('three different all-in stacks → main + 2 side pots', () => {
		const pots = buildPots([c(0, 100), c(1, 200), c(2, 300), c(3, 300)]);
		expect(pots).toEqual([
			{ amount: 400, eligible: [0, 1, 2, 3] },
			{ amount: 300, eligible: [1, 2, 3] },
			{ amount: 200, eligible: [2, 3] }
		]);
		expect(total(pots)).toBe(900);
	});

	it('four-way with a folded contributor: chips in, never eligible', () => {
		const pots = buildPots([c(0, 50), c(1, 100, true), c(2, 200), c(3, 200)]);
		expect(pots).toEqual([
			{ amount: 200, eligible: [0, 2, 3] },
			{ amount: 350, eligible: [2, 3] }
		]);
		expect(total(pots)).toBe(550);
	});

	it('merges adjacent pots with the same eligible set', () => {
		// folded player's level creates no live level, so no split there
		expect(buildPots([c(0, 300), c(1, 150, true), c(2, 300)])).toEqual([
			{ amount: 750, eligible: [0, 2] }
		]);
	});

	it('folded chips above every live level go to the last pot', () => {
		expect(buildPots([c(0, 100, true), c(1, 40), c(2, 40)])).toEqual([
			{ amount: 180, eligible: [1, 2] }
		]);
	});
});
