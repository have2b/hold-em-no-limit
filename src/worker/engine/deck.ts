// Cards are pokersolver strings: rank (2-9, T, J, Q, K, A) + suit (s, h, d, c), e.g. "As", "Td".
export type Card = string;

export const RANKS = '23456789TJQKA';
export const SUITS = 'shdc';

export function freshDeck(): Card[] {
	const deck: Card[] = [];
	for (const s of SUITS) for (const r of RANKS) deck.push(r + s);
	return deck;
}

/** Uniform random integer in [0, n) from crypto.getRandomValues, with rejection sampling (no modulo bias). */
export function randomInt(n: number): number {
	if (!Number.isInteger(n) || n <= 0 || n > 2 ** 32) throw new RangeError('bad range');
	const limit = 2 ** 32 - (2 ** 32 % n);
	const buf = new Uint32Array(1);
	for (;;) {
		crypto.getRandomValues(buf);
		const x = buf[0]!;
		if (x < limit) return x % n;
	}
}

/** Fisher–Yates shuffle (returns a new array). Never uses Math.random. */
export function shuffle<T>(items: readonly T[]): T[] {
	const a = items.slice();
	for (let i = a.length - 1; i > 0; i--) {
		const j = randomInt(i + 1);
		[a[i], a[j]] = [a[j]!, a[i]!];
	}
	return a;
}

export function shuffledDeck(): Card[] {
	return shuffle(freshDeck());
}
