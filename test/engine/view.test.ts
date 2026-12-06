import { describe, expect, it } from 'vitest';
import { sit } from '../../src/worker/engine/room';
import { viewFor } from '../../src/worker/engine/view';
import { tableWith, unwrap } from './helpers';

describe('viewFor', () => {
	it('never includes any playerToken', () => {
		let t = tableWith(['Ann', 'Bob', 'Cat']);
		t = unwrap(sit(t, 'p0', 0));
		t = unwrap(sit(t, 'p1', 4));
		for (const p of t.players) {
			const json = JSON.stringify(viewFor(t, p.id));
			for (const other of t.players) expect(json).not.toContain(other.token);
			expect(json).not.toContain('token');
		}
	});

	it('shows seats, you and host', () => {
		const t = unwrap(sit(tableWith(['Ann', 'Bob']), 'p1', 4));
		const v = viewFor(t, 'p1');
		expect(v.seats).toHaveLength(9);
		expect(v.seats[4]).toMatchObject({ playerId: 'p1', nickname: 'Bob' });
		expect(v.you).toMatchObject({ playerId: 'p1', seat: 4, isHost: false });
		expect(v.hostId).toBe('p0');
	});
});

describe('viewFor with a hand', () => {
	it('opponent hole cards are absent before showdown; deck is never present', async () => {
		const { startNextHand } = await import('../../src/worker/engine/game');
		const { stackedDeck } = await import('./helpers');
		let t = tableWith(['Ann', 'Bob', 'Cat']);
		for (let i = 0; i < 3; i++) t = unwrap(sit(t, `p${i}`, i));
		t = unwrap(startNextHand(t, stackedDeck([])));
		const hand = t.hand!;
		for (const hp of hand.players) {
			const v = viewFor(t, hp.playerId);
			const json = JSON.stringify(v);
			expect(json).not.toContain('deck');
			for (const c of hand.deck) expect(json).not.toContain(`"${c}"`);
			for (const other of hand.players) {
				if (other === hp) {
					expect(v.seats[other.seat]!.cards).toEqual(other.hole);
				} else {
					expect(v.seats[other.seat]!.cards).toBeNull();
					expect(v.seats[other.seat]!.hasCards).toBe(true);
					for (const c of other.hole) expect(json).not.toContain(`"${c}"`);
				}
			}
		}
	});

	it('legal actions only for the player to act', async () => {
		const { startNextHand } = await import('../../src/worker/engine/game');
		const { stackedDeck } = await import('./helpers');
		let t = tableWith(['Ann', 'Bob']);
		t = unwrap(sit(unwrap(sit(t, 'p0', 0)), 'p1', 1));
		t = unwrap(startNextHand(t, stackedDeck([])));
		const actor = t.hand!.players.find((p) => p.seat === t.hand!.toAct)!.playerId;
		for (const p of t.players) {
			expect(viewFor(t, p.id).you.legal === null).toBe(p.id !== actor);
		}
	});

	it('shows hands that reached showdown, not folded ones', async () => {
		const { act, startNextHand } = await import('../../src/worker/engine/game');
		const { stackedDeck } = await import('./helpers');
		let t = tableWith(['Ann', 'Bob', 'Cat']);
		for (let i = 0; i < 3; i++) t = unwrap(sit(t, `p${i}`, i));
		t = unwrap(startNextHand(t, stackedDeck([])));
		// button 0 (UTG) folds, SB 1 shoves, BB 2 calls
		t = unwrap(act(t, 'p0', { type: 'fold' }));
		t = unwrap(act(t, 'p1', { type: 'allIn' }));
		t = unwrap(act(t, 'p2', { type: 'call' }));
		expect(t.hand!.result).not.toBeNull();
		const v = viewFor(t, 'p0');
		expect(v.seats[1]!.cards).toEqual(t.hand!.players[1]!.hole);
		expect(v.seats[2]!.cards).toEqual(t.hand!.players[2]!.hole);
		const p2view = viewFor(t, 'p2');
		expect(p2view.seats[0]!.cards).toBeNull();
	});
});
