import { describe, expect, it } from 'vitest';
import { applyAction, legalActions, type HandState } from '../../src/worker/engine/hand';
import { expectErr, newHand, play, stackOf } from './helpers';

const seatOf = (h: HandState, s: number) => h.players.find((p) => p.seat === s)!;

describe('blinds and action order', () => {
	it('heads-up: button posts SB and acts first preflop, last postflop', () => {
		let h = newHand({ 2: 100, 5: 100 });
		expect(h).toMatchObject({ buttonSeat: 2, sbSeat: 2, bbSeat: 5, toAct: 2 });
		expect(seatOf(h, 2).committedStreet).toBe(5);
		expect(seatOf(h, 5).committedStreet).toBe(10);
		h = play(h, { type: 'call' });
		expect(h.toAct).toBe(5); // BB option
		h = play(h, { type: 'check' });
		expect(h.street).toBe('flop');
		expect(h.board).toHaveLength(3);
		expect(h.toAct).toBe(5); // non-button first postflop
	});

	it('3-handed: SB left of button, BB next, button is UTG', () => {
		const h = newHand({ 0: 100, 1: 100, 2: 100 });
		expect(h).toMatchObject({ buttonSeat: 0, sbSeat: 1, bbSeat: 2, toAct: 0 });
	});

	it('9-handed: UTG is left of BB', () => {
		const stacks = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [i, 100]));
		const h = newHand(stacks, { prevButton: 8 });
		expect(h).toMatchObject({ buttonSeat: 0, sbSeat: 1, bbSeat: 2, toAct: 3 });
	});

	it('button moves to the next occupied seat, skipping gaps', () => {
		const h = newHand({ 0: 100, 3: 100, 7: 100 }, { prevButton: 0 });
		expect(h).toMatchObject({ buttonSeat: 3, sbSeat: 7, bbSeat: 0, toAct: 3 });
		const wrap = newHand({ 0: 100, 3: 100, 7: 100 }, { prevButton: 7 });
		expect(wrap.buttonSeat).toBe(0);
	});

	it('postflop, first active player left of the button acts first', () => {
		let h = newHand({ 0: 100, 1: 100, 2: 100 });
		h = play(h, { type: 'call' }, { type: 'call' }, { type: 'check' });
		expect(h.street).toBe('flop');
		expect(h.toAct).toBe(1);
	});

	it('players with no chips are not dealt in', () => {
		const h = newHand({ 0: 100, 1: 0, 2: 100 });
		expect(h.players.map((p) => p.seat)).toEqual([0, 2]);
	});
});

describe('min-raise', () => {
	it('a raise must add at least the last raise size', () => {
		let h = newHand({ 0: 1000, 1: 1000, 2: 1000 });
		h = play(h, { type: 'raise', to: 30 }); // +20
		expectErr(applyAction(h, { seat: 1, type: 'raise', to: 49 }), 'raise_too_small');
		h = play(h, { type: 'raise', to: 50 }); // +20 ok
		expect(h.minRaise).toBe(20);
		expectErr(applyAction(h, { seat: 2, type: 'raise', to: 69 }), 'raise_too_small');
		h = play(h, { type: 'raise', to: 100 }); // +50
		expect(h.minRaise).toBe(50);
		expect(legalActions(h, 0)!.raise).toEqual({ min: 150, max: 1000 });
	});

	it('preflop minimum raise is to 2 BB', () => {
		const h = newHand({ 0: 1000, 1: 1000, 2: 1000 });
		expect(legalActions(h, 0)).toEqual({
			fold: true,
			check: false,
			call: 10,
			raise: { min: 20, max: 1000 },
			allIn: 1000
		});
	});

	it('postflop minimum bet is the big blind', () => {
		let h = newHand({ 0: 1000, 1: 1000 });
		h = play(h, { type: 'call' }, { type: 'check' });
		expectErr(applyAction(h, { seat: h.toAct!, type: 'bet', amount: 9 }), 'bet_too_small');
		h = play(h, { type: 'bet', amount: 10 });
		expect(h.currentBet).toBe(10);
	});

	it('BB gets the option when everyone limps', () => {
		let h = newHand({ 0: 1000, 1: 1000, 2: 1000 });
		h = play(h, { type: 'call' }, { type: 'call' });
		expect(h.toAct).toBe(2);
		expect(legalActions(h, 2)).toMatchObject({ check: true, call: 0, raise: { min: 20 } });
		h = play(h, { type: 'raise', to: 40 });
		expect(h.street).toBe('preflop');
		expect(h.toAct).toBe(0);
	});
});

