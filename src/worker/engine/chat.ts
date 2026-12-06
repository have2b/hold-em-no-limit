import { err, ok, type Result, type TableState } from './types';

export const CHAT_MAX_LENGTH = 200;
export const CHAT_KEEP = 50;
/** Minimum gap between two chat messages from the same player. */
export const CHAT_INTERVAL_MS = 1000;

export interface ChatEntry {
	id: number;
	playerId: string;
	nickname: string;
	text: string;
	at: number;
}

/** Plain text only: control characters become spaces. Clients render it as text, never HTML. */
export function cleanChat(raw: unknown): string {
	if (typeof raw !== 'string') return '';
	let out = '';
	for (const ch of raw) {
		const code = ch.codePointAt(0)!;
		out += code < 0x20 || code === 0x7f ? ' ' : ch;
	}
	return out.replace(/\s+/g, ' ').trim();
}

export function chat(
	state: TableState,
	playerId: string,
	raw: unknown,
	now: number
): Result<TableState> {
	const player = state.players.find((p) => p.id === playerId);
	if (!player) return err('not_joined', 'Join the room first');
	const text = cleanChat(raw);
	if (text.length === 0) return err('empty_chat', 'Message is empty');
	if (text.length > CHAT_MAX_LENGTH) {
		return err('chat_too_long', `Messages are limited to ${CHAT_MAX_LENGTH} characters`);
	}
	if (player.lastChatAt !== undefined && now - player.lastChatAt < CHAT_INTERVAL_MS) {
		return err('chat_rate_limited', 'Slow down a little');
	}
	const entry: ChatEntry = {
		id: state.chatSeq + 1,
		playerId,
		nickname: player.nickname,
		text,
		at: now
	};
	return ok({
		...state,
		chatSeq: entry.id,
		chat: [...state.chat, entry].slice(-CHAT_KEEP),
		players: state.players.map((p) => (p.id === playerId ? { ...p, lastChatAt: now } : p))
	});
}
