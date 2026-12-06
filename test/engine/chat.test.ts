import { describe, expect, it } from 'vitest';
import {
	CHAT_INTERVAL_MS,
	CHAT_KEEP,
	CHAT_MAX_LENGTH,
	chat,
	cleanChat
} from '../../src/worker/engine/chat';
import { viewFor } from '../../src/worker/engine/view';
import { expectErr, tableWith, unwrap } from './helpers';

describe('chat', () => {
	it('stores trimmed plain text with the nickname', () => {
		const t = unwrap(chat(tableWith(['Ann']), 'p0', '  hi\tall\n ', 1000));
		expect(t.chat).toEqual([{ id: 1, playerId: 'p0', nickname: 'Ann', text: 'hi all', at: 1000 }]);
		expect(viewFor(t, 'p0').chat[0]!.text).toBe('hi all');
	});

	it('keeps HTML as literal text (the UI renders text, not HTML)', () => {
		expect(cleanChat('<img src=x onerror=alert(1)>')).toBe('<img src=x onerror=alert(1)>');
		expect(cleanChat('a\u0000b\u007fc')).toBe('a b c');
	});

	it('rejects empty, too long and non-string messages', () => {
		const t = tableWith(['Ann']);
		expectErr(chat(t, 'p0', '   ', 0), 'empty_chat');
		expectErr(chat(t, 'p0', { evil: true }, 0), 'empty_chat');
		expectErr(chat(t, 'p0', 'x'.repeat(CHAT_MAX_LENGTH + 1), 0), 'chat_too_long');
		expect(unwrap(chat(t, 'p0', 'x'.repeat(CHAT_MAX_LENGTH), 0)).chat).toHaveLength(1);
		expectErr(chat(t, 'nobody', 'hi', 0), 'not_joined');
	});

	it('rate limits per player', () => {
		let t = unwrap(chat(tableWith(['Ann', 'Bob']), 'p0', 'one', 1000));
		expectErr(chat(t, 'p0', 'two', 1000 + CHAT_INTERVAL_MS - 1), 'chat_rate_limited');
		t = unwrap(chat(t, 'p1', 'other player is fine', 1001));
		t = unwrap(chat(t, 'p0', 'two', 1000 + CHAT_INTERVAL_MS));
		expect(t.chat.map((c) => c.text)).toEqual(['one', 'other player is fine', 'two']);
	});

	it(`keeps the last ${CHAT_KEEP} messages`, () => {
		let t = tableWith(['Ann']);
		for (let i = 0; i < CHAT_KEEP + 5; i++)
			t = unwrap(chat(t, 'p0', `m${i}`, i * CHAT_INTERVAL_MS));
		expect(t.chat).toHaveLength(CHAT_KEEP);
		expect(t.chat[0]!.text).toBe('m5');
		expect(t.chat.at(-1)!.id).toBe(CHAT_KEEP + 5);
	});
});
