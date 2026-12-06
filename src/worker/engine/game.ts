// Table-level game flow: who is dealt in, starting hands, routing actions, settling stacks.
import type { Card } from './deck';
import { applyAction, startHand, type Action, type HandState } from './hand';
import { err, ok, type Player, type Result, type TableState } from './types';

/** Pause after a hand so players can see what happened. */
export const NEXT_HAND_DELAY_MS = 3000;
export const SHOWDOWN_DELAY_MS = 6000;

export function handActive(table: TableState): table is TableState & { hand: HandState } {
	return table.hand !== null && table.hand.result === null;
}

export function dealable(table: TableState): Player[] {
	return table.players.filter((p) => p.seat !== null && p.stack > 0);
}

export function inHand(table: TableState, playerId: string): boolean {
	return handActive(table) && table.hand.players.some((p) => p.playerId === playerId && !p.folded);
}

/** Decide when the next hand starts. Call after every state change. */
export function scheduleNextHand(state: TableState, now: number): TableState {
	const canStart = !handActive(state) && dealable(state).length >= 2;
	if (!canStart) return state.nextHandAt === null ? state : { ...state, nextHandAt: null };
	if (state.nextHandAt !== null) return state;
	const showdown = (state.hand?.result?.shown.length ?? 0) > 0;
	return { ...state, nextHandAt: now + (showdown ? SHOWDOWN_DELAY_MS : NEXT_HAND_DELAY_MS) };
}

export function startNextHand(state: TableState, deck: Card[]): Result<TableState> {
	if (handActive(state)) return err('hand_in_progress', 'A hand is already in progress');
	const players = dealable(state);
	if (players.length < 2) return err('not_enough_players', 'Need at least 2 players with chips');

	const table = structuredClone(state);
	table.handNo += 1;
	table.hand = startHand({
		handNo: table.handNo,
		players: players.map((p) => ({ seat: p.seat!, playerId: p.id, stack: p.stack })),
		prevButton: table.buttonSeat,
		smallBlind: table.settings.smallBlind,
		bigBlind: table.settings.bigBlind,
		deck
	});
	table.buttonSeat = table.hand.buttonSeat;
	table.nextHandAt = null;
	return ok(settleIfDone(table));
}

export function act(state: TableState, playerId: string, action: Action): Result<TableState> {
	if (!handActive(state)) return err('no_hand', 'No hand in progress');
	const seat = state.hand.players.find((p) => p.playerId === playerId)?.seat;
	if (seat === undefined) return err('not_in_hand', 'You are not in this hand');
	const res = applyAction(state.hand, { ...action, seat });
	if (!res.ok) return res;
	return ok(settleIfDone({ ...state, hand: res.state }));
}

/** Once a hand has a result, copy final stacks back to the table. */
function settleIfDone(table: TableState): TableState {
	if (!table.hand?.result) return table;
	const stacks = new Map(table.hand.players.map((p) => [p.playerId, p.stack]));
	return {
		...table,
		players: table.players.map((p) => (stacks.has(p.id) ? { ...p, stack: stacks.get(p.id)! } : p))
	};
}

/** Busted players reload to the starting stack between hands (play chips only). */
export function rebuy(state: TableState, playerId: string): Result<TableState> {
	const player = state.players.find((p) => p.id === playerId);
	if (!player || player.seat === null) return err('not_seated', 'You are not seated');
	if (player.stack > 0) return err('has_chips', 'You still have chips');
	if (handActive(state) && state.hand.players.some((p) => p.playerId === playerId)) {
		return err('in_hand', 'Wait for the hand to finish');
	}
	return ok({
		...state,
		players: state.players.map((p) =>
			p.id === playerId ? { ...p, stack: state.settings.startingStack } : p
		)
	});
}
