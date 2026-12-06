import { afterEach, describe, expect, it, vi } from 'vitest';
import { freshDeck, randomInt, shuffle, shuffledDeck } from '../../src/worker/engine/deck';

afterEach(() => vi.restoreAllMocks());

describe('deck', () => {
	it('has 52 unique pokersolver cards', () => {
		const deck = freshDeck();
		expect(new Set(deck).size).toBe(52);
		expect(deck).toContain('As');
		expect(deck).toContain('Td');
	});

	it('shuffle uses crypto.getRandomValues, never Math.random, and returns a permutation', () => {
		const spy = vi.spyOn(crypto, 'getRandomValues');
		const mathRandom = vi.spyOn(Math, 'random');
		const deck = shuffledDeck();
		expect(spy).toHaveBeenCalled();
		expect(mathRandom).not.toHaveBeenCalled();
		expect([...deck].sort()).toEqual(freshDeck().sort());
	});

	it('randomInt rejects values in the biased tail', () => {
		const values = [2 ** 32 - 1, 7]; // first is >= limit for n=3, must be rejected
		vi.spyOn(crypto, 'getRandomValues').mockImplementation((a) => {
			(a as Uint32Array)[0] = values.shift()!;
			return a;
		});
		expect(randomInt(3)).toBe(7 % 3);
	});

	it('is roughly uniform over permutations of 3', () => {
		const counts = new Map<string, number>();
		const n = 6000;
		for (let i = 0; i < n; i++) {
			const k = shuffle([0, 1, 2]).join('');
			counts.set(k, (counts.get(k) ?? 0) + 1);
		}
		expect(counts.size).toBe(6);
		for (const c of counts.values()) expect(Math.abs(c - n / 6)).toBeLessThan(200);
	});
});
