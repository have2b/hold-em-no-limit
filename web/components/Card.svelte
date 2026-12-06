<script lang="ts">
	let { card, small = false }: { card: string | null; small?: boolean } = $props();

	const SUIT: Record<string, string> = { s: '♠', h: '♥', d: '♦', c: '♣' };
	const rank = $derived(card ? (card[0] === 'T' ? '10' : card[0]) : '');
	const suit = $derived(card ? (SUIT[card[1] ?? ''] ?? '') : '');
	const red = $derived(card ? card[1] === 'h' || card[1] === 'd' : false);
</script>

{#if card}
	<div
		class={[
			'grid place-items-center rounded-md bg-card-face leading-none font-bold shadow-md',
			small ? 'h-10 w-7 text-sm' : 'h-16 w-11 text-xl',
			red ? 'text-suit-red' : 'text-suit-black'
		]}
		aria-label={card}
	>
		<span>{rank}</span>
		<span>{suit}</span>
	</div>
{:else}
	<div
		class={[
			'card-back rounded-md border-2 border-card-face shadow-md',
			small ? 'h-10 w-7' : 'h-16 w-11'
		]}
		aria-label="hidden card"
	></div>
{/if}
