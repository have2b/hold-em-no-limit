<script lang="ts">
	import type { ClientMsg, SettingsView, TableView } from '../../src/shared/protocol';
	import SettingsForm from './SettingsForm.svelte';

	let {
		view,
		send,
		onclose
	}: { view: TableView; send: (m: ClientMsg) => void; onclose: () => void } = $props();

	const others = $derived(
		view.seats.flatMap((s, seat) => (s && s.playerId !== view.you.playerId ? [{ ...s, seat }] : []))
	);
</script>

<div class="panel mx-auto mt-4 grid w-full max-w-sm gap-4 rounded-2xl p-4">
	<div class="flex items-center justify-between">
		<h2 class="font-semibold">Host controls</h2>
		<button class="text-sm text-cream-300" onclick={onclose}>Close</button>
	</div>

	<button
		class={view.paused ? 'btn-call' : 'btn bg-rail-900'}
		onclick={() => send({ type: view.paused ? 'resume' : 'pause' })}
	>
		{view.paused ? 'Resume game' : 'Pause game'}
	</button>

	{#if others.length}
		<div class="grid gap-1">
			<h3 class="text-sm text-cream-300">Players</h3>
			{#each others as p (p.playerId)}
				<div class="flex items-center justify-between gap-2 text-sm">
					<span class="truncate">
						{p.nickname} <span class="text-cream-300">· seat {p.seat + 1}</span>
					</span>
					<button
						class="btn-fold px-2 py-1 text-xs"
						onclick={() => {
							if (confirm(`Kick ${p.nickname} from their seat?`)) {
								send({ type: 'kick', playerId: p.playerId });
							}
						}}
					>
						Kick
					</button>
				</div>
			{/each}
		</div>
	{/if}

	<div class="grid gap-2">
		<h3 class="text-sm text-cream-300">Settings (apply from the next hand)</h3>
		<SettingsForm
			initial={view.settings}
			submitLabel="Save settings"
			onsubmit={(settings: SettingsView) => send({ type: 'updateSettings', settings })}
		/>
	</div>
</div>
