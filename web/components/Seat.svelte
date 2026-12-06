<script lang="ts">
	import type { SeatView } from '../../src/shared/protocol';

	let {
		seat,
		index,
		isYou,
		canSit,
		onsit
	}: {
		seat: SeatView | null;
		index: number;
		isYou: boolean;
		canSit: boolean;
		onsit: (seat: number) => void;
	} = $props();
</script>

{#if seat}
	<div
		class={[
			'panel min-w-28 rounded-xl px-3 py-2 text-center',
			isYou && 'ring-2 ring-brass-400',
			!seat.connected && 'opacity-60'
		]}
	>
		<div class="truncate text-sm font-semibold">{seat.nickname}</div>
		<div class="text-xs text-cream-300">{seat.stack.toLocaleString()}</div>
		{#if !seat.connected}<div class="text-[10px] text-cream-300">offline</div>{/if}
	</div>
{:else if canSit}
	<button
		class="rounded-xl border border-dashed border-brass-400 px-3 py-2 text-sm text-cream-100 hover:bg-rail-700"
		onclick={() => onsit(index)}
	>
		Sit here
	</button>
{:else}
	<div class="rounded-xl border border-dashed border-cream-300/40 px-3 py-2 text-xs text-cream-300">
		Empty
	</div>
{/if}
