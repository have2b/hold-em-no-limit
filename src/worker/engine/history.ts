// Compact record of a finished hand, shared with everyone in the room.
// Only hole cards that were shown at showdown are included.
import type { HandHistoryEntry } from '../../shared/protocol';
import type { TableState } from './types';

export const HISTORY_KEEP = 100;

export type HandRecord = HandHistoryEntry;

export function handRecord(table: TableState, now: number): HandRecord | null {
	const h = table.hand;
	if (!h?.result) return null;
	const won = new Map<number, number>();
	for (const pot of h.result.pots) {
		for (const w of pot.winners) won.set(w.seat, (won.get(w.seat) ?? 0) + w.amount);
	}
	return {
		handNo: h.handNo,
		endedAt: now,
		smallBlind: h.smallBlind,
		bigBlind: h.bigBlind,
		buttonSeat: h.buttonSeat,
		players: h.players.map((p) => ({
			seat: p.seat,
			nickname: table.players.find((x) => x.id === p.playerId)?.nickname ?? '?',
			startStack: p.stack - (won.get(p.seat) ?? 0) + p.committedTotal,
			endStack: p.stack
		})),
		board: h.board.slice(),
		log: h.log.map((l) => ({ ...l })),
		shown: h.result.shown.map((s) => ({ ...s, cards: s.cards.slice() })),
		pots: h.result.pots.map((p) => ({
			amount: p.amount,
			eligible: p.eligible.slice(),
			winners: p.winners.map((w) => ({ ...w }))
		}))
	};
}
