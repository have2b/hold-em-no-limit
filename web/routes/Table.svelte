<script lang="ts">
	import { onMount } from 'svelte';
	import type { SettingsView } from '../../src/shared/protocol';
	import Seat from '../components/Seat.svelte';
	import SettingsForm from '../components/SettingsForm.svelte';
	import { router } from '../lib/router.svelte';
	import { TableConnection } from '../lib/socket.svelte';
	import { storage } from '../lib/storage';

	let { roomId }: { roomId: string } = $props();

	// The component is keyed on roomId in App.svelte, so one connection per mount is enough.
	// svelte-ignore state_referenced_locally
	const conn = new TableConnection(roomId);
	let needsNickname = $state(false);
	let nickname = $state(storage.getNickname());
	let showSettings = $state(false);
	let copied = $state(false);

	onMount(() => {
		needsNickname = !conn.resume();
		return () => conn.close();
	});

	const view = $derived(conn.view);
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
				<button class="btn bg-rail-700 text-sm" onclick={() => (showSettings = !showSettings)}>
					Settings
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
		{#if showSettings && view.you.isHost}
			<div class="panel mx-auto mt-4 w-full max-w-sm rounded-2xl p-4">
				<SettingsForm
					initial={view.settings}
					submitLabel="Save settings"
					onsubmit={(settings: SettingsView) => {
						conn.send({ type: 'updateSettings', settings });
						showSettings = false;
					}}
				/>
			</div>
		{/if}

		<div class="relative mx-auto my-8 aspect-[16/10] w-[min(92vw,900px)]">
			<div
				class="absolute inset-[8%] rounded-[50%] border-[10px] border-rail-700 shadow-[0_0_0_2px_var(--color-brass-400),inset_0_0_40px_rgba(0,0,0,0.5)]"
			></div>
			{#each view.seats as seat, i (i)}
				<div class="absolute -translate-x-1/2 -translate-y-1/2" style={position(i)}>
					<Seat
						{seat}
						index={i}
						isYou={seat?.playerId === view.you.playerId}
						canSit={view.you.seat === null}
						onsit={(s: number) => conn.send({ type: 'sit', seat: s })}
					/>
				</div>
			{/each}
		</div>

		{#if view.you.seat !== null}
			<div class="mx-auto mb-6">
				<button class="btn bg-rail-700" onclick={() => conn.send({ type: 'stand' })}>
					Stand up
				</button>
			</div>
		{/if}
	{/if}

	{#if conn.error}
		<div class="fixed bottom-4 left-1/2 -translate-x-1/2 rounded-lg bg-chip-red px-4 py-2">
			{conn.error}
		</div>
	{/if}
</main>
