import { DurableObject } from 'cloudflare:workers';
import { randomId } from '../shared/ids';
import {
	isActionMsg,
	parseClientMsg,
	type ClientMsg,
	type HandHistoryEntry,
	type ServerMsg
} from '../shared/protocol';
import { shuffledDeck } from './engine/deck';
import {
	IDLE_MS,
	act,
	expireTurn,
	kick,
	nextAlarm,
	pause,
	rebuy,
	resume,
	sitIn,
	standUp,
	startNextHand,
	tick
} from './engine/game';
import { chat } from './engine/chat';
import { HISTORY_KEEP, handRecord } from './engine/history';
import { join, setConnected, sit, updateSettings } from './engine/room';
import { newTable, type Result, type TableState } from './engine/types';
import { viewFor } from './engine/view';

interface Attachment {
	playerId: string | null;
}

const STATE_KEY = 'table';

// Per-socket token bucket against floods (each message counts toward the Free plan budget).
// In memory only: it resets when the object hibernates, which is fine.
const RATE_PER_SEC = 5;
const BURST = 10;

export class Table extends DurableObject<Env> {
	private table: TableState = newTable();
	private buckets = new WeakMap<WebSocket, { tokens: number; at: number }>();

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		// Runs on every wake-up from hibernation, so state must come from storage, not memory.
		void ctx.blockConcurrencyWhile(async () => {
			const stored = await ctx.storage.get<TableState>(STATE_KEY);
			this.table = stored ? migrate(stored) : newTable();
			this.createHistoryTable();
		});
	}

	fetch(): Response {
		const { 0: client, 1: server } = new WebSocketPair();
		this.ctx.acceptWebSocket(server);
		attach(server, { playerId: null });
		return new Response(null, { status: 101, webSocket: client });
	}

	async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
		if (typeof raw !== 'string' || !this.allow(ws)) return;
		const msg = parseClientMsg(raw);
		if (!msg) return send(ws, { type: 'error', code: 'bad_message', message: 'Bad message' });

		if (msg.type === 'join') return this.onJoin(ws, msg);

		const { playerId } = attachment(ws);
		if (!playerId) return send(ws, { type: 'error', code: 'not_joined', message: 'Join first' });
		if (msg.type === 'getHistory') return send(ws, { type: 'history', hands: this.history() });
		await this.commit(ws, this.applyIntent(playerId, msg, Date.now()));
	}

	async webSocketClose(ws: WebSocket): Promise<void> {
		const { playerId } = attachment(ws);
		if (!playerId) return;
		const stillOpen = this.ctx
			.getWebSockets()
			.some((other) => other !== ws && attachment(other).playerId === playerId);
		if (stillOpen) return;
		this.table = setConnected(this.table, playerId, false);
		await this.save();
		this.broadcast();
	}

	webSocketError(ws: WebSocket): Promise<void> {
		return this.webSocketClose(ws);
	}

	/** One alarm drives everything: turn timeouts, dealing the next hand, idle clean-up. */
	async alarm(): Promise<void> {
		const now = Date.now();
		let t = this.table;

		if (now >= t.lastActivityAt + IDLE_MS) {
			if (this.ctx.getWebSockets().length === 0) {
				await this.ctx.storage.deleteAlarm();
				await this.ctx.storage.deleteAll();
				this.table = newTable();
				this.createHistoryTable();
				return;
			}
			t = { ...t, lastActivityAt: now }; // someone is still connected: keep the room
		}

		t = expireTurn(t, now);
		if (t.nextHandAt !== null && t.nextHandAt <= now) {
			const res = startNextHand(t, shuffledDeck());
			t = res.ok ? res.state : { ...t, nextHandAt: null };
		}

		const changed = t !== this.table;
		this.table = t;
		await this.save(now);
		if (changed) this.broadcast();
	}

	private applyIntent(
		playerId: string,
		msg: Exclude<ClientMsg, { type: 'join' | 'getHistory' }>,
		now: number
	): Result<TableState> {
		if (isActionMsg(msg)) return act(this.table, playerId, msg);
		switch (msg.type) {
			case 'sit':
				return sit(this.table, playerId, msg.seat);
			case 'stand':
				return standUp(this.table, playerId);
			case 'rebuy':
				return rebuy(this.table, playerId);
			case 'sitIn':
				return sitIn(this.table, playerId);
			case 'updateSettings':
				return updateSettings(this.table, playerId, msg.settings);
			case 'kick':
				return kick(this.table, playerId, String(msg.playerId));
			case 'pause':
				return pause(this.table, playerId, now);
			case 'resume':
				return resume(this.table, playerId, now);
			case 'chat':
				return chat(this.table, playerId, msg.text, now);
		}
	}

	private async onJoin(ws: WebSocket, msg: Extract<ClientMsg, { type: 'join' }>): Promise<void> {
		const res = join(
			this.table,
			{
				nickname: String(msg.nickname ?? ''),
				token: typeof msg.playerToken === 'string' ? msg.playerToken : undefined,
				settings: msg.settings
			},
			{ id: randomId(), token: randomId() }
		);
		if (!res.ok) return send(ws, { type: 'error', code: res.code, message: res.message });

		const { table, player } = res.state;
		this.table = { ...table, lastActivityAt: Date.now() };
		// One live socket per player: a new tab or reconnect replaces the old one.
		for (const other of this.ctx.getWebSockets()) {
			if (other !== ws && attachment(other).playerId === player.id) {
				attach(other, { playerId: null });
				other.close(4000, 'Replaced by a newer connection');
			}
		}
		attach(ws, { playerId: player.id });
		await this.save();
		send(ws, { type: 'joined', playerId: player.id, playerToken: player.token });
		this.broadcast();
	}

	private async commit(ws: WebSocket, res: Result<TableState>): Promise<void> {
		if (!res.ok) return send(ws, { type: 'error', code: res.code, message: res.message });
		this.table = { ...res.state, lastActivityAt: Date.now() };
		await this.save();
		this.broadcast();
	}

	/** Persist, and point the single alarm at the earliest pending timer. */
	private async save(now = Date.now()): Promise<void> {
		this.table = tick(this.table, now);
		this.recordHistory(now);
		await this.ctx.storage.put(STATE_KEY, this.table);
		const at = nextAlarm(this.table);
		if ((await this.ctx.storage.getAlarm()) !== at) await this.ctx.storage.setAlarm(at);
	}

	/** One message per socket per state change; each socket gets its own redacted view. */
	private broadcast(): void {
		const serverTime = Date.now();
		for (const ws of this.ctx.getWebSockets()) {
			const { playerId } = attachment(ws);
			if (playerId) send(ws, { type: 'state', view: viewFor(this.table, playerId), serverTime });
		}
	}

	private createHistoryTable(): void {
		this.ctx.storage.sql.exec(
			'CREATE TABLE IF NOT EXISTS hands (hand_no INTEGER PRIMARY KEY, data TEXT NOT NULL)'
		);
	}

	/** Append the finished hand once, keep the last HISTORY_KEEP. */
	private recordHistory(now: number): void {
		const record = handRecord(this.table, now);
		if (!record || record.handNo <= this.table.historyHandNo) return;
		const sql = this.ctx.storage.sql;
		sql.exec(
			'INSERT OR REPLACE INTO hands (hand_no, data) VALUES (?, ?)',
			record.handNo,
			JSON.stringify(record)
		);
		sql.exec('DELETE FROM hands WHERE hand_no <= ?', record.handNo - HISTORY_KEEP);
		this.table = { ...this.table, historyHandNo: record.handNo };
	}

	private history(): HandHistoryEntry[] {
		return this.ctx.storage.sql
			.exec<{ data: string }>('SELECT data FROM hands ORDER BY hand_no DESC LIMIT 50')
			.toArray()
			.map((row) => JSON.parse(row.data) as HandHistoryEntry);
	}

	private allow(ws: WebSocket): boolean {
		const now = Date.now();
		const b = this.buckets.get(ws) ?? { tokens: BURST, at: now };
		b.tokens = Math.min(BURST, b.tokens + ((now - b.at) / 1000) * RATE_PER_SEC);
		b.at = now;
		this.buckets.set(ws, b);
		if (b.tokens < 1) return false;
		b.tokens -= 1;
		return true;
	}
}

/** Fill in fields added after a room was first stored. */
function migrate(stored: TableState): TableState {
	const table = { ...newTable(), ...stored };
	if (table.hand) {
		table.hand = { ...table.hand, turnSeq: table.hand.turnSeq ?? 0, log: table.hand.log ?? [] };
	}
	return table;
}

function attachment(ws: WebSocket): Attachment {
	return (ws.deserializeAttachment() as Attachment | null) ?? { playerId: null };
}

function attach(ws: WebSocket, a: Attachment): void {
	ws.serializeAttachment(a);
}

function send(ws: WebSocket, msg: ServerMsg): void {
	try {
		ws.send(JSON.stringify(msg));
	} catch {
		// socket already closing
	}
}
