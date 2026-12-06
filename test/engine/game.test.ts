import { describe, expect, it } from 'vitest';
import {
	NEXT_HAND_DELAY_MS,
	SHOWDOWN_DELAY_MS,
	act,
	rebuy,
	scheduleNextHand,
	startNextHand
} from '../../src/worker/engine/game';
import { join, sit, stand } from '../../src/worker/engine/room';
import type { TableState } from '../../src/worker/engine/types';
import { expectErr, stackedDeck, tableWith, unwrap } from './helpers';

function seated(n: number): TableState {
	let t = tableWith(Array.from({ length: n }, (_, i) => `P${i}`));
	for (let i = 0; i < n; i++) t = unwrap(sit(t, `p${i}`, i * 2));
	return t;
}

describe('game flow', () => {
	it('schedules a hand once 2 players with chips are seated', () => {
		const one = seated(1);
		expect(scheduleNextHand(one, 1000).nextHandAt).toBeNull();
		const two = seated(2);
		expect(scheduleNextHand(two, 1000).nextHandAt).toBe(1000 + NEXT_HAND_DELAY_MS);
	});

	it('does not schedule during a hand; waits longer after a showdown', () => {
		let t = unwrap(startNextHand(seated(2), stackedDeck([])));
		expect(scheduleNextHand(t, 0).nextHandAt).toBeNull();
		const sb = t.hand!.toAct!;
		t = unwrap(act(t, `p${sb / 2}`, { type: 'allIn' }));
		t = unwrap(act(t, `p${t.hand!.toAct! / 2}`, { type: 'call' }));
		expect(t.hand!.result).not.toBeNull();
		expect(scheduleNextHand(t, 0).nextHandAt).toBe(SHOWDOWN_DELAY_MS);
	});

	it('moves the button every hand and settles stacks back to the table', () => {
		let t = unwrap(startNextHand(seated(3), stackedDeck([])));
		expect(t.hand!.buttonSeat).toBe(0);
		t = unwrap(act(t, 'p0', { type: 'fold' }));
		t = unwrap(act(t, 'p1', { type: 'fold' }));
		expect(t.players.map((p) => p.stack)).toEqual([1000, 995, 1005]);
		t = unwrap(startNextHand(t, stackedDeck([])));
		expect(t.hand!.buttonSeat).toBe(2);
		expect(t.handNo).toBe(2);
	});

	it('rejects actions from players not in the hand and a second concurrent hand', () => {
		let t = unwrap(startNextHand(seated(2), stackedDeck([])));
		t = unwrap(join(t, { nickname: 'Late' }, { id: 'late', token: 'tl' })).table;
		t = unwrap(sit(t, 'late', 8)); // sits mid-hand: not dealt in
		expect(t.hand!.players).toHaveLength(2);
		expectErr(act(t, 'late', { type: 'fold' }), 'not_in_hand');
		expectErr(startNextHand(t, stackedDeck([])), 'hand_in_progress');
	});

	it('cannot stand while dealt in; can after the hand', () => {
		let t = unwrap(startNextHand(seated(2), stackedDeck([])));
		expectErr(stand(t, 'p0'), 'in_hand');
		t = unwrap(act(t, `p${t.hand!.toAct! / 2}`, { type: 'fold' }));
		expect(unwrap(stand(t, 'p0')).players[0]!.seat).toBeNull();
	});

	it('rebuy only when busted and not in a hand', () => {
		let t = seated(2);
		expectErr(rebuy(t, 'p0'), 'has_chips');
		t = { ...t, players: t.players.map((p) => (p.id === 'p0' ? { ...p, stack: 0 } : p)) };
		expect(unwrap(rebuy(t, 'p0')).players[0]!.stack).toBe(1000);
	});
});
