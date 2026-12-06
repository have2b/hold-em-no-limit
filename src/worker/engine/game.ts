// Table-level game flow: who is dealt in, starting hands, routing actions, settling stacks.
import type { Card } from './deck';
import { applyAction, foldPlayer, startHand, type Action, type HandState } from './hand';
import { timeoutAction } from './timeout';
import { err, ok, type Player, type Result, type TableState } from './types';

/** Pause after a hand so players can see what happened. */
export const NEXT_HAND_DELAY_MS = 3000;
export const SHOWDOWN_DELAY_MS = 6000;
/** Consecutive timeouts before a player is sat out. */
export const SIT_OUT_AFTER_TIMEOUTS = 2;
/** Rooms with no activity for this long are deleted (when nobody is connected). */
export const IDLE_MS = 24 * 60 * 60 * 1000;

export function handActive(table: TableState): table is TableState & { hand: HandState } {
	return table.hand !== null && table.hand.result === null;
}

export function dealable(table: TableState): Player[] {
	return table.players.filter((p) => p.seat !== null && p.stack > 0 && !p.sittingOut);
}

export function inHand(table: TableState, playerId: string): boolean {
	return handActive(table) && table.hand.players.some((p) => p.playerId === playerId && !p.folded);
}

/** Keep derived timers (turn clock, next hand) in sync. Call after every state change. */
export function tick(state: TableState, now: number): TableState {
	return scheduleNextHand(syncTurn(state, now), now);
}

/** Start a fresh turn clock whenever a new decision begins. */
export function syncTurn(state: TableState, now: number): TableState {
	const seat = handActive(state) ? state.hand.toAct : null;
	if (!handActive(state) || seat === null) {
		return state.turn === null ? state : { ...state, turn: null };
	}
	const h = state.hand;
	const cur = state.turn;
	if (cur && cur.handNo === h.handNo && cur.seq === h.turnSeq) return state;
	const ms = state.settings.turnSeconds * 1000;
	return {
		...state,
		turn: {
			handNo: h.handNo,
			seq: h.turnSeq,
			seat,
			deadline: state.paused ? null : now + ms,
			remainingMs: state.paused ? ms : null
		}
	};
}

/** Earliest time the Durable Object alarm must fire. One alarm serves every timer. */
export function nextAlarm(state: TableState): number {
	const times = [state.nextHandAt, state.turn?.deadline ?? null, state.lastActivityAt + IDLE_MS];
	return Math.min(...times.filter((t): t is number => t !== null));
}

/**
 * Turn timeout: auto-check if legal, otherwise auto-fold. Ignores stale timers (the decision they
 * were set for has already happened). Repeated timeouts sit the player out.
 */
export function expireTurn(state: TableState, now: number): TableState {
	const turn = state.turn;
	if (!handActive(state) || !turn || turn.deadline === null || turn.deadline > now) return state;
	if (turn.handNo !== state.hand.handNo || turn.seq !== state.hand.turnSeq) return state;
	const action = timeoutAction(state.hand);
	if (!action) return state;
	const res = applyAction(state.hand, { ...action, seat: turn.seat });
	if (!res.ok) return state;
	const playerId = state.hand.players.find((p) => p.seat === turn.seat)?.playerId;
	const players = state.players.map((p) => {
		if (p.id !== playerId) return p;
		const timeouts = (p.timeouts ?? 0) + 1;
		return { ...p, timeouts, sittingOut: !!p.sittingOut || timeouts >= SIT_OUT_AFTER_TIMEOUTS };
	});
	return settleIfDone({ ...state, hand: res.state, players, turn: null });
}

