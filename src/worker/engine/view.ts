// The ONLY place that builds data sent to a client. Never copy tokens, the deck or hidden cards.
import type { PlayerSummary, SeatView, TableView } from '../../shared/protocol';
import { MAX_SEATS, type TableState } from './types';

export function viewFor(table: TableState, playerId: string): TableView {
	const me = table.players.find((p) => p.id === playerId);

	const seats: (SeatView | null)[] = Array.from({ length: MAX_SEATS }, () => null);
	for (const p of table.players) {
		if (p.seat === null) continue;
		seats[p.seat] = {
			playerId: p.id,
			nickname: p.nickname,
			stack: p.stack,
			connected: p.connected
		};
	}

	const players: PlayerSummary[] = table.players.map((p) => ({
		playerId: p.id,
		nickname: p.nickname,
		seat: p.seat,
		connected: p.connected
	}));

	return {
		you: {
			playerId,
			nickname: me?.nickname ?? '',
			seat: me?.seat ?? null,
			isHost: table.hostId === playerId
		},
		hostId: table.hostId,
		settings: { ...table.settings },
		seats,
		players
	};
}
