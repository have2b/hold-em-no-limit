<script lang="ts">
	import type { ServerMsg } from '../src/shared/protocol';

	let status = $state('connecting…');

	$effect(() => {
		const proto = location.protocol === 'https:' ? 'wss' : 'ws';
		const ws = new WebSocket(`${proto}://${location.host}/ws/hello-table-0000000`);
		ws.onopen = () => ws.send(JSON.stringify({ type: 'hello' }));
		ws.onmessage = (e: MessageEvent<string>) => {
			const msg = JSON.parse(e.data) as ServerMsg;
			if (msg.type === 'welcome') status = `connected to ${msg.roomId}`;
		};
		ws.onclose = () => (status = 'disconnected');
		return () => ws.close();
	});
</script>

<main class="felt grid min-h-screen place-items-center p-6">
	<div class="panel rounded-2xl p-8 text-center">
		<h1 class="text-3xl font-bold">No-Limit Hold'em</h1>
		<p class="mt-2 text-cream-300">{status}</p>
	</div>
</main>
