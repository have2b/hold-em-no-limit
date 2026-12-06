// Pure data types for one table. No Cloudflare imports anywhere in engine/.
import type { ChatEntry } from './chat';
import type { HandState } from './hand';

export const MAX_SEATS = 9;

export interface Settings {
	startingStack: number;
	smallBlind: number;
	bigBlind: number;
	turnSeconds: number;
}

export interface Player {
	id: string;
	/** Secret used to reconnect. Server-only: never put it in a view. */
	token: string;
	nickname: string;
	seat: number | null;
	/** Chips behind, outside the current hand. */
	stack: number;
	connected: boolean;
	/** Stood up / was removed mid-hand: seat is freed when the hand ends. */
	leaveAfterHand?: boolean;
	/** Keeps the seat but is not dealt in (after repeated timeouts). */
	sittingOut?: boolean;
	/** Consecutive turn timeouts. */
	timeouts?: number;
	lastChatAt?: number;
}

/** Turn clock for the current decision. */
export interface TurnTimer {
	handNo: number;
	/** `HandState.turnSeq` this timer belongs to; stale alarms are ignored. */
	seq: number;
	seat: number;
	/** Epoch ms; null while paused. */
	deadline: number | null;
	/** Time left when paused. */
	remainingMs: number | null;
}

export interface TableState {
	settings: Settings;
	players: Player[];
	hostId: string | null;
	/** Current or last finished hand (kept after it ends so clients can see the result). */
	hand: HandState | null;
	handNo: number;
	buttonSeat: number | null;
	/** Epoch ms when the next hand should be dealt; null = not scheduled. */
	nextHandAt: number | null;
	/** Host paused: no new hands, turn clock frozen, no betting. */
	paused: boolean;
	turn: TurnTimer | null;
	/** Epoch ms of the last client intent; used for idle clean-up. */
	lastActivityAt: number;
	chat: ChatEntry[];
	chatSeq: number;
	/** Highest handNo already written to hand history. */
	historyHandNo: number;
}

export type Result<T> = { ok: true; state: T } | { ok: false; code: string; message: string };

export const DEFAULT_SETTINGS: Settings = {
	startingStack: 1000,
	smallBlind: 5,
	bigBlind: 10,
	turnSeconds: 60
};

export function newTable(): TableState {
	return {
		settings: { ...DEFAULT_SETTINGS },
		players: [],
		hostId: null,
		hand: null,
		handNo: 0,
		buttonSeat: null,
		nextHandAt: null,
		paused: false,
		turn: null,
		lastActivityAt: 0,
		chat: [],
		chatSeq: 0,
		historyHandNo: 0
	};
}

export function ok<T>(state: T): Result<T> {
	return { ok: true, state };
}

export function err<T>(code: string, message: string): Result<T> {
	return { ok: false, code, message };
}