describe('illegal actions leave state unchanged', () => {
	it('out of turn, check facing bet, bet over bet, raise with no bet, bad amounts', () => {
		const h = newHand({ 0: 1000, 1: 1000, 2: 1000 });
		const before = structuredClone(h);
		expectErr(applyAction(h, { seat: 1, type: 'call' }), 'not_your_turn');
		expectErr(applyAction(h, { seat: 0, type: 'check' }), 'cannot_check');
		expectErr(applyAction(h, { seat: 0, type: 'bet', amount: 50 }), 'cannot_bet');
		expectErr(applyAction(h, { seat: 0, type: 'raise', to: 1001 }), 'bad_amount');
		expectErr(applyAction(h, { seat: 0, type: 'raise', to: 25.5 }), 'bad_amount');
		expectErr(
			applyAction(h, { seat: 0, type: 'raise', to: '40' as unknown as number }),
			'bad_amount'
		);
		expect(h).toEqual(before);

		let flop = play(h, { type: 'call' }, { type: 'call' }, { type: 'check' });
		expectErr(applyAction(flop, { seat: 1, type: 'raise', to: 20 }), 'cannot_raise');
		expectErr(applyAction(flop, { seat: 1, type: 'call' }), 'nothing_to_call');
		flop = play(flop, { type: 'check' });
		expect(flop.toAct).toBe(2);
	});

	it('no actions after the hand is over', () => {
		const h = play(newHand({ 0: 100, 1: 100 }), { type: 'fold' });
		expectErr(applyAction(h, { seat: 1, type: 'check' }), 'hand_over');
	});
});

describe('hand end', () => {
	it('everyone folds to BB: BB wins, no cards revealed', () => {
		let h = newHand({ 0: 100, 1: 100, 2: 100 });
		h = play(h, { type: 'fold' }, { type: 'fold' });
		expect(h.result).not.toBeNull();
		expect(h.result!.shown).toEqual([]);
		// BB's unmatched 5 is returned first, so the pot is SB 5 + BB 5.
		expect(h.result!.pots[0]).toMatchObject({ amount: 10, winners: [{ seat: 2, amount: 10 }] });
		expect([stackOf(h, 0), stackOf(h, 1), stackOf(h, 2)]).toEqual([100, 95, 105]);
	});

	it('plays every street to a showdown and pays the best hand', () => {
		// deal order heads-up with button 0: seat 1 first, then seat 0
		let h = newHand(
			{ 0: 100, 1: 100 },
			{
				holes: [
					['Kh', 'Kd'],
					['As', 'Ad']
				],
				board: ['2c', '7d', '9h', 'Js', '3c']
			}
		);
		expect(seatOf(h, 0).hole).toEqual(['As', 'Ad']);
		h = play(h, { type: 'call' }, { type: 'check' }); // preflop
		h = play(h, { type: 'bet', amount: 10 }, { type: 'call' }); // flop
		expect(h.street).toBe('turn');
		h = play(h, { type: 'check' }, { type: 'check' }); // turn
		expect(h.street).toBe('river');
		h = play(h, { type: 'check' }, { type: 'check' }); // river
		expect(h.street).toBe('showdown');
		expect(h.board).toEqual(['2c', '7d', '9h', 'Js', '3c']);
		expect(h.result!.pots[0]!.winners).toEqual([{ seat: 0, amount: 40 }]);
		expect(h.result!.shown.map((s) => s.seat).sort()).toEqual([0, 1]);
		expect(stackOf(h, 0)).toBe(120);
		expect(stackOf(h, 1)).toBe(80);
	});

	it('tie: exact split with even chips', () => {
		let h = newHand(
			{ 0: 100, 1: 100 },
			{
				holes: [
					['2h', '3d'],
					['2s', '3c']
				],
				board: ['As', 'Ks', 'Qd', 'Jc', 'Th']
			}
		);
		h = play(h, { type: 'call' }, { type: 'check' });
		for (let i = 0; i < 3; i++) h = play(h, { type: 'check' }, { type: 'check' });
		expect(h.result!.pots[0]!.winners).toEqual([
			{ seat: 1, amount: 10 },
			{ seat: 0, amount: 10 }
		]);
		expect(stackOf(h, 0)).toBe(100);
		expect(stackOf(h, 1)).toBe(100);
	});

	it('heads-up all-in preflop runs out the board', () => {
		let h = newHand({ 0: 100, 1: 100 });
		h = play(h, { type: 'allIn' }, { type: 'call' });
		expect(h.board).toHaveLength(5);
		expect(h.street).toBe('showdown');
		expect(h.result).not.toBeNull();
		expect(stackOf(h, 0) + stackOf(h, 1)).toBe(200);
	});

	it('a short stack posting an all-in blind still gets a full hand', () => {
		let h = newHand({ 0: 100, 1: 3 }); // seat 0 button/SB, seat 1 BB all-in for 3
		expect(seatOf(h, 1).allIn).toBe(true);
		expect(h.toAct).toBe(0);
		h = play(h, { type: 'call' });
		expect(h.result).not.toBeNull();
		expect(h.board).toHaveLength(5);
	});
});
