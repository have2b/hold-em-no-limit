<script lang="ts">
	import { fly, scale } from 'svelte/transition';
	import type { SeatView } from '../../src/shared/protocol';
	import { ms } from '../lib/motion';
	import Card from './Card.svelte';
	import ChipStack from './ChipStack.svelte';

	let {
		seat,
		index,
		isYou,
		canSit,
		isButton,
		isTurn,
		timeLeft,
		winner = false,
		onsit
	}: {
		seat: SeatView | null;
		index: number;
		isYou: boolean;
		canSit: boolean;
		isButton: boolean;
		isTurn: boolean;
		/** 0..1 of the turn clock left, null = no clock shown. */
		timeLeft: number | null;
		winner?: boolean;
		onsit: (seat: number) => void;
	} = $props();
</script>

{#if seat}
	<div class="flex flex-col items-center gap-1">
		<div class={['flex gap-0.5', seat.folded && 'opacity-40']}>
			{#if seat.cards}
				{#each seat.cards as card, i (card)}
					<div in:fly={{ y: -30, duration: ms(250), delay: ms(i * 80) }}>
						<Card {card} small={!isYou} />
					</div>
				{/each}
			{:else if seat.hasCards}
				{#each [0, 1] as i (i)}
					<div in:fly={{ y: -30, duration: ms(250), delay: ms(i * 80) }}>
						<Card card={null} small />
					</div>
				{/each}
			{/if}
		</div>
		<div
			class={[
				'panel relative min-w-28 rounded-xl px-3 py-1.5 text-center',
				isTurn && 'turn-glow',
				winner && 'ring-2 ring-chip-green',
				isYou && !isTurn && 'ring-1 ring-brass-400',
				(!seat.connected || seat.folded) && 'opacity-60'
			]}
		>
			{#if isButton}
				<span
					class="absolute -top-2 -right-2 grid h-6 w-6 place-items-center rounded-full border-2 border-brass-400 bg-card-face text-xs font-bold text-suit-black"
					title="Dealer button"
				>
					D
				</span>
			{/if}
			<div class="truncate text-sm font-semibold">{seat.nickname}</div>
			<div class="text-xs text-cream-300">
				{#if seat.allIn}<span class="font-bold text-brass-400">ALL-IN</span>
				{:else}{seat.stack.toLocaleString()}{/if}
			</div>
			{#if seat.sittingOut}
				<div class="text-[10px] text-cream-300">sitting out</div>
			{:else if !seat.connected}
				<div class="text-[10px] text-cream-300">offline</div>
			{/if}
			{#if timeLeft !== null}
				<div class="mt-1 h-1 overflow-hidden rounded-full bg-rail-900">
					<div
						class={['h-full rounded-full', timeLeft < 0.25 ? 'bg-chip-red' : 'bg-brass-400']}
						style="width:{Math.round(timeLeft * 100)}%"
					></div>
				</div>
			{/if}
		</div>
		{#if seat.bet > 0}
			<div
				class="rounded-full bg-rail-900/80 px-2 py-0.5 text-xs font-semibold text-cream-100"
				in:scale={{ duration: ms(150) }}
			>
				<ChipStack amount={seat.bet} />
			</div>
		{/if}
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
