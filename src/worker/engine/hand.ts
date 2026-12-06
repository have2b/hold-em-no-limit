// One No-Limit Hold'em hand as a pure state machine: applyAction(state, action) -> Result<state>.
// Every function clones its input; an illegal action returns an error and leaves state untouched.
import type { Card } from './deck';
import { clockwiseFrom } from './seats';
import { showdown } from './showdown';
import { err, ok, type Result } from './types';

export type Street = 'preflop' | 'flop' | 'turn' | 'river' | 'showdown';

export interface HandPlayer {
	seat: number;
	playerId: string;
	/** Chips behind (not yet committed). */
	stack: number;
	hole: Card[];
	committedStreet: number;
	committedTotal: number;
	folded: boolean;
	allIn: boolean;
	/** Has acted since the last bet/raise (posting a blind is not acting). */
	acted: boolean;
	/** `currentBet` right after this player's last action this street; null = not acted yet. */
	facedBet: number | null;
}

export interface PotResult {
	amount: number;
	eligible: number[];
	winners: { seat: number; amount: number }[];
}

export interface HandResult {
	pots: PotResult[];
	/** Hands revealed at showdown. Empty when everyone else folded. */
	shown: { seat: number; cards: Card[]; handName: string }[];
}

/** One line of the hand log, used for hand history. */
export interface LogEntry {
	street: Street;
	seat: number;
	type: Action['type'] | 'sb' | 'bb' | 'leave';
	/** Chips put in by this action. */
	added: number;
	/** Player's street total after the action. */
	to: number;
}

export interface HandState {
	handNo: number;
	smallBlind: number;
	bigBlind: number;
	/** Server-only. Never sent to clients. */
	deck: Card[];
	board: Card[];
	buttonSeat: number;
	sbSeat: number;
	bbSeat: number;
	street: Street;
	/** Players dealt in, sorted by seat. */
	players: HandPlayer[];
	toAct: number | null;
	/** Bumped every time a new decision starts (keys the turn timer). */
	turnSeq: number;
	/** Highest `committedStreet` to match this street. */
	currentBet: number;
	/** Size of the last full bet/raise this street; the next raise must add at least this much. */
	minRaise: number;
	lastAggressor: number | null;
	/** Non-null once the hand is over. */
	result: HandResult | null;
	log: LogEntry[];
}

export type Action =
	| { type: 'fold' }
	| { type: 'check' }
	| { type: 'call' }
	| { type: 'bet'; amount: number }
	| { type: 'raise'; to: number }
	| { type: 'allIn' };

export type SeatAction = Action & { seat: number };

export interface LegalActions {
	fold: boolean;
	check: boolean;
	/** Chips needed to call (capped at stack); 0 = no call possible. */
	call: number;
	/** Legal bet/raise *to* range (bet when currentBet is 0); null = no raise allowed. */
	raise: { min: number; max: number } | null;
	/** Total committed this street after going all-in; 0 = not allowed. */
	allIn: number;
}

export interface Dealt {
	seat: number;
	playerId: string;
	stack: number;
}

export interface StartOptions {
	handNo: number;
	players: Dealt[];
	prevButton: number | null;
	smallBlind: number;
	bigBlind: number;
	/** Shuffled deck. Cards are taken from the front. */
	deck: Card[];
}

// ---------- seat helpers ----------

function bySeat(h: HandState, seat: number): HandPlayer {
	const p = h.players.find((x) => x.seat === seat);
	if (!p) throw new Error(`no player at seat ${seat}`);
	return p;
}

const live = (h: HandState) => h.players.filter((p) => !p.folded);
const canAct = (p: HandPlayer) => !p.folded && !p.allIn;

function othersCanAct(h: HandState, p: HandPlayer): boolean {
	return h.players.some((o) => o !== p && canAct(o));
}

function needsAction(h: HandState, p: HandPlayer): boolean {
	if (!canAct(p)) return false;
	if (p.committedStreet < h.currentBet) return true;
	return !p.acted && othersCanAct(h, p);
}

function put(p: HandPlayer, chips: number): void {
	p.stack -= chips;
	p.committedStreet += chips;
	p.committedTotal += chips;
	if (p.stack === 0) p.allIn = true;
}

function deal(h: HandState, n: number): Card[] {
	const cards = h.deck.splice(0, n);
	if (cards.length !== n) throw new Error('deck exhausted');
	return cards;
}

// ---------- start ----------

