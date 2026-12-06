// Client ↔ server messages. Discriminated unions on `type`.
// Shared by the Worker and the Svelte app, so it must stay free of runtime-specific imports.

export interface SettingsView {
	startingStack: number;
	smallBlind: number;
	bigBlind: number;
	turnSeconds: number;
}

export interface SeatView {
	playerId: string;
	nickname: string;
	stack: number;
	connected: boolean;
}

export interface PlayerSummary {
	playerId: string;
	nickname: string;
	seat: number | null;
	connected: boolean;
}

/** Everything one client is allowed to see. Built only by `viewFor` on the server. */
export interface TableView {
	you: { playerId: string; nickname: string; seat: number | null; isHost: boolean };
	hostId: string | null;
	settings: SettingsView;
	/** Index = seat number, length = MAX_SEATS. */
	seats: (SeatView | null)[];
	players: PlayerSummary[];
}

export type ClientMsg =
	| { type: 'join'; nickname: string; playerToken?: string; settings?: SettingsView }
	| { type: 'sit'; seat: number }
	| { type: 'stand' }
	| { type: 'updateSettings'; settings: SettingsView };

export type ServerMsg =
	| { type: 'joined'; playerId: string; playerToken: string }
	| { type: 'state'; view: TableView }
	| { type: 'error'; code: string; message: string };

const CLIENT_TYPES = new Set<string>(['join', 'sit', 'stand', 'updateSettings']);

/** Shape check only; field-level validation happens in the engine. */
export function parseClientMsg(raw: string): ClientMsg | null {
	if (raw.length > 4096) return null;
	try {
		const msg: unknown = JSON.parse(raw);
		if (
			typeof msg === 'object' &&
			msg !== null &&
			'type' in msg &&
			typeof msg.type === 'string' &&
			CLIENT_TYPES.has(msg.type)
		) {
			return msg as ClientMsg;
		}
	} catch {
		// fall through
	}
	return null;
}
