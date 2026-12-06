<script lang="ts">
	import type { ChatView } from '../../src/shared/protocol';

	let { messages, onsend }: { messages: ChatView[]; onsend: (text: string) => void } = $props();

	let text = $state('');
	let list: HTMLDivElement | undefined = $state();

	$effect(() => {
		void messages.length;
		if (list) list.scrollTop = list.scrollHeight;
	});

	function submit(e: SubmitEvent) {
		e.preventDefault();
		const t = text.trim();
		if (!t) return;
		onsend(t);
		text = '';
	}

	const time = (at: number) =>
		new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
</script>

<div class="flex h-full flex-col gap-2">
	<div bind:this={list} class="flex-1 space-y-1 overflow-y-auto text-sm">
		{#each messages as m (m.id)}
			<!-- Plain text interpolation: Svelte escapes it, so chat can never inject HTML. -->
			<p class="break-words">
				<span class="text-xs text-cream-300">{time(m.at)}</span>
				<span class="font-semibold text-brass-400">{m.nickname}</span>
				{m.text}
			</p>
		{:else}
			<p class="text-cream-300">No messages yet.</p>
		{/each}
	</div>
	<form class="flex gap-2" onsubmit={submit}>
		<input
			class="flex-1 field py-1"
			maxlength="200"
			placeholder="Say something…"
			bind:value={text}
		/>
		<button class="btn-bet px-3 py-1" type="submit">Send</button>
	</form>
</div>