/** Decide when the next hand starts. */
export function scheduleNextHand(state: TableState, now: number): TableState {
	const canStart = !state.paused && !handActive(state) && dealable(state).length >= 2;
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
	if (state.paused) return err('paused', 'The game is paused');
	const seat = state.hand.players.find((p) => p.playerId === playerId)?.seat;
	if (seat === undefined) return err('not_in_hand', 'You are not in this hand');
	const res = applyAction(state.hand, { ...action, seat });
	if (!res.ok) return res;
	const players = state.players.map((p) => (p.id === playerId ? { ...p, timeouts: 0 } : p));
	return ok(settleIfDone({ ...state, hand: res.state, players }));
}

/** Once a hand has a result, copy final stacks back and free seats of players who left. */
function settleIfDone(table: TableState): TableState {
	if (!table.hand?.result) return table;
	const stacks = new Map(table.hand.players.map((p) => [p.playerId, p.stack]));
	return {
		...table,
		players: table.players.map((p) => {
			const stack = stacks.get(p.id) ?? p.stack;
			return p.leaveAfterHand
				? { ...p, stack, seat: null, leaveAfterHand: false }
				: { ...p, stack };
		})
	};
}

/**
 * Stand up. Mid-hand this folds the player immediately (even out of turn); their chips stay in
 * the pot and the seat is freed when the hand ends. Also used for kicks.
 */
export function standUp(state: TableState, playerId: string): Result<TableState> {
	const player = state.players.find((p) => p.id === playerId);
	if (!player) return err('not_joined', 'Join the room first');
	if (player.seat === null) return err('not_seated', 'You are not seated');

	const dealt = handActive(state) && state.hand.players.find((p) => p.playerId === playerId);
	if (!handActive(state) || !dealt) {
		return ok({
			...state,
			players: state.players.map((p) =>
				p.id === playerId ? { ...p, seat: null, sittingOut: false, timeouts: 0 } : p
			)
		});
	}
	return ok(
		settleIfDone({
			...state,
			hand: foldPlayer(state.hand, dealt.seat),
			players: state.players.map((p) =>
				p.id === playerId ? { ...p, leaveAfterHand: true, sittingOut: false, timeouts: 0 } : p
			)
		})
	);
}

/** Back from sitting out: dealt in from the next hand. */
export function sitIn(state: TableState, playerId: string): Result<TableState> {
	const player = state.players.find((p) => p.id === playerId);
	if (!player || player.seat === null) return err('not_seated', 'You are not seated');
	if (!player.sittingOut) return err('not_sitting_out', 'You are already playing');
	return ok({
		...state,
		players: state.players.map((p) =>
			p.id === playerId ? { ...p, sittingOut: false, timeouts: 0 } : p
		)
	});
}

/** Host only: remove a player from their seat (folds them if they are in the hand). */
export function kick(state: TableState, hostId: string, targetId: string): Result<TableState> {
	if (state.hostId !== hostId) return err('not_host', 'Only the host can kick players');
	if (hostId === targetId) return err('bad_target', 'You cannot kick yourself');
	const target = state.players.find((p) => p.id === targetId);
	if (!target || target.seat === null) return err('not_seated', 'That player is not seated');
	return standUp(state, targetId);
}

/** Host only. Between hands: no new hand starts. Mid-hand: the turn clock freezes, no betting. */
export function pause(state: TableState, hostId: string, now: number): Result<TableState> {
	if (state.hostId !== hostId) return err('not_host', 'Only the host can pause');
	if (state.paused) return err('already_paused', 'Already paused');
	const turn = state.turn;
	return ok({
		...state,
		paused: true,
		nextHandAt: null,
		turn:
			turn && turn.deadline !== null
				? { ...turn, deadline: null, remainingMs: Math.max(0, turn.deadline - now) }
				: turn
	});
}

export function resume(state: TableState, hostId: string, now: number): Result<TableState> {
	if (state.hostId !== hostId) return err('not_host', 'Only the host can resume');
	if (!state.paused) return err('not_paused', 'Not paused');
	const turn = state.turn;
	return ok({
		...state,
		paused: false,
		turn:
			turn && turn.remainingMs !== null
				? { ...turn, deadline: now + turn.remainingMs, remainingMs: null }
				: turn
	});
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
