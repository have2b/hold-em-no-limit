<script lang="ts">
	import { fly } from 'svelte/transition';
	import type { HandView, SeatView } from '../../src/shared/protocol';
	import { ms } from '../lib/motion';
	import Card from './Card.svelte';
	import Pots from './Pots.svelte';

	let { hand, seats }: { hand: HandView; seats: (SeatView | null)[] } = $props();

	const name = (seat: number) => seats[seat]?.nickname ?? `Seat ${seat + 1}`;
	const handName = (seat: number) => hand.result?.shown.find((s) => s.seat === seat)?.handName;

	const VERB: Record<string, string> = {
		sb: 'posts small blind',
		bb: 'posts big blind',
		fold: 'folds',
		check: 'checks',
		call: 'calls',
		bet: 'bets',
		raise: 'raises to',
		allIn: 'is all-in for',
		leave: 'left the hand'
	};
	const lastAction = $derived.by(() => {
		const a = hand.lastAction;
		if (!a || hand.result) return null;
		const amount = ['call', 'bet', 'raise', 'allIn', 'sb', 'bb'].includes(a.type)
			? ` ${a.to.toLocaleString()}`
			: '';
		return `${name(a.seat)} ${VERB[a.type] ?? a.type}${amount}`;
	});
</script>

<div class="flex flex-col items-center gap-2">
	<Pots {hand} />
	<div class="flex min-h-16 gap-1.5">
		{#each hand.board as card, i (card)}
			<div in:fly={{ y: -40, duration: ms(300), delay: ms((i < 3 ? i : 0) * 90) }}>
				<Card {card} />
			</div>
		{/each}
	</div>
	{#if lastAction}
		<p class="text-sm text-cream-100">{lastAction}</p>
	{/if}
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
