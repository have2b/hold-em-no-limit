import { describe, expect, it } from 'vitest';
import { applyAction, foldPlayer, legalActions } from '../../src/worker/engine/hand';
import { chipsIn, expectErr, newHand, play, stackOf } from './helpers';

const BLANK_BOARD = ['2c', '7d', '9h', '3s', 'Jd'];

describe('all-ins and side pots', () => {
	it('two players, one all-in for less → one pot, excess returned', () => {
		// button 0 (SB) deals second; seat 1 (BB) is short
		let h = newHand(
			{ 0: 1000, 1: 300 },
			{
				holes: [
					['Kh', 'Kd'],
					['Qh', 'Qd']
				],
				board: BLANK_BOARD
			}
		);
		h = play(h, { type: 'allIn' }, { type: 'call' });
		expect(h.result!.pots).toEqual([
			{ amount: 600, eligible: [0, 1], winners: [{ seat: 1, amount: 600 }] }
		]);
		expect(stackOf(h, 0)).toBe(700);
		expect(stackOf(h, 1)).toBe(600);
	});

	it('three-way all-in, different stacks: short stack wins main, middle wins side', () => {
		// button 0; deal order: 1, 2, 0
		let h = newHand(
			{ 0: 100, 1: 200, 2: 300 },
			{
				holes: [
					['Kh', 'Kd'],
					['Qh', 'Qd'],
					['As', 'Ad']
				],
				board: BLANK_BOARD
			}
		);
		h = play(h, { type: 'allIn' }, { type: 'allIn' }, { type: 'call' });
		expect(h.board).toHaveLength(5);
		expect(h.result!.pots).toEqual([
			{ amount: 300, eligible: [0, 1, 2], winners: [{ seat: 0, amount: 300 }] },
			{ amount: 200, eligible: [1, 2], winners: [{ seat: 1, amount: 200 }] }
		]);
		expect([stackOf(h, 0), stackOf(h, 1), stackOf(h, 2)]).toEqual([300, 200, 100]);
	});

	it('split main pot, side pot to one player', () => {
		let h = newHand(
			{ 0: 100, 1: 300, 2: 300 },
			{
				holes: [
					['As', 'Kc'],
					['7h', '2d'],
					['Ah', 'Kd']
				],
				board: ['Qs', 'Jd', '9c', '4h', '3s']
			}
		);
		h = play(h, { type: 'allIn' }, { type: 'allIn' }, { type: 'call' });
		expect(h.result!.pots).toEqual([
			{
				amount: 300,
				eligible: [0, 1, 2],
				winners: [
					{ seat: 1, amount: 150 },
					{ seat: 0, amount: 150 }
				]
			},
			{ amount: 400, eligible: [1, 2], winners: [{ seat: 1, amount: 400 }] }
		]);
		expect([stackOf(h, 0), stackOf(h, 1), stackOf(h, 2)]).toEqual([150, 550, 0]);
	});

	it('folded contributor: chips stay in the pot, not eligible', () => {
		let h = newHand(
			{ 0: 1000, 1: 1000, 2: 50, 3: 1000 },
			{
				holes: [
					['4h', '5h'],
					['Ah', 'Ad'],
					['Kh', 'Kd'],
					['Qh', 'Qd']
				],
				board: BLANK_BOARD
			}
		);
		// button 0, SB 1, BB 2 (stack 50), UTG 3
		h = play(h, { type: 'raise', to: 100 }); // 3
		h = play(h, { type: 'call' }); // 0
		h = play(h, { type: 'call' }); // 1 (SB)
		h = play(h, { type: 'allIn' }); // 2: all-in for 50, short
		expect(h.street).toBe('flop');
		h = play(h, { type: 'bet', amount: 200 }); // 1
		h = play(h, { type: 'fold' }); // 3 folds, 100 stays in
		h = play(h, { type: 'call' }); // 0
		for (let i = 0; i < 2; i++) h = play(h, { type: 'check' }, { type: 'check' });
		const [main, side] = h.result!.pots;
		expect(main).toMatchObject({
			amount: 200,
			eligible: [0, 1, 2],
			winners: [{ seat: 2, amount: 200 }]
		});
		expect(side).toMatchObject({
			amount: 550,
			eligible: [0, 1],
			winners: [{ seat: 0, amount: 550 }]
		});
	});

	it('short all-in raise does not reopen action; full raise does', () => {
		const flop = (shortStack: number) => {
			let h = newHand({ 0: 1000, 1: 1000, 2: shortStack }, { board: BLANK_BOARD });
			h = play(h, { type: 'call' }, { type: 'call' }, { type: 'check' });
			expect(h.street).toBe('flop');
			return play(h, { type: 'bet', amount: 100 }, { type: 'allIn' }); // 1 bets, 2 shoves
		};

		// short: 140 total = +40 < 100
		let h = flop(150);
		expect(h.toAct).toBe(0);
		expect(legalActions(h, 0)!.raise).not.toBeNull(); // hasn't acted yet: may raise
		h = play(h, { type: 'call' });
		expect(h.toAct).toBe(1);
		expect(legalActions(h, 1)).toMatchObject({ raise: null, call: 40, allIn: 0 });
		expectErr(applyAction(h, { seat: 1, type: 'raise', to: 500 }), 'cannot_raise');
		expectErr(applyAction(h, { seat: 1, type: 'allIn' }), 'cannot_raise');
		h = play(h, { type: 'call' });
		expect(h.street).toBe('turn');

		// full: 290 total = +190 ≥ 100
		h = play(flop(300), { type: 'call' });
		expect(legalActions(h, 1)!.raise).toEqual({ min: 480, max: 990 });
	});

	it('cumulative short all-ins totalling a full raise reopen action', () => {
		let h = newHand({ 0: 1000, 1: 1000, 2: 160, 3: 170 }, { board: BLANK_BOARD });
		h = play(h, { type: 'call' }, { type: 'call' }, { type: 'call' }, { type: 'check' });
		// flop order: 1, 2, 3, 0
		h = play(h, { type: 'bet', amount: 100 }); // 1
		h = play(h, { type: 'allIn' }); // 2: 150 (+50, short)
		h = play(h, { type: 'allIn' }); // 3: 160 (+10, short)
		h = play(h, { type: 'call' }); // 0
		expect(legalActions(h, 1)!.raise).toBeNull(); // +60 since seat 1 acted < 100

		let g = newHand({ 0: 1000, 1: 1000, 2: 160, 3: 220 }, { board: BLANK_BOARD });
		g = play(g, { type: 'call' }, { type: 'call' }, { type: 'call' }, { type: 'check' });
		g = play(
			g,
			{ type: 'bet', amount: 100 },
			{ type: 'allIn' },
			{ type: 'allIn' },
			{ type: 'call' }
		);
		expect(legalActions(g, 1)!.raise).not.toBeNull(); // +110 ≥ 100
	});

	it('uncalled bet is returned when everyone folds', () => {
		let h = newHand({ 0: 1000, 1: 1000 });
		h = play(h, { type: 'call' }, { type: 'check' }); // flop, seat 1 first
		h = play(h, { type: 'bet', amount: 300 }, { type: 'fold' });
		expect(h.result!.pots[0]!.amount).toBe(20);
		expect(stackOf(h, 1)).toBe(1010);
	});

	it('an all-in that is not called gets its excess back', () => {
		let h = newHand(
			{ 0: 500, 1: 1000 },
			{
				holes: [
					['Kh', 'Kd'],
					['Qh', 'Qd']
				],
				board: BLANK_BOARD
			}
		);
		h = play(h, { type: 'call' }, { type: 'allIn' }, { type: 'call' }); // seat 1 shoves 1000, 0 calls 500
		expect(h.result!.pots).toHaveLength(1);
		expect(h.result!.pots[0]!.amount).toBe(1000);
		expect(stackOf(h, 1)).toBe(1500); // KK wins 1000 + 500 returned
		expect(stackOf(h, 0)).toBe(0);
	});
});

