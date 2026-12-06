<script lang="ts">
	import type { ActionMsg, LegalActions } from '../../src/shared/protocol';

	let {
		legal,
		currentBet,
		pot,
		onaction
	}: {
		legal: LegalActions;
		currentBet: number;
		pot: number;
		onaction: (a: ActionMsg) => void;
	} = $props();

	const isBet = $derived(currentBet === 0);
	// Writable derived: resets to the minimum whenever the legal range changes (new decision).
	let amount = $derived(legal.raise?.min ?? 0);

	function clamp(n: number): number {
		if (!legal.raise) return 0;
		return Math.max(legal.raise.min, Math.min(legal.raise.max, Math.round(n)));
	}

	function raise() {
		if (!legal.raise) return;
		const to = clamp(amount);
		if (to === legal.allIn) onaction({ type: 'allIn' });
		else if (isBet) onaction({ type: 'bet', amount: to });
		else onaction({ type: 'raise', to });
	}

	// Pot-sized raise: call first, then raise by the resulting pot.
	const potTo = $derived(currentBet + legal.call + pot);
</script>

<div class="panel mx-auto flex w-full max-w-2xl flex-col gap-3 rounded-2xl p-3">
	{#if legal.raise}
		<div class="flex items-center gap-2">
			<input
				class="flex-1 accent-brass-400"
				type="range"
				min={legal.raise.min}
				max={legal.raise.max}
				step="1"
				bind:value={amount}
				aria-label="Bet amount"
			/>
			<input
				class="w-24 field py-1 text-right"
				type="number"
				min={legal.raise.min}
				max={legal.raise.max}
				bind:value={amount}
				onblur={() => (amount = clamp(amount))}
			/>
		</div>
		<div class="flex gap-2 text-xs">
			<button class="btn bg-rail-900 px-2 py-1" onclick={() => (amount = clamp(potTo / 2))}>
				½ pot
			</button>
			<button class="btn bg-rail-900 px-2 py-1" onclick={() => (amount = clamp(potTo))}>Pot</button>
			<button class="btn bg-rail-900 px-2 py-1" onclick={() => (amount = clamp(Infinity))}>
				Max
			</button>
		</div>
	{/if}
	<div class="grid grid-cols-4 gap-2">
		<button class="btn-fold" onclick={() => onaction({ type: 'fold' })}>Fold</button>
		{#if legal.check}
			<button class="btn-call" onclick={() => onaction({ type: 'check' })}>Check</button>
		{:else if legal.call > 0}
			<button class="btn-call" onclick={() => onaction({ type: 'call' })}>
				Call {legal.call.toLocaleString()}
			</button>
		{:else}
			<span></span>
		{/if}
		{#if legal.raise}
			<button class="btn-bet" onclick={raise}>
				{isBet ? 'Bet' : 'Raise to'}
				{clamp(amount).toLocaleString()}
			</button>
		{:else}
			<span></span>
		{/if}
		{#if legal.allIn}
			<button class="btn-allin" onclick={() => onaction({ type: 'allIn' })}>All-in</button>
		{/if}
	</div>
</div>
