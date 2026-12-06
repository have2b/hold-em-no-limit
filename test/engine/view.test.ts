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
