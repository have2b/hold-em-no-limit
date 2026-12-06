// The ONLY place that builds data sent to a client.
// Never copy tokens or the deck; hole cards only for their owner, or after a showdown reveal.
import type { HandView, PlayerSummary, SeatView, TableView } from '../../shared/protocol';
import { legalActions, potTotal } from './hand';
import { buildPots } from './pots';
import { MAX_SEATS, type TableState } from './types';

export function viewFor(table: TableState, playerId: string): TableView {
	const me = table.players.find((p) => p.id === playerId);
	const hand = table.hand;
	const shown = new Map(hand?.result?.shown.map((s) => [s.seat, s.cards]) ?? []);

	const seats: (SeatView | null)[] = Array.from({ length: MAX_SEATS }, () => null);
	for (const p of table.players) {
		if (p.seat === null) continue;
		const hp = hand?.players.find((x) => x.playerId === p.id && x.seat === p.seat);
		const own = p.id === playerId;
		const revealed = hp ? shown.get(hp.seat) : undefined;
		const cards = hp && (own || revealed) ? (revealed ?? hp.hole).slice() : null;
		seats[p.seat] = {
			playerId: p.id,
			nickname: p.nickname,
			stack: hp ? hp.stack : p.stack,
			connected: p.connected,
			inHand: !!hp,
			folded: hp?.folded ?? false,
			allIn: hp?.allIn ?? false,
			bet: hp && !hand?.result ? hp.committedStreet : 0,
			cards,
			hasCards: !!hp && !hp.folded && hp.hole.length > 0,
			sittingOut: !!p.sittingOut
		};
	}

	const players: PlayerSummary[] = table.players.map((p) => ({
		playerId: p.id,
		nickname: p.nickname,
		seat: p.seat,
		connected: p.connected
	}));

	let handView: HandView | null = null;
	if (hand) {
		handView = {
			handNo: hand.handNo,
			street: hand.street,
			board: hand.board.slice(),
			buttonSeat: hand.buttonSeat,
			sbSeat: hand.sbSeat,
			bbSeat: hand.bbSeat,
			toAct: hand.toAct,
			currentBet: hand.currentBet,
			pot: potTotal(hand),
			actionNo: hand.log.length,
			lastAction: (() => {
				const last = hand.log.at(-1);
				return last ? { seat: last.seat, type: last.type, to: last.to } : null;
			})(),
			pots: hand.result
				? hand.result.pots.map((p) => ({ amount: p.amount, eligible: p.eligible.slice() }))
				: buildPots(
						hand.players.map((p) => ({
							seat: p.seat,
							committed: p.committedTotal - p.committedStreet,
							folded: p.folded
						}))
					),
			result: hand.result
				? {
						pots: hand.result.pots.map((p) => ({
							amount: p.amount,
							eligible: p.eligible.slice(),
							winners: p.winners.map((w) => ({ ...w }))
						})),
						shown: hand.result.shown.map((s) => ({ ...s, cards: s.cards.slice() }))
					}
				: null
		};
	}

	const mySeat = hand?.players.find((p) => p.playerId === playerId)?.seat;
	return {
		you: {
			playerId,
			nickname: me?.nickname ?? '',
			seat: me?.seat ?? null,
			isHost: table.hostId === playerId,
			legal: hand && mySeat !== undefined ? legalActions(hand, mySeat) : null
		},
		hostId: table.hostId,
		settings: { ...table.settings },
		seats,
		players,
		hand: handView,
		chat: table.chat.map((c) => ({ ...c })),
		nextHandAt: table.nextHandAt,
		paused: table.paused,
		turn:
			table.turn && hand && !hand.result
				? {
						seat: table.turn.seat,
						deadline: table.turn.deadline,
						remainingMs: table.turn.remainingMs
					}
				: null
	};
}
