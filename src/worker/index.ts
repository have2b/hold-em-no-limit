export { Table } from './table';

const WS_ROUTE = /^\/ws\/([A-Za-z0-9_-]{16,64})$/;

export default {
	async fetch(request, env): Promise<Response> {
		const url = new URL(request.url);
		const match = WS_ROUTE.exec(url.pathname);
		if (match) {
			if (request.headers.get('Upgrade') !== 'websocket') {
				return new Response('Expected WebSocket upgrade', { status: 426 });
			}
			const roomId = match[1] ?? '';
			const stub = env.TABLE.get(env.TABLE.idFromName(roomId));
			return stub.fetch(request);
		}
		// `run_worker_first` only sends /ws/* here; anything else is an unknown route.
		return env.ASSETS.fetch(request);
	}
} satisfies ExportedHandler<Env>;