export function startHand(opts: StartOptions): HandState {
	const dealt = opts.players.filter((p) => p.stack > 0).sort((a, b) => a.seat - b.seat);
	if (dealt.length < 2) throw new Error('need at least 2 players with chips');

	const players: HandPlayer[] = dealt.map((p) => ({
		seat: p.seat,
		playerId: p.playerId,
		stack: p.stack,
		hole: [],
		committedStreet: 0,
		committedTotal: 0,
		folded: false,
		allIn: false,
		acted: false,
		facedBet: null
	}));

	const buttonSeat =
		opts.prevButton === null ? players[0]!.seat : clockwiseFrom(players, opts.prevButton)[0]!.seat;
	const order = clockwiseFrom(players, buttonSeat); // left of button first, button last
	// Heads-up: the button posts the small blind and acts first preflop.
	const sbSeat = players.length === 2 ? buttonSeat : order[0]!.seat;
	const bbSeat = clockwiseFrom(players, sbSeat)[0]!.seat;

	const h: HandState = {
		handNo: opts.handNo,
		smallBlind: opts.smallBlind,
		bigBlind: opts.bigBlind,
		deck: opts.deck.slice(),
		board: [],
		buttonSeat,
		sbSeat,
		bbSeat,
		street: 'preflop',
		players,
		toAct: null,
		turnSeq: 0,
		currentBet: opts.bigBlind,
		minRaise: opts.bigBlind,
		lastAggressor: null,
		result: null,
		log: []
	};

	// Deal one card at a time starting left of the button.
	for (let round = 0; round < 2; round++) {
		for (const p of order) bySeat(h, p.seat).hole.push(...deal(h, 1));
	}

	const sb = bySeat(h, sbSeat);
	const bb = bySeat(h, bbSeat);
	put(sb, Math.min(opts.smallBlind, sb.stack));
	put(bb, Math.min(opts.bigBlind, bb.stack));
	log(h, sb, 'sb', sb.committedStreet);
	log(h, bb, 'bb', bb.committedStreet);

	advance(h, bbSeat);
	return h;
}

// ---------- rules ----------

function canRaise(h: HandState, p: HandPlayer): boolean {
	const toCall = h.currentBet - p.committedStreet;
	return p.stack > toCall && othersCanAct(h, p) && reopened(h, p);
}

/**
 * A short all-in raise does not reopen betting: a player who already acted may raise again
 * only if the bet grew by at least a full raise since their last action (cumulative).
 */
function reopened(h: HandState, p: HandPlayer): boolean {
	return p.facedBet === null || h.currentBet - p.facedBet >= h.minRaise;
}

/** Give back the part of a live player's top bet nobody matched. A folder's extra is dead money. */
function returnUncalled(h: HandState): void {
	const sorted = [...h.players].sort((a, b) => b.committedStreet - a.committedStreet);
	const [top, second] = sorted;
	if (!top || !second || top.folded) return;
	const excess = top.committedStreet - second.committedStreet;
	if (excess <= 0) return;
	top.committedStreet -= excess;
	top.committedTotal -= excess;
	top.stack += excess;
	top.allIn = false;
	if (h.currentBet > second.committedStreet) h.currentBet = second.committedStreet;
}

export function legalActions(h: HandState, seat: number): LegalActions | null {
	if (h.result || h.toAct !== seat) return null;
	const p = bySeat(h, seat);
	const toCall = Math.max(0, h.currentBet - p.committedStreet);
	const maxTo = p.committedStreet + p.stack;
	const raiseOk = canRaise(h, p);
	const minTo = h.currentBet === 0 ? h.bigBlind : h.currentBet + h.minRaise;
	return {
		fold: true,
		check: toCall === 0,
		call: toCall > 0 ? Math.min(toCall, p.stack) : 0,
		raise: raiseOk ? { min: Math.min(minTo, maxTo), max: maxTo } : null,
		allIn: p.stack > 0 && (p.stack <= toCall || raiseOk) ? maxTo : 0
	};
}

function raiseTo(h: HandState, p: HandPlayer, to: number): void {
	const increment = to - h.currentBet;
	// A full raise sets the new minimum; a short all-in raise does not.
	if (increment >= h.minRaise) h.minRaise = increment;
	h.currentBet = to;
	h.lastAggressor = p.seat;
	for (const o of h.players) if (o !== p && canAct(o)) o.acted = false;
}

const isChips = (n: unknown): n is number => typeof n === 'number' && Number.isSafeInteger(n);

