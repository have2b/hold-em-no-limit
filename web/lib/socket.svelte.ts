import type {
	ClientMsg,
	HandHistoryEntry,
	ServerMsg,
	SettingsView,
	TableView
} from '../../src/shared/protocol';
import { storage } from './storage';

type Status = 'idle' | 'connecting' | 'open' | 'reconnecting' | 'replaced';

/** One WebSocket to one room. Reconnects with backoff and re-joins with the stored token. */
export class TableConnection {
	view = $state<TableView | null>(null);
	status = $state<Status>('idle');
	error = $state<string | null>(null);
	history = $state<HandHistoryEntry[] | null>(null);
	/** serverTime - Date.now(), so countdowns use the server's clock. */
	clockOffset = 0;

	private ws: WebSocket | null = null;
	private joinMsg: Extract<ClientMsg, { type: 'join' }> | null = null;
	private attempts = 0;
	private stopped = false;
	private retryTimer: ReturnType<typeof setTimeout> | undefined;
	private errorTimer: ReturnType<typeof setTimeout> | undefined;

	constructor(readonly roomId: string) {}

	/** Returns true if we have a token and can reconnect without asking for a nickname. */
	resume(): boolean {
		const token = storage.getToken(this.roomId);
		if (!token) return false;
		this.joinMsg = { type: 'join', nickname: storage.getNickname(), playerToken: token };
		this.open();
		return true;
	}

	join(nickname: string, settings?: SettingsView): void {
		storage.setNickname(nickname);
		this.joinMsg = {
			type: 'join',
			nickname,
			playerToken: storage.getToken(this.roomId) ?? undefined,
			settings
		};
		if (this.ws?.readyState === WebSocket.OPEN) this.send(this.joinMsg);
		else this.open();
	}

	serverNow(): number {
		return Date.now() + this.clockOffset;
	}

	send(msg: ClientMsg): void {
		if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
	}

	close(): void {
		this.stopped = true;
		clearTimeout(this.retryTimer);
		this.ws?.close();
	}

	private open(): void {
		if (this.stopped) return;
		this.status = this.attempts === 0 ? 'connecting' : 'reconnecting';
		const proto = location.protocol === 'https:' ? 'wss' : 'ws';
		const ws = new WebSocket(`${proto}://${location.host}/ws/${this.roomId}`);
		this.ws = ws;
		ws.onopen = () => {
			this.attempts = 0;
			this.status = 'open';
			if (this.joinMsg) this.send(this.joinMsg);
		};
		ws.onmessage = (e: MessageEvent<string>) => this.onMessage(JSON.parse(e.data) as ServerMsg);
		ws.onclose = (e) => {
			if (this.ws !== ws) return;
			if (e.code === 4000) {
				this.status = 'replaced';
				return;
			}
			if (this.stopped) return;
			this.status = 'reconnecting';
			const delay = Math.min(1000 * 2 ** this.attempts++, 15_000);
			this.retryTimer = setTimeout(() => this.open(), delay);
		};
	}

	private onMessage(msg: ServerMsg): void {
		switch (msg.type) {
			case 'joined':
				storage.setToken(this.roomId, msg.playerToken);
				if (this.joinMsg) this.joinMsg = { ...this.joinMsg, playerToken: msg.playerToken };
				this.error = null;
				break;
			case 'state':
				this.clockOffset = msg.serverTime - Date.now();
				this.view = msg.view;
				break;
			case 'history':
				this.history = msg.hands;
				break;
			case 'error':
				this.error = msg.message;
				clearTimeout(this.errorTimer);
				this.errorTimer = setTimeout(() => (this.error = null), 4000);
				break;
		}
	}
}
