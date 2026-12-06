// Client ↔ server messages. Discriminated unions on `type`.

export type ClientMsg = { type: 'hello' };

export type ServerMsg = { type: 'welcome'; roomId: string };

export function parseClientMsg(raw: string): ClientMsg | null {
	try {
		const msg: unknown = JSON.parse(raw);
		if (typeof msg === 'object' && msg !== null && 'type' in msg && typeof msg.type === 'string') {
			return msg as ClientMsg;
		}
	} catch {
		// fall through
	}
	return null;
}