export function applyAction(state: HandState, action: SeatAction): Result<HandState> {
	if (state.result) return err('hand_over', 'The hand is over');
	if (state.toAct !== action.seat) return err('not_your_turn', 'It is not your turn');

	const h = structuredClone(state);
	const p = bySeat(h, action.seat);
	const toCall = h.currentBet - p.committedStreet;
	const maxTo = p.committedStreet + p.stack;

	switch (action.type) {
		case 'fold':
			p.folded = true;
			break;

		case 'check':
			if (toCall > 0) return err('cannot_check', 'You must call, raise or fold');
			break;

		case 'call':
			if (toCall <= 0) return err('nothing_to_call', 'Nothing to call; check instead');
			put(p, Math.min(toCall, p.stack));
			break;

		case 'bet': {
			const { amount } = action;
			if (h.currentBet > 0) return err('cannot_bet', 'There is already a bet; raise instead');
			if (!isChips(amount) || amount <= 0) return err('bad_amount', 'Invalid amount');
			if (amount > p.stack) return err('bad_amount', 'Not enough chips');
			if (!canRaise(h, p)) return err('cannot_raise', 'Betting is not allowed now');
			if (amount < h.bigBlind && amount < p.stack) {
				return err('bet_too_small', `Minimum bet is ${h.bigBlind}`);
			}
			put(p, amount);
			raiseTo(h, p, p.committedStreet);
			break;
		}

		case 'raise': {
			const { to } = action;
			if (h.currentBet === 0) return err('cannot_raise', 'Nothing to raise; bet instead');
			if (!isChips(to)) return err('bad_amount', 'Invalid amount');
			if (!canRaise(h, p)) return err('cannot_raise', 'You can only call or fold');
			if (to > maxTo) return err('bad_amount', 'Not enough chips');
			if (to <= h.currentBet) return err('raise_too_small', 'Raise must exceed the current bet');
			if (to < h.currentBet + h.minRaise && to !== maxTo) {
				return err('raise_too_small', `Minimum raise is to ${h.currentBet + h.minRaise}`);
			}
			put(p, to - p.committedStreet);
			raiseTo(h, p, to);
			break;
		}

		case 'allIn': {
			if (p.stack === 0) return err('bad_amount', 'No chips left');
			if (maxTo <= h.currentBet) {
				put(p, p.stack); // all-in call for the same or less
			} else {
				if (!canRaise(h, p)) return err('cannot_raise', 'You can only call or fold');
				put(p, p.stack);
				raiseTo(h, p, maxTo);
			}
			break;
		}

		default:
			return err('bad_action', 'Unknown action');
	}

	p.acted = true;
	p.facedBet = h.currentBet;
	log(
		h,
		p,
		action.type,
		p.committedTotal - state.players.find((x) => x.seat === p.seat)!.committedTotal
	);
	advance(h, p.seat);
	return ok(h);
}

/**
 * A player leaves (stand, disconnect kick, timeout) mid-hand: folded immediately, even out of
 * turn. Their committed chips stay in the pot. If it was their turn, action moves on.
 */
export function foldPlayer(state: HandState, seat: number): HandState {
	const p0 = state.players.find((p) => p.seat === seat);
	if (state.result || !p0 || p0.folded) return state;
	const h = structuredClone(state);
	const p = bySeat(h, seat);
	p.folded = true;
	p.acted = true;
	log(h, p, 'leave', 0);
	const actor = h.toAct === null ? null : bySeat(h, h.toAct);
	if (h.toAct === seat || live(h).length === 1 || (actor && !needsAction(h, actor))) {
		advance(h, h.toAct ?? seat);
	}
	return h;
}

function log(h: HandState, p: HandPlayer, type: LogEntry['type'], added: number): void {
	h.log.push({ street: h.street, seat: p.seat, type, added, to: p.committedStreet });
}

// ---------- flow ----------

function advance(h: HandState, fromSeat: number): void {
	const remaining = live(h);
	if (remaining.length === 1) return finishUncontested(h, remaining[0]!);
	const next = clockwiseFrom(h.players, fromSeat).find((p) => needsAction(h, p));
	if (next) {
		h.toAct = next.seat;
		h.turnSeq++;
		return;
	}
	closeStreet(h);
}

const NEXT: Record<Street, Street> = {
	preflop: 'flop',
	flop: 'turn',
	turn: 'river',
	river: 'showdown',
	showdown: 'showdown'
};

function closeStreet(h: HandState): void {
	h.toAct = null;
	returnUncalled(h);
	const actors = h.players.filter(canAct).length;
	if (h.street === 'river' || actors <= 1) {
		// No more betting possible: run out the board, then showdown.
		while (h.board.length < 5) dealStreet(h);
		return finishShowdown(h);
	}
	dealStreet(h);
	for (const p of h.players) {
		p.committedStreet = 0;
		p.acted = false;
		p.facedBet = null;
	}
	h.currentBet = 0;
	h.minRaise = h.bigBlind;
	h.toAct = clockwiseFrom(h.players, h.buttonSeat).find((p) => needsAction(h, p))?.seat ?? null;
	if (h.toAct === null) closeStreet(h);
	else h.turnSeq++;
}

function dealStreet(h: HandState): void {
	deal(h, 1); // burn
	h.board.push(...deal(h, h.board.length === 0 ? 3 : 1));
	h.street = NEXT[h.street];
}

function finishUncontested(h: HandState, winner: HandPlayer): void {
	returnUncalled(h);
	const amount = h.players.reduce((sum, p) => sum + p.committedTotal, 0);
	winner.stack += amount;
	h.toAct = null;
	h.result = {
		pots: [{ amount, eligible: [winner.seat], winners: [{ seat: winner.seat, amount }] }],
		shown: []
	};
}

function finishShowdown(h: HandState): void {
	h.street = 'showdown';
	h.toAct = null;
	h.result = showdown(h);
	for (const pot of h.result.pots) {
		for (const w of pot.winners) bySeat(h, w.seat).stack += w.amount;
	}
}

/** Total chips committed by everyone this hand. */
export function potTotal(h: HandState): number {
	return h.players.reduce((sum, p) => sum + p.committedTotal, 0);
}
