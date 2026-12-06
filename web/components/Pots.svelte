<script lang="ts">
	import type { HandView } from '../../src/shared/protocol';

	let { hand }: { hand: HandView } = $props();

	const label = (i: number) => (i === 0 ? 'Main pot' : `Side pot ${i}`);
</script>

<div class="flex flex-wrap justify-center gap-1.5 text-sm">
	{#if hand.pots.length <= 1}
		<div class="rounded-full bg-rail-900/70 px-3 py-1 font-semibold">
			Pot {hand.pot.toLocaleString()}
		</div>
	{:else}
		{#each hand.pots as pot, i (i)}
			<div
				class={[
					'rounded-full px-3 py-1 font-semibold',
					i === 0 ? 'bg-rail-900/80' : 'bg-rail-900/60 text-cream-300'
				]}
			>
				{label(i)}
				{pot.amount.toLocaleString()}
			</div>
		{/each}
	{/if}
</div>
