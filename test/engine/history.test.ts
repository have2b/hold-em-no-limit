import { describe, expect, it } from 'vitest';
import { act, startNextHand } from '../../src/worker/engine/game';
import { handRecord } from '../../src/worker/engine/history';
import { sit } from '../../src/worker/engine/room';
import type { TableState } from '../../src/worker/engine/types';
import { stackedDeck, tableWith, unwrap } from './helpers';

function three(): TableState {
	let t = tableWith(['Ann', 'Bob', 'Cat']);
	for (let i = 0; i < 3; i++) t = unwrap(sit(t, `p${i}`, i));
	// button 0; deal order 1, 2, 0
	return unwrap(
		startNextHand(
			t,
			stackedDeck(
				[
					['Kh', 'Kd'],
					['Qh', 'Qd'],
					['As', 'Ad']
				],
				['2c', '7d', '9h', '3s', 'Jd']
			)
		)
	);
}

const allCards = (t: TableState) => t.hand!.players.flatMap((p) => p.hole);

describe('hand history', () => {
	it('no record while the hand is running', () => {
		expect(handRecord(three(), 0)).toBeNull();
	});

	it('a hand won without showdown contains no hole cards', () => {
		let t = three();
		t = unwrap(act(t, 'p0', { type: 'fold' }));
		t = unwrap(act(t, 'p1', { type: 'fold' }));
		const rec = handRecord(t, 123)!;
		const json = JSON.stringify(rec);
		for (const c of allCards(t)) expect(json).not.toContain(`"${c}"`);
		expect(rec.shown).toEqual([]);
		expect(rec.log.map((l) => l.type)).toEqual(['sb', 'bb', 'fold', 'fold']);
	});

	it('only shown hands appear; folded hands stay hidden', () => {
		let t = three();
		t = unwrap(act(t, 'p0', { type: 'fold' })); // AA folds, never shown
		t = unwrap(act(t, 'p1', { type: 'allIn' }));
		t = unwrap(act(t, 'p2', { type: 'call' }));
		const rec = handRecord(t, 0)!;
		const json = JSON.stringify(rec);
		expect(json).not.toContain('"As"');
		expect(json).not.toContain('"Ad"');
		expect(rec.shown.map((s) => s.seat).sort()).toEqual([1, 2]);
		expect(json).not.toContain('deck');
		expect(json).not.toContain('token');
	});

	it('records start and end stacks consistently', () => {
		let t = three();
		t = unwrap(act(t, 'p0', { type: 'fold' }));
		t = unwrap(act(t, 'p1', { type: 'allIn' }));
		t = unwrap(act(t, 'p2', { type: 'call' }));
		const rec = handRecord(t, 0)!;
		for (const p of rec.players) expect(p.startStack).toBe(1000);
		expect(rec.players.reduce((s, p) => s + p.endStack, 0)).toBe(3000);
		expect(rec.players.map((p) => p.nickname)).toEqual(['Ann', 'Bob', 'Cat']);
	});
});
