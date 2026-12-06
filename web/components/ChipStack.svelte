<script lang="ts">
	// Chips coloured by denomination (see the palette in plans/phase-00-foundation).
	let { amount, max = 6 }: { amount: number; max?: number } = $props();

	const DENOMS = [
		{ value: 500, cls: 'bg-chip-purple' },
		{ value: 100, cls: 'bg-chip-black' },
		{ value: 25, cls: 'bg-chip-green' },
		{ value: 10, cls: 'bg-chip-blue' },
		{ value: 5, cls: 'bg-chip-red' },
		{ value: 1, cls: 'bg-chip-white' }
	];

	const chips = $derived.by(() => {
		const out: string[] = [];
		let left = amount;
		for (const d of DENOMS) {
			while (left >= d.value && out.length < max) {
				out.push(d.cls);
				left -= d.value;
			}
		}
		return out.reverse();
	});
</script>

<span class="inline-flex items-center gap-1">
	<span class="relative inline-block h-4 w-4" aria-hidden="true">
		{#each chips as cls, i (i)}
			<span
				class={['absolute left-0 h-4 w-4 rounded-full border border-dashed border-card-face', cls]}
				style="bottom:{i * 2}px"
			></span>
		{/each}
	</span>
	<span>{amount.toLocaleString()}</span>
</span>
