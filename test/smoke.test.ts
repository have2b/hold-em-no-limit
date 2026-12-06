import { describe, expect, it } from 'vitest';
import { parseClientMsg } from '../src/shared/protocol';

describe('smoke', () => {
	it('parses a client message', () => {
		expect(parseClientMsg('{"type":"hello"}')).toEqual({ type: 'hello' });
		expect(parseClientMsg('not json')).toBeNull();
	});
});
