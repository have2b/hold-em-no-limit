<script lang="ts">
	import { randomId } from '../../src/shared/ids';
	import type { SettingsView } from '../../src/shared/protocol';
	import SettingsForm from '../components/SettingsForm.svelte';
	import { router } from '../lib/router.svelte';
	import { storage } from '../lib/storage';

	const defaults: SettingsView = {
		startingStack: 1000,
		smallBlind: 5,
		bigBlind: 10,
		turnSeconds: 60
	};

	function create(settings: SettingsView) {
		const roomId = randomId();
		storage.setPendingSettings(roomId, settings);
		router.navigate(`/r/${roomId}`);
	}
</script>

<main class="felt grid min-h-screen place-items-center p-6">
	<section class="panel w-full max-w-sm rounded-2xl p-6">
		<h1 class="text-center text-3xl font-bold">No-Limit Hold'em</h1>
		<p class="mt-1 mb-5 text-center text-sm text-cream-300">Play chips only. 2–9 friends.</p>
		<h2 class="mb-3 font-semibold">Create a room</h2>
		<SettingsForm initial={defaults} submitLabel="Create room" onsubmit={create} />
		<p class="mt-4 text-xs text-cream-300">
			You'll get a secret link to share. Anyone with the link can join.
		</p>
	</section>
</main>
