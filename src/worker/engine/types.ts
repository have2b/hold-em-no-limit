// Pure data types for one table. No Cloudflare imports anywhere in engine/.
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
		nextHandAt: null
	};
}

export function ok<T>(state: T): Result<T> {
	return { ok: true, state };
}

export function err<T>(code: string, message: string): Result<T> {
	return { ok: false, code, message };
}
