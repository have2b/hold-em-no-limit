import { describe, expect, it } from 'vitest';
import { splitPot } from '../../src/worker/engine/showdown';
import { newHand, play, stackOf } from './helpers';

describe('split pots and odd chips', () => {
	it('odd chips go one at a time starting left of the button', () => {
		expect(splitPot(100, [0, 3, 6], 3)).toEqual([
			{ seat: 6, amount: 34 },
			{ seat: 0, amount: 33 },
			{ seat: 3, amount: 33 }
		]);
		expect(splitPot(101, [0, 3, 6], 0)).toEqual([
			{ seat: 3, amount: 34 },
			{ seat: 6, amount: 34 },
			{ seat: 0, amount: 33 }
		]);
	});

	it('3-way tie on a board royal flush with an odd pot', () => {
		// 4 players: button 0, SB 1, BB 2, UTG 3. Deal order 1, 2, 3, 0.
		let h = newHand(
			{ 0: 100, 1: 100, 2: 100, 3: 100 },
			{
				holes: [
					['2h', '3h'],
					['4h', '5h'],
					['2d', '3d'],
					['4d', '5d']
				],
				board: ['As', 'Ks', 'Qs', 'Js', 'Ts']
			}
		);
		h = play(h, { type: 'call' }, { type: 'call' }, { type: 'fold' }, { type: 'check' });
		for (let i = 0; i < 3; i++)
			h = play(h, { type: 'check' }, { type: 'check' }, { type: 'check' });
		// pot 35 = 10+10+10 + SB's 5; split 3 ways: 12, 12, 11, odd chips left of button
		expect(h.result!.pots).toEqual([
			{
				amount: 35,
				eligible: [0, 2, 3],
				winners: [
					{ seat: 2, amount: 12 },
					{ seat: 3, amount: 12 },
					{ seat: 0, amount: 11 }
				]
			}
		]);
		expect([0, 1, 2, 3].map((s) => stackOf(h, s))).toEqual([101, 95, 102, 102]);
	});
});