describe('leaving mid-hand', () => {
	it('leaving on your turn folds and moves the action', () => {
		const h = newHand({ 0: 100, 1: 100, 2: 100 });
		const total = chipsIn(h);
		const after = foldPlayer(h, 0);
		expect(after.players[0]!.folded).toBe(true);
		expect(after.toAct).toBe(1);
		expect(chipsIn(after)).toBe(total);
	});

	it('leaving out of turn keeps committed chips in the pot', () => {
		let h = newHand({ 0: 100, 1: 100, 2: 100 });
		h = foldPlayer(h, 2); // BB leaves out of turn; its 10 stays in as dead money
		expect(h.toAct).toBe(0);
		h = play(h, { type: 'fold' }); // SB wins
		expect(h.result!.pots[0]!.amount).toBe(15);
		expect(stackOf(h, 1)).toBe(110);
	});

	it('leaving can end the betting: remaining player vs all-in runs out', () => {
		let h = newHand({ 0: 1000, 1: 1000, 2: 10 });
		h = play(h, { type: 'call' }, { type: 'call' }); // BB all-in from posting
		expect(h.street).toBe('flop');
		expect(h.toAct).toBe(1);
		const total = chipsIn(h);
		h = foldPlayer(h, 0);
		expect(h.result).not.toBeNull();
		expect(h.board).toHaveLength(5);
		expect(chipsIn(h)).toBe(total);
	});

	it('last opponent leaving wins the pot for the remaining player', () => {
		const h = foldPlayer(newHand({ 0: 100, 1: 100 }), 1);
		expect(h.result!.pots[0]!.winners[0]!.seat).toBe(0);
		expect(stackOf(h, 0)).toBe(110);
	});
});
