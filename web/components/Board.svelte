<script lang="ts">
	import type { HandView, SeatView } from '../../src/shared/protocol';
	import Card from './Card.svelte';

	let { hand, seats }: { hand: HandView; seats: (SeatView | null)[] } = $props();

	const name = (seat: number) => seats[seat]?.nickname ?? `Seat ${seat + 1}`;
	const handName = (seat: number) => hand.result?.shown.find((s) => s.seat === seat)?.handName;
</script>

<div class="flex flex-col items-center gap-2">
	<div class="rounded-full bg-rail-900/70 px-3 py-1 text-sm font-semibold">
		Pot {hand.pot.toLocaleString()}
	</div>
	<div class="flex min-h-16 gap-1.5">
		{#each hand.board as card (card)}
			<Card {card} />
		{/each}
	</div>
	{#if hand.result}
		<div class="max-w-xs rounded-lg bg-rail-900/80 px-3 py-1.5 text-center text-sm">
			{#each hand.result.pots as pot, i (i)}
				{#each pot.winners as w (w.seat)}
					<div>
						<span class="font-semibold text-brass-400">{name(w.seat)}</span>
						wins {w.amount.toLocaleString()}{#if hand.result.pots.length > 1}
							({i === 0 ? 'main pot' : `side pot ${i}`}){/if}{#if handName(w.seat)}
							— {handName(w.seat)}{/if}
					</div>
				{/each}
			{/each}
		</div>
	{/if}
</div>
