import { ROOM_ID_PATTERN } from '../shared/ids';

export { Table } from './table';

export default {
	async fetch(request, env): Promise<Response> {
		const url = new URL(request.url);
		if (url.pathname.startsWith('/ws/')) {
			const roomId = url.pathname.slice('/ws/'.length);
			if (!ROOM_ID_PATTERN.test(roomId)) return new Response('Bad room id', { status: 400 });
			if (request.headers.get('Upgrade') !== 'websocket') {
				return new Response('Expected WebSocket upgrade', { status: 426 });
			}
			const stub = env.TABLE.get(env.TABLE.idFromName(roomId));
			return stub.fetch(request);
		}
		// `run_worker_first` only sends /ws/* here; anything else goes to the SPA.
		return env.ASSETS.fetch(request);
	}
} satisfies ExportedHandler<Env>;
