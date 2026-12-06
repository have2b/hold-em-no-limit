// Client ↔ server messages. Discriminated unions on `type`.
// Shared by the Worker and the Svelte app, so it must stay free of runtime-specific imports.

export type Card = string;
export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';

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
	/** Dealt into the current/last hand. */
	inHand: boolean;
	folded: boolean;
	allIn: boolean;
	/** Chips in front of the player this street. */
	bet: number;
	/** Own hole cards, or anyone's after they are shown at showdown. Null = hidden or none. */
	cards: Card[] | null;
	/** Holds hidden cards (draw card backs). */
	hasCards: boolean;
	/** Keeps the seat but is not dealt in. */
	sittingOut: boolean;
}

export interface PlayerSummary {
	playerId: string;
	nickname: string;
	seat: number | null;
	connected: boolean;
}

export interface PotView {
	amount: number;
	eligible: number[];
	winners: { seat: number; amount: number }[];
}

export interface HandView {
	handNo: number;
	street: Street;
	board: Card[];
	buttonSeat: number;
	sbSeat: number;
	bbSeat: number;
	toAct: number | null;
	currentBet: number;
	/** All chips committed this hand (including current-street bets). */
	pot: number;
	/** Main pot first, then side pots, from previous streets (current bets are on seats). */
	pots: { amount: number; eligible: number[] }[];
	/** Public log position + latest action, for "Bob raises to 40" and sounds. */
	actionNo: number;
	lastAction: { seat: number; type: HandHistoryEntry['log'][number]['type']; to: number } | null;
	result: { pots: PotView[]; shown: { seat: number; cards: Card[]; handName: string }[] } | null;
}

export interface LegalActions {
	fold: boolean;
	check: boolean;
	/** Chips needed to call; 0 = no call possible. */
	call: number;
	/** Legal bet/raise *to* range; it is a bet when the current bet is 0. Null = not allowed. */
	raise: { min: number; max: number } | null;
	/** Street total after going all-in; 0 = not allowed. */
	allIn: number;
}

export interface ChatView {
	id: number;
	playerId: string;
	nickname: string;
	/** Plain text. Render as text, never as HTML. */
	text: string;
	at: number;
}

/** One finished hand. Only hole cards shown at showdown are included. */
export interface HandHistoryEntry {
	handNo: number;
	endedAt: number;
	smallBlind: number;
	bigBlind: number;
	buttonSeat: number;
	players: { seat: number; nickname: string; startStack: number; endStack: number }[];
	board: Card[];
	log: {
		street: Street;
		seat: number;
		type: ActionMsg['type'] | 'sb' | 'bb' | 'leave';
		added: number;
		to: number;
	}[];
	shown: { seat: number; cards: Card[]; handName: string }[];
	pots: PotView[];
}

/** Everything one client is allowed to see. Built only by `viewFor` on the server. */
export interface TableView {
	you: {
		playerId: string;
		nickname: string;
		seat: number | null;
		isHost: boolean;
		legal: LegalActions | null;
	};
	hostId: string | null;
	settings: SettingsView;
	/** Index = seat number, length = MAX_SEATS. */
	seats: (SeatView | null)[];
	players: PlayerSummary[];
	hand: HandView | null;
	nextHandAt: number | null;
	paused: boolean;
	/** Turn clock for the player to act. `deadline` is server epoch ms (null while paused). */
	turn: { seat: number; deadline: number | null; remainingMs: number | null } | null;
	/** Last messages, oldest first. */
	chat: ChatView[];
}

export type ActionMsg =
	| { type: 'fold' }
	| { type: 'check' }
	| { type: 'call' }
	| { type: 'bet'; amount: number }
	| { type: 'raise'; to: number }
	| { type: 'allIn' };

export type ClientMsg =
	| { type: 'join'; nickname: string; playerToken?: string; settings?: SettingsView }
	| { type: 'sit'; seat: number }
	| { type: 'stand' }
	| { type: 'rebuy' }
	| { type: 'sitIn' }
	| { type: 'updateSettings'; settings: SettingsView }
	| { type: 'kick'; playerId: string }
	| { type: 'pause' }
	| { type: 'resume' }
	| { type: 'chat'; text: string }
	| { type: 'getHistory' }
	| ActionMsg;

export type ServerMsg =
	| { type: 'joined'; playerId: string; playerToken: string }
	/** `serverTime` lets clients correct for clock skew when rendering countdowns. */
	| { type: 'state'; view: TableView; serverTime: number }
	| { type: 'history'; hands: HandHistoryEntry[] }
	| { type: 'error'; code: string; message: string };

export const ACTION_TYPES = new Set<string>(['fold', 'check', 'call', 'bet', 'raise', 'allIn']);
const CLIENT_TYPES = new Set<string>([
	'join',
	'sit',
	'stand',
	'rebuy',
	'sitIn',
	'updateSettings',
	'kick',
	'pause',
	'resume',
	'chat',
	'getHistory',
	...ACTION_TYPES
]);

export function isActionMsg(msg: ClientMsg): msg is ActionMsg {
	return ACTION_TYPES.has(msg.type);
}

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
