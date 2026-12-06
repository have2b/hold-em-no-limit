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
	| { type: 'updateSettings'; settings: SettingsView }
	| ActionMsg;

export type ServerMsg =
	| { type: 'joined'; playerId: string; playerToken: string }
	| { type: 'state'; view: TableView }
	| { type: 'error'; code: string; message: string };

export const ACTION_TYPES = new Set<string>(['fold', 'check', 'call', 'bet', 'raise', 'allIn']);
const CLIENT_TYPES = new Set<string>([
	'join',
	'sit',
	'stand',
	'rebuy',
	'updateSettings',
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
