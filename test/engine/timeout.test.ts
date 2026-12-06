import { describe, expect, it } from 'vitest';
import {
	IDLE_MS,
	SIT_OUT_AFTER_TIMEOUTS,
	act,
	dealable,
	expireTurn,
	kick,
	nextAlarm,
	pause,
	resume,
	scheduleNextHand,
	sitIn,
	startNextHand,
	tick
} from '../../src/worker/engine/game';
import { sit } from '../../src/worker/engine/room';
import { timeoutAction } from '../../src/worker/engine/timeout';
import type { TableState } from '../../src/worker/engine/types';
import { expectErr, newHand, play, stackedDeck, tableWith, unwrap } from './helpers';

const T0 = 1_000_000;

/** 3 seated players (p0 host at seat 0, p1 seat 1, p2 seat 2), hand started, clocks synced. */
function running(now = T0): TableState {
	let t = tableWith(['Ann', 'Bob', 'Cat']);
	for (let i = 0; i < 3; i++) t = unwrap(sit(t, `p${i}`, i));
	t = unwrap(startNextHand(t, stackedDeck([])));
	return tick(t, now);
}
const turnMs = (t: TableState) => t.settings.turnSeconds * 1000;
const actorId = (t: TableState) => t.hand!.players.find((p) => p.seat === t.hand!.toAct)!.playerId;

describe('timeoutAction', () => {
	it('checks when legal, folds when facing a bet', () => {
		let h = newHand({ 0: 100, 1: 100 });
		expect(timeoutAction(h)).toEqual({ type: 'fold' }); // SB facing BB
		h = play(h, { type: 'call' });
		expect(timeoutAction(h)).toEqual({ type: 'check' }); // BB option
	});
});

describe('turn timer', () => {
	it('starts a clock for each new decision and keeps it for the same one', () => {
		const t = running();
		expect(t.turn).toMatchObject({ seat: 0, deadline: T0 + turnMs(t) });
		expect(tick(t, T0 + 5000).turn).toEqual(t.turn); // same decision, same deadline
		const next = tick(unwrap(act(t, 'p0', { type: 'call' })), T0 + 5000);
		expect(next.turn).toMatchObject({ seat: 1, deadline: T0 + 5000 + turnMs(t) });
	});

	it('does nothing before the deadline', () => {
		const t = running();
		expect(expireTurn(t, T0 + turnMs(t) - 1)).toBe(t);
	});

	it('auto-folds when facing a bet, then action moves on', () => {
		const t = running();
		const after = tick(expireTurn(t, T0 + turnMs(t)), T0 + turnMs(t));
		expect(after.hand!.players[0]!.folded).toBe(true);
		expect(after.hand!.toAct).toBe(1);
		expect(after.players[0]!.timeouts).toBe(1);
	});

	it('auto-checks when checking is legal', () => {
		let t = running();
		t = unwrap(act(t, 'p0', { type: 'call' }));
		t = unwrap(act(t, 'p1', { type: 'call' }));
		t = tick(t, T0);
		expect(t.hand!.toAct).toBe(2); // BB option
		const after = expireTurn(t, T0 + turnMs(t));
		expect(after.hand!.street).toBe('flop');
		expect(after.hand!.players[2]!.folded).toBe(false);
	});

	it('a stale timer (decision already made) is ignored', () => {
		const t = running();
		const stale = { ...unwrap(act(t, 'p0', { type: 'call' })), turn: t.turn }; // not re-synced
		expect(expireTurn(stale, T0 + turnMs(t) * 2)).toBe(stale);
	});

	it(`sits a player out after ${SIT_OUT_AFTER_TIMEOUTS} consecutive timeouts; acting resets`, () => {
		let t = running();
		t = { ...t, players: t.players.map((p) => (p.id === 'p0' ? { ...p, timeouts: 1 } : p)) };
		t = expireTurn(t, T0 + turnMs(t));
		expect(t.players[0]).toMatchObject({ timeouts: 2, sittingOut: true });
		expect(dealable(t).map((p) => p.id)).toEqual(['p1', 'p2']);
		expect(unwrap(sitIn(t, 'p0')).players[0]).toMatchObject({ sittingOut: false, timeouts: 0 });

		let u = running();
		u = { ...u, players: u.players.map((p) => (p.id === 'p0' ? { ...p, timeouts: 1 } : p)) };
		expect(unwrap(act(u, 'p0', { type: 'call' })).players[0]!.timeouts).toBe(0);
	});
});

describe('host controls', () => {
	it('kick off turn folds the player right away; action stays with the actor', () => {
		let t = running();
		expect(actorId(t)).toBe('p0'); // button/UTG
		t = unwrap(kick(t, 'p0', 'p2'));
		expect(t.hand!.players[2]!.folded).toBe(true);
		expect(t.hand!.toAct).toBe(0);
		expect(t.players[2]!.seat).toBe(2); // seat held until the hand ends
	});

	it('kicking the player whose turn it is folds them and moves the action', () => {
		let t = tableWith(['Host', 'Bob', 'Cat']);
		for (let i = 0; i < 3; i++) t = unwrap(sit(t, `p${i}`, i));
		t = unwrap(startNextHand({ ...t, buttonSeat: 0 }, stackedDeck([]))); // button 1, UTG 1
		expect(t.hand!.toAct).toBe(1);
		t = unwrap(kick(t, 'p0', 'p1'));
		expect(t.hand!.players[1]!.folded).toBe(true);
		expect(t.hand!.toAct).toBe(2);
		t = unwrap(act(t, 'p2', { type: 'fold' }));
		expect(t.players[1]!.seat).toBeNull();
	});

	it('only the host can kick, pause and resume; host cannot kick self', () => {
		const t = running();
		expectErr(kick(t, 'p1', 'p2'), 'not_host');
		expectErr(kick(t, 'p0', 'p0'), 'bad_target');
		expectErr(pause(t, 'p1', T0), 'not_host');
		expectErr(resume(unwrap(pause(t, 'p0', T0)), 'p2', T0), 'not_host');
	});

	it('pause blocks new hand start', () => {
		let t = tableWith(['Ann', 'Bob']);
		t = unwrap(sit(unwrap(sit(t, 'p0', 0)), 'p1', 1));
		t = unwrap(pause(t, 'p0', T0));
		expect(scheduleNextHand(t, T0).nextHandAt).toBeNull();
		t = unwrap(resume(t, 'p0', T0));
		expect(scheduleNextHand(t, T0).nextHandAt).not.toBeNull();
	});

	it('mid-hand pause freezes the clock and betting; resume restores the time left', () => {
		let t = running();
		t = unwrap(pause(t, 'p0', T0 + 10_000));
		expect(t.turn).toMatchObject({ deadline: null, remainingMs: turnMs(t) - 10_000 });
		expect(expireTurn(t, T0 + 10 * turnMs(t))).toBe(t);
		expectErr(act(t, 'p0', { type: 'call' }), 'paused');
		t = unwrap(resume(t, 'p0', T0 + 99_000));
		expect(t.turn).toMatchObject({ deadline: T0 + 99_000 + turnMs(t) - 10_000, remainingMs: null });
	});
});

describe('alarm scheduling', () => {
	it('fires at the earliest of next hand, turn deadline and idle clean-up', () => {
		const t = running();
		expect(nextAlarm(t)).toBe(T0 + turnMs(t));
		expect(nextAlarm({ ...t, turn: null, nextHandAt: null, lastActivityAt: 5 })).toBe(5 + IDLE_MS);
		expect(nextAlarm({ ...t, turn: null, nextHandAt: 42 })).toBe(42);
	});
});
