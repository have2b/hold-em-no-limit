import { expect } from 'vitest';
import { join } from '../../src/worker/engine/room';
import { newTable, type Result, type TableState } from '../../src/worker/engine/types';

export function unwrap<T>(res: Result<T>): T {
	if (!res.ok) throw new Error(`expected ok, got ${res.code}: ${res.message}`);
	return res.state;
}

export function expectErr<T>(res: Result<T>, code: string): void {
	expect(res.ok).toBe(false);
	if (!res.ok) expect(res.code).toBe(code);
}

/** Table with players p0..pN-1 joined (p0 is host). */
export function tableWith(names: string[]): TableState {
	let table = newTable();
	names.forEach((nickname, i) => {
		table = unwrap(join(table, { nickname }, { id: `p${i}`, token: `t${i}` })).table;
	});
	return table;
}
