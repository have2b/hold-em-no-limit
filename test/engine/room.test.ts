import { describe, expect, it } from 'vitest';
import { standUp as stand } from '../../src/worker/engine/game';
import { join, sit, updateSettings, validateSettings } from '../../src/worker/engine/room';
import { DEFAULT_SETTINGS, newTable } from '../../src/worker/engine/types';
import { expectErr, tableWith, unwrap } from './helpers';

describe('join', () => {
	it('first player becomes host and can set initial settings', () => {
		const settings = { ...DEFAULT_SETTINGS, startingStack: 500 };
		const { table, player } = unwrap(
			join(newTable(), { nickname: '  Ann ', settings }, { id: 'a', token: 'ta' })
		);
		expect(table.hostId).toBe('a');
		expect(player.nickname).toBe('Ann');
		expect(table.settings.startingStack).toBe(500);
	});

	it('later players cannot override settings', () => {
		const t = tableWith(['Ann']);
		const settings = { ...DEFAULT_SETTINGS, startingStack: 5 };
		const { table } = unwrap(join(t, { nickname: 'Bob', settings }, { id: 'b', token: 'tb' }));
		expect(table.hostId).toBe('p0');
		expect(table.settings.startingStack).toBe(DEFAULT_SETTINGS.startingStack);
	});

	it('rejects duplicate (case-insensitive) and bad nicknames', () => {
		const t = tableWith(['Ann']);
		expectErr(join(t, { nickname: 'ann' }, { id: 'x', token: 'y' }), 'nickname_taken');
		expectErr(join(t, { nickname: '   ' }, { id: 'x', token: 'y' }), 'bad_nickname');
		expectErr(join(t, { nickname: 'x'.repeat(17) }, { id: 'x', token: 'y' }), 'bad_nickname');
	});

	it('a known token reattaches to the same player', () => {
		const t = unwrap(sit(tableWith(['Ann']), 'p0', 3));
		const { table, player } = unwrap(
			join(t, { nickname: 'whatever', token: 't0' }, { id: 'new', token: 'new' })
		);
		expect(player.id).toBe('p0');
		expect(player.seat).toBe(3);
		expect(table.players).toHaveLength(1);
	});

	it('does not mutate its input', () => {
		const t = tableWith(['Ann']);
		const before = structuredClone(t);
		join(t, { nickname: 'Bob' }, { id: 'b', token: 'tb' });
		expect(t).toEqual(before);
	});
});

describe('sit / stand', () => {
	it('sitting gives the starting stack', () => {
		const t = unwrap(sit(tableWith(['Ann']), 'p0', 0));
		expect(t.players[0]).toMatchObject({ seat: 0, stack: DEFAULT_SETTINGS.startingStack });
	});

	it('occupied seat → error', () => {
		const t = unwrap(sit(tableWith(['Ann', 'Bob']), 'p0', 2));
		expectErr(sit(t, 'p1', 2), 'seat_taken');
	});

	it('sit twice → error', () => {
		const t = unwrap(sit(tableWith(['Ann']), 'p0', 2));
		expectErr(sit(t, 'p0', 4), 'already_seated');
	});

	it('bad seat numbers → error', () => {
		const t = tableWith(['Ann']);
		for (const seat of [-1, 9, 1.5, Number.NaN]) expectErr(sit(t, 'p0', seat), 'bad_seat');
	});

	it('stand then sit elsewhere keeps the stack', () => {
		let t = unwrap(sit(tableWith(['Ann']), 'p0', 2));
		t.players[0]!.stack = 123;
		t = unwrap(stand(t, 'p0'));
		expect(t.players[0]!.seat).toBeNull();
		t = unwrap(sit(t, 'p0', 5));
		expect(t.players[0]).toMatchObject({ seat: 5, stack: 123 });
	});

	it('stand when not seated → error', () => {
		expectErr(stand(tableWith(['Ann']), 'p0'), 'not_seated');
	});
});

describe('settings', () => {
	it('non-host updateSettings → error', () => {
		expectErr(updateSettings(tableWith(['Ann', 'Bob']), 'p1', DEFAULT_SETTINGS), 'not_host');
	});

	it('host can update', () => {
		const s = { ...DEFAULT_SETTINGS, smallBlind: 10, bigBlind: 20 };
		expect(unwrap(updateSettings(tableWith(['Ann']), 'p0', s)).settings).toEqual(s);
	});

	it('validation: bb > sb > 0, startingStack ≥ bb, integers', () => {
		const base = DEFAULT_SETTINGS;
		expect(validateSettings(base)).toBeNull();
		expect(validateSettings({ ...base, smallBlind: 0 })).not.toBeNull();
		expect(validateSettings({ ...base, smallBlind: 10, bigBlind: 10 })).not.toBeNull();
		expect(validateSettings({ ...base, startingStack: 9 })).not.toBeNull();
		expect(validateSettings({ ...base, startingStack: 10 })).toBeNull();
		expect(validateSettings({ ...base, bigBlind: 10.5 })).not.toBeNull();
		expect(validateSettings({ ...base, turnSeconds: 5 })).not.toBeNull();
	});
});
