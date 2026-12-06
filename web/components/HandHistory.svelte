<script lang="ts">
	import type { HandHistoryEntry } from '../../src/shared/protocol';
	import Card from './Card.svelte';

	let { hands }: { hands: HandHistoryEntry[] | null } = $props();

	let open = $state<number | null>(null);

	const VERB: Record<string, string> = {
		sb: 'posts SB',
		bb: 'posts BB',
		fold: 'folds',
		check: 'checks',
		call: 'calls',
		bet: 'bets',
		raise: 'raises to',
		allIn: 'is all-in',
		leave: 'leaves'
	};

	function name(h: HandHistoryEntry, seat: number) {
		return h.players.find((p) => p.seat === seat)?.nickname ?? `Seat ${seat + 1}`;
	}

	function line(h: HandHistoryEntry, l: HandHistoryEntry['log'][number]) {
		const amount =
			l.type === 'call' || l.type === 'bet' || l.type === 'sb' || l.type === 'bb'
				? ` ${l.added}`
				: l.type === 'raise' || l.type === 'allIn'
					? ` ${l.to}`
					: '';
		return `${name(h, l.seat)} ${VERB[l.type] ?? l.type}${amount}`;
	}

	function summary(h: HandHistoryEntry) {
		const won: Record<number, number> = {};
		for (const p of h.pots) for (const w of p.winners) won[w.seat] = (won[w.seat] ?? 0) + w.amount;
		return Object.entries(won)
			.map(([seat, amt]) => `${name(h, Number(seat))} +${amt}`)
			.join(', ');
	}
</script>

{#if hands === null}
	<p class="text-sm text-cream-300">Loading…</p>
{:else if hands.length === 0}
	<p class="text-sm text-cream-300">No finished hands yet.</p>
{:else}
	<ul class="space-y-1 overflow-y-auto text-sm">
		{#each hands as h (h.handNo)}
			<li class="rounded-lg bg-rail-900/60">
				<button
					class="flex w-full justify-between gap-2 px-2 py-1 text-left"
					onclick={() => (open = open === h.handNo ? null : h.handNo)}
				>
					<span>#{h.handNo} · {h.smallBlind}/{h.bigBlind}</span>
					<span class="truncate text-cream-300">{summary(h)}</span>
				</button>
				{#if open === h.handNo}
					<div class="space-y-2 px-2 pb-2">
						{#if h.board.length}
							<div class="flex gap-1">
								{#each h.board as c (c)}<Card card={c} small />{/each}
							</div>
						{/if}
						<ol class="space-y-0.5 text-xs">
							{#each h.log as l, i (i)}
								{#if i === 0 || h.log[i - 1]!.street !== l.street}
									<li class="pt-1 font-semibold text-brass-400 uppercase">{l.street}</li>
								{/if}
								<li>{line(h, l)}</li>
							{/each}
						</ol>
						{#each h.shown as s (s.seat)}
							<div class="flex items-center gap-2 text-xs">
								<span class="flex gap-0.5">
									{#each s.cards as c (c)}<Card card={c} small />{/each}
								</span>
								{name(h, s.seat)} — {s.handName}
							</div>
						{/each}
					</div>
				{/if}
			</li>
		{/each}
	</ul>
{/if}
