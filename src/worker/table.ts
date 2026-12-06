import { DurableObject } from 'cloudflare:workers';
import { parseClientMsg, type ServerMsg } from '../shared/protocol';

export class Table extends DurableObject<Env> {
	fetch(request: Request): Response {
		const roomId = new URL(request.url).pathname.split('/').pop() ?? '';
		const { 0: client, 1: server } = new WebSocketPair();
		this.ctx.acceptWebSocket(server);
		server.serializeAttachment({ roomId });
		return new Response(null, { status: 101, webSocket: client });
	}

	webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer): void {
		if (typeof raw !== 'string') return;
		const msg = parseClientMsg(raw);
		if (!msg) return;
		if (msg.type === 'hello') {
			const { roomId } = ws.deserializeAttachment() as { roomId: string };
			send(ws, { type: 'welcome', roomId });
		}
	}

	webSocketClose(ws: WebSocket, code: number): void {
		ws.close(code, 'closing');
	}
}

function send(ws: WebSocket, msg: ServerMsg): void {
	ws.send(JSON.stringify(msg));
}
