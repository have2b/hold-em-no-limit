import { DurableObject } from 'cloudflare:workers';
import { randomId } from '../shared/ids';
import { isActionMsg, parseClientMsg, type ClientMsg, type ServerMsg } from '../shared/protocol';
import { shuffledDeck } from './engine/deck';
import { act, rebuy, scheduleNextHand, standUp, startNextHand } from './engine/game';
import { join, setConnected, sit, updateSettings } from './engine/room';
import { newTable, type Result, type TableState } from './engine/types';
import { viewFor } from './engine/view';

interface Attachment {
	playerId: string | null;
}

const STATE_KEY = 'table';

export class Table extends DurableObject<Env> {
	private table: TableState = newTable();

	constructor(ctx: DurableObjectState, env: Env) {
		super(ctx, env);
		// Runs on every wake-up from hibernation, so state must come from storage, not memory.
		void ctx.blockConcurrencyWhile(async () => {
			this.table = (await ctx.storage.get<TableState>(STATE_KEY)) ?? newTable();
		});
	}

	fetch(): Response {
		const { 0: client, 1: server } = new WebSocketPair();
		this.ctx.acceptWebSocket(server);
		attach(server, { playerId: null });
		return new Response(null, { status: 101, webSocket: client });
	}

	async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): Promise<void> {
		if (typeof raw !== 'string') return;
		const msg = parseClientMsg(raw);
		if (!msg) return send(ws, { type: 'error', code: 'bad_message', message: 'Bad message' });

		if (msg.type === 'join') return this.onJoin(ws, msg);

		const { playerId } = attachment(ws);
		if (!playerId) return send(ws, { type: 'error', code: 'not_joined', message: 'Join first' });
		await this.commit(ws, this.applyIntent(playerId, msg));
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

	/** Alarm = "deal the next hand now" (phase 04 adds turn timeouts to the same alarm). */
	async alarm(): Promise<void> {
		const at = this.table.nextHandAt;
		if (at === null) return;
		if (at > Date.now()) return void (await this.ctx.storage.setAlarm(at));
		const res = startNextHand(this.table, shuffledDeck());
		if (res.ok) this.table = res.state;
		else this.table = { ...this.table, nextHandAt: null };
		await this.save();
		this.broadcast();
	}

	private applyIntent(
		playerId: string,
		msg: Exclude<ClientMsg, { type: 'join' }>
	): Result<TableState> {
		if (isActionMsg(msg)) return act(this.table, playerId, msg);
		switch (msg.type) {
			case 'sit':
				return sit(this.table, playerId, msg.seat);
			case 'stand':
				return standUp(this.table, playerId);
			case 'rebuy':
				return rebuy(this.table, playerId);
			case 'updateSettings':
				return updateSettings(this.table, playerId, msg.settings);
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
		this.table = table;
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
		this.table = res.state;
		await this.save();
		this.broadcast();
	}

	/** Persist, and keep the alarm in sync with the next scheduled event. */
	private async save(): Promise<void> {
		this.table = scheduleNextHand(this.table, Date.now());
		await this.ctx.storage.put(STATE_KEY, this.table);
		const at = this.table.nextHandAt;
		if (at === null) await this.ctx.storage.deleteAlarm();
		else if ((await this.ctx.storage.getAlarm()) !== at) await this.ctx.storage.setAlarm(at);
	}

	/** One message per socket per state change; each socket gets its own redacted view. */
	private broadcast(): void {
		for (const ws of this.ctx.getWebSockets()) {
			const { playerId } = attachment(ws);
			if (playerId) send(ws, { type: 'state', view: viewFor(this.table, playerId) });
		}
	}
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
