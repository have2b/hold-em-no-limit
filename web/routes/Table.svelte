<script lang="ts">
	import { onMount } from 'svelte';
	import type { ActionMsg, ClientMsg } from '../../src/shared/protocol';
	import ActionBar from '../components/ActionBar.svelte';
	import Board from '../components/Board.svelte';
	import Seat from '../components/Seat.svelte';
	import HostMenu from '../components/HostMenu.svelte';
	import { router } from '../lib/router.svelte';
	import { TableConnection } from '../lib/socket.svelte';
	import { storage } from '../lib/storage';

	let { roomId }: { roomId: string } = $props();

	// The component is keyed on roomId in App.svelte, so one connection per mount is enough.
	// svelte-ignore state_referenced_locally
	const conn = new TableConnection(roomId);
	let needsNickname = $state(false);
	let nickname = $state(storage.getNickname());
	let showHost = $state(false);
	let copied = $state(false);

	onMount(() => {
		needsNickname = !conn.resume();
		return () => conn.close();
	});

	const view = $derived(conn.view);
	const hand = $derived(view?.hand ?? null);
	const mySeat = $derived(view?.you.seat ?? null);
	const me = $derived(mySeat !== null ? (view?.seats[mySeat] ?? null) : null);
	const handLive = $derived(!!hand && !hand.result);

	// Coarse clock for the "next hand in…" label; no server ticks are sent.
	let now = $state(Date.now());
	$effect(() => {
		const id = setInterval(() => (now = Date.now()), 500);
		return () => clearInterval(id);
	});
	const serverNow = $derived(now + conn.clockOffset);
	const nextIn = $derived(
		view?.nextHandAt ? Math.max(0, Math.ceil((view.nextHandAt - serverNow) / 1000)) : null
	);

	function timeLeft(seat: number): number | null {
		const turn = view?.turn;
		if (!turn || turn.seat !== seat || !view) return null;
		const total = view.settings.turnSeconds * 1000;
		const left = turn.deadline !== null ? turn.deadline - serverNow : (turn.remainingMs ?? 0);
		return Math.max(0, Math.min(1, left / total));
	}
	const seatCount = $derived(view?.seats.length ?? 9);
	// Rotate the table so your own seat sits at the bottom.
	const offset = $derived(view?.you.seat ?? 0);

	function position(index: number) {
		const slot = (index - offset + seatCount) % seatCount;
		const angle = Math.PI / 2 + (slot * 2 * Math.PI) / seatCount;
		return `left:${50 + 44 * Math.cos(angle)}%;top:${50 + 40 * Math.sin(angle)}%`;
	}

	function submitNickname(e: SubmitEvent) {
		e.preventDefault();
		conn.join(nickname, storage.takePendingSettings(roomId));
	}

	async function copyLink() {
		await navigator.clipboard.writeText(location.href);
		copied = true;
		setTimeout(() => (copied = false), 1500);
	}
</script>

<main class="felt flex min-h-screen flex-col">
	<header class="flex items-center gap-3 bg-rail-900 px-4 py-2">
		<button class="font-bold" onclick={() => router.navigate('/')}>Hold'em</button>
		{#if view}
			<span class="text-sm text-cream-300">
				Blinds {view.settings.smallBlind}/{view.settings.bigBlind}
			</span>
		{/if}
		<div class="ml-auto flex items-center gap-2">
			{#if conn.status === 'reconnecting'}<span class="text-sm text-brass-400">
					Reconnecting…
				</span>{/if}
			{#if view?.you.isHost}
				<button class="btn bg-rail-700 text-sm" onclick={() => (showHost = !showHost)}>
					Host
				</button>
			{/if}
			<button class="btn-bet text-sm" onclick={copyLink}>{copied ? 'Copied!' : 'Copy link'}</button>
		</div>
	</header>

	{#if conn.status === 'replaced'}
		<p class="m-auto text-center">This room is open in another tab.</p>
	{:else if !view}
		<div class="m-auto w-full max-w-xs">
			{#if needsNickname}
				<form class="panel grid gap-3 rounded-2xl p-6" onsubmit={submitNickname}>
					<label class="grid gap-1 text-sm">
						Your nickname
						<input class="field" maxlength="16" required bind:value={nickname} />
					</label>
					<button class="btn-call" type="submit">Join table</button>
				</form>
			{:else}
				<p class="text-center text-cream-300">Connecting…</p>
			{/if}
		</div>
	{:else}
		{#if showHost && view.you.isHost}
			<HostMenu {view} send={(m: ClientMsg) => conn.send(m)} onclose={() => (showHost = false)} />
		{/if}
		{#if view.paused}
			<div class="mx-auto mt-3 rounded-full bg-rail-900 px-4 py-1 text-sm text-brass-400">
				Paused by the host
			</div>
		{/if}

		<div class="relative mx-auto my-8 aspect-[16/10] w-[min(92vw,900px)]">
			<div
				class="absolute inset-[8%] rounded-[50%] border-[10px] border-rail-700 shadow-[0_0_0_2px_var(--color-brass-400),inset_0_0_40px_rgba(0,0,0,0.5)]"
			></div>
			<div class="absolute inset-0 grid place-items-center">
				{#if hand}
					<Board {hand} seats={view.seats} />
				{:else if view.seats.filter(Boolean).length < 2}
					<p class="text-cream-300">Waiting for players…</p>
				{/if}
				{#if nextIn !== null}
					<p class="absolute bottom-[24%] text-sm text-cream-300">Next hand in {nextIn}s</p>
				{/if}
			</div>
			{#each view.seats as seat, i (i)}
				<div class="absolute -translate-x-1/2 -translate-y-1/2" style={position(i)}>
					<Seat
						{seat}
						index={i}
						isYou={seat?.playerId === view.you.playerId}
						canSit={view.you.seat === null}
						isButton={hand?.buttonSeat === i && !!seat?.inHand}
						isTurn={handLive && hand?.toAct === i}
						timeLeft={handLive ? timeLeft(i) : null}
						onsit={(s: number) => conn.send({ type: 'sit', seat: s })}
					/>
				</div>
			{/each}
		</div>

		<div class="mx-auto mb-6 flex w-full max-w-2xl flex-col items-center gap-3 px-3">
			{#if view.you.legal && hand}
				<ActionBar
					legal={view.you.legal}
					currentBet={hand.currentBet}
					pot={hand.pot}
					onaction={(a: ActionMsg) => conn.send(a)}
				/>
			{/if}
			{#if mySeat !== null}
				<div class="flex gap-2">
					{#if me?.sittingOut}
						<button class="btn-call" onclick={() => conn.send({ type: 'sitIn' })}>
							I'm back
						</button>
					{/if}
					{#if me && me.stack === 0 && !(handLive && me.inHand)}
						<button class="btn-call" onclick={() => conn.send({ type: 'rebuy' })}>
							Rebuy {view.settings.startingStack.toLocaleString()}
						</button>
					{/if}
					<button
						class="btn bg-rail-700"
						onclick={() => {
							const folds = handLive && me?.inHand && !me.folded;
							if (!folds || confirm('Standing up now folds your hand. Continue?')) {
								conn.send({ type: 'stand' });
							}
						}}
					>
						Stand up
					</button>
				</div>
			{/if}
		</div>
	{/if}

	{#if conn.error}
		<div class="fixed bottom-4 left-1/2 -translate-x-1/2 rounded-lg bg-chip-red px-4 py-2">
			{conn.error}
		</div>
	{/if}
</main>
