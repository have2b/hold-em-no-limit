<script lang="ts">
	import { onMount } from 'svelte';
	import { fly } from 'svelte/transition';
	import type { ActionMsg, ClientMsg, HandView } from '../../src/shared/protocol';
	import ActionBar from '../components/ActionBar.svelte';
	import Board from '../components/Board.svelte';
	import Chat from '../components/Chat.svelte';
	import HandHistory from '../components/HandHistory.svelte';
	import HostMenu from '../components/HostMenu.svelte';
	import Seat from '../components/Seat.svelte';
	import { ms } from '../lib/motion';
	import { router } from '../lib/router.svelte';
	import { TableConnection } from '../lib/socket.svelte';
	import { sound, type SoundName } from '../lib/sound';
	import { storage } from '../lib/storage';

	let { roomId }: { roomId: string } = $props();

	// The component is keyed on roomId in App.svelte, so one connection per mount is enough.
	// svelte-ignore state_referenced_locally
	const conn = new TableConnection(roomId);
	let needsNickname = $state(false);
	let nickname = $state(storage.getNickname());
	let showHost = $state(false);
	let drawer = $state<'chat' | 'history' | null>(null);
	let copied = $state(false);
	let muted = $state(sound.muted);

	onMount(() => {
		needsNickname = !conn.resume();
		return () => conn.close();
	});

	const view = $derived(conn.view);
	const hand = $derived(view?.hand ?? null);
	const mySeat = $derived(view?.you.seat ?? null);
	const me = $derived(mySeat !== null ? (view?.seats[mySeat] ?? null) : null);
	const handLive = $derived(!!hand && !hand.result);

	// Coarse clock for countdowns; no server ticks are sent.
	let now = $state(Date.now());
	$effect(() => {
		const id = setInterval(() => (now = Date.now()), 500);
		return () => clearInterval(id);
	});
	const serverNow = $derived(now + conn.clockOffset);
	const nextIn = $derived(
		view?.nextHandAt && !view.paused
			? Math.max(0, Math.ceil((view.nextHandAt - serverNow) / 1000))
			: null
	);

	function timeLeft(seat: number): number | null {
		const turn = view?.turn;
		if (!turn || turn.seat !== seat || !view) return null;
		const total = view.settings.turnSeconds * 1000;
		const left = turn.deadline !== null ? turn.deadline - serverNow : (turn.remainingMs ?? 0);
		return Math.max(0, Math.min(1, left / total));
	}

	// Portrait phones get a tall oval; your seat is always at the bottom.
	const portraitQuery = matchMedia('(max-aspect-ratio: 4/5)');
	let portrait = $state(portraitQuery.matches);
	$effect(() => {
		const onChange = () => (portrait = portraitQuery.matches);
		portraitQuery.addEventListener('change', onChange);
		return () => portraitQuery.removeEventListener('change', onChange);
	});

	const seatCount = $derived(view?.seats.length ?? 9);
	const offset = $derived(view?.you.seat ?? 0);

	function position(index: number) {
		const slot = (index - offset + seatCount) % seatCount;
		const angle = Math.PI / 2 + (slot * 2 * Math.PI) / seatCount;
		const [rx, ry] = portrait ? [38, 44] : [44, 40];
		return `left:${50 + rx * Math.cos(angle)}%;top:${50 + ry * Math.sin(angle)}%`;
	}

	// ---- sounds, derived from state changes (the server sends no extra events) ----
	const ACTION_SOUND: Record<string, SoundName> = {
		check: 'check',
		call: 'chip',
		bet: 'chip',
		raise: 'chip',
		allIn: 'chip',
		fold: 'fold',
		leave: 'fold'
	};
	let prev: { handNo: number; board: number; actionNo: number; myTurn: boolean } | null = null;
	$effect(() => {
		if (!view) return;
		const h: HandView | null = view.hand;
		const cur = {
			handNo: h?.handNo ?? 0,
			board: h?.board.length ?? 0,
			actionNo: h?.actionNo ?? 0,
			myTurn: !!view.you.legal
		};
		if (prev && h) {
			if (cur.handNo !== prev.handNo) sound.play('deal');
			else {
				if (cur.board > prev.board) sound.play('deal');
				if (cur.actionNo > prev.actionNo && h.lastAction) {
					const s = ACTION_SOUND[h.lastAction.type];
					if (s) sound.play(s);
				}
			}
			if (cur.myTurn && !prev.myTurn) sound.play('turn');
		}
		prev = cur;
	});

	// Unread chat badge.
	let seenChat = $state(0);
	const lastChatId = $derived(view?.chat.at(-1)?.id ?? 0);
	$effect(() => {
		if (drawer === 'chat') seenChat = lastChatId;
	});
	const unread = $derived(
		drawer === 'chat' ? 0 : (view?.chat.filter((c) => c.id > seenChat).length ?? 0)
	);

	function openDrawer(which: 'chat' | 'history') {
		drawer = drawer === which ? null : which;
		if (drawer === 'history') conn.send({ type: 'getHistory' });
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

	function toggleMute() {
		muted = !muted;
		sound.muted = muted;
	}
</script>

<main class="felt flex min-h-screen flex-col">
	<header class="flex flex-wrap items-center gap-2 bg-rail-900 px-3 py-2">
		<button class="font-bold" onclick={() => router.navigate('/')}>Hold'em</button>
		{#if view}
			<span class="text-sm text-cream-300">
				Blinds {view.settings.smallBlind}/{view.settings.bigBlind}
			</span>
		{/if}
		<div class="ml-auto flex flex-wrap items-center gap-1.5">
			{#if conn.status === 'reconnecting'}
				<span class="text-sm text-brass-400">Reconnecting…</span>
			{/if}
			{#if view}
				<button class="relative btn bg-rail-700 px-3 text-sm" onclick={() => openDrawer('chat')}>
					Chat
					{#if unread > 0}
						<span
							class="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-chip-red px-1 text-xs"
						>
							{unread}
						</span>
					{/if}
				</button>
				<button class="btn bg-rail-700 px-3 text-sm" onclick={() => openDrawer('history')}>
					History
				</button>
				<button
					class="btn bg-rail-700 px-3 text-sm"
					onclick={toggleMute}
					aria-label={muted ? 'Unmute sounds' : 'Mute sounds'}
					title={muted ? 'Unmute sounds' : 'Mute sounds'}
				>
					{muted ? '🔇' : '🔊'}
				</button>
			{/if}
			{#if view?.you.isHost}
				<button class="btn bg-rail-700 px-3 text-sm" onclick={() => (showHost = !showHost)}>
					Host
				</button>
			{/if}
			<button class="btn-bet px-3 text-sm" onclick={copyLink}>
				{copied ? 'Copied!' : 'Copy link'}
			</button>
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

		<div
			class={[
				'relative mx-auto my-6',
				portrait ? 'aspect-[10/16] w-[min(96vw,560px)]' : 'aspect-[16/10] w-[min(92vw,900px)]'
			]}
		>
			<div
				class={[
					'absolute rounded-[50%] border-[10px] border-rail-700 shadow-[0_0_0_2px_var(--color-brass-400),inset_0_0_40px_rgba(0,0,0,0.5)]',
					portrait ? 'inset-x-[14%] inset-y-[8%]' : 'inset-[8%]'
				]}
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
						winner={!!hand?.result?.pots.some((p) => p.winners.some((w) => w.seat === i))}
						onsit={(s: number) => conn.send({ type: 'sit', seat: s })}
					/>
				</div>
			{/each}
		</div>

		<div class="mx-auto mb-6 flex w-full max-w-2xl flex-col items-center gap-3 px-2">
			{#if view.you.legal && hand}
				<div class="w-full" in:fly={{ y: 20, duration: ms(150) }}>
					<ActionBar
						legal={view.you.legal}
						currentBet={hand.currentBet}
						pot={hand.pot}
						onaction={(a: ActionMsg) => conn.send(a)}
					/>
				</div>
			{/if}
			{#if mySeat !== null}
				<div class="flex gap-2">
					{#if me?.sittingOut}
						<button class="btn-call" onclick={() => conn.send({ type: 'sitIn' })}>I'm back</button>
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

		{#if drawer}
			<aside
				class="panel fixed inset-y-0 right-0 z-20 flex w-[min(92vw,360px)] flex-col gap-3 p-4"
				transition:fly={{ x: 360, duration: ms(200) }}
			>
				<div class="flex items-center justify-between">
					<h2 class="font-semibold">{drawer === 'chat' ? 'Chat' : 'Hand history'}</h2>
					<button class="text-sm text-cream-300" onclick={() => (drawer = null)}>Close</button>
				</div>
				<div class="min-h-0 flex-1 overflow-y-auto">
					{#if drawer === 'chat'}
						<Chat
							messages={view.chat}
							onsend={(text: string) => conn.send({ type: 'chat', text })}
						/>
					{:else}
						<HandHistory hands={conn.history} />
					{/if}
				</div>
			</aside>
		{/if}
	{/if}

	{#if conn.error}
		<div
			class="fixed bottom-4 left-1/2 z-30 -translate-x-1/2 rounded-lg bg-chip-red px-4 py-2"
			transition:fly={{ y: 20, duration: ms(150) }}
		>
			{conn.error}
		</div>
	{/if}
</main>
