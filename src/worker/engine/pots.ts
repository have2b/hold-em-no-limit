// Pot building from per-player total contributions. Pure and integer-only.

export interface Contribution {
	seat: number;
	committed: number;
	folded: boolean;
}

export interface Pot {
	amount: number;
	/** Seats that can win this pot (never folded players). */
	eligible: number[];
}

/**
 * Slice contributions at each distinct commitment level of the players still in the hand.
 * Folded players' chips go into the pots they reached but they are never eligible.
 * Adjacent pots with the same eligible set are merged.
 */
export function buildPots(contribs: readonly Contribution[]): Pot[] {
	const live = contribs.filter((c) => !c.folded);
	const levels = [...new Set(live.map((c) => c.committed))]
		.filter((l) => l > 0)
		.sort((a, b) => a - b);

	const pots: Pot[] = [];
	let prev = 0;
	for (const level of levels) {
		const amount = contribs.reduce(
			(sum, c) => sum + Math.max(0, Math.min(c.committed, level) - prev),
			0
		);
		const eligible = live.filter((c) => c.committed >= level).map((c) => c.seat);
		const last = pots.at(-1);
		if (last && sameSeats(last.eligible, eligible)) last.amount += amount;
		else if (amount > 0) pots.push({ amount, eligible });
		prev = level;
	}

	// Chips above the highest live level (only possible from folded players) go to the last pot.
	const rest = contribs.reduce((sum, c) => sum + Math.max(0, c.committed - prev), 0);
	if (rest > 0) {
		const last = pots.at(-1);
		if (last) last.amount += rest;
		else pots.push({ amount: rest, eligible: live.map((c) => c.seat) });
	}
	return pots;
}

function sameSeats(a: number[], b: number[]): boolean {
	return a.length === b.length && a.every((s, i) => s === b[i]);
}
