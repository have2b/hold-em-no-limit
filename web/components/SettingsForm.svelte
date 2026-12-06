<script lang="ts">
	import type { SettingsView } from '../../src/shared/protocol';

	let {
		initial,
		submitLabel,
		onsubmit
	}: { initial: SettingsView; submitLabel: string; onsubmit: (s: SettingsView) => void } = $props();

	// Form fields start from `initial` and are then edited locally.
	// svelte-ignore state_referenced_locally
	let s = $state({ ...initial });

	function submit(e: SubmitEvent) {
		e.preventDefault();
		onsubmit({ ...s });
	}
</script>

<form class="grid grid-cols-2 gap-3" onsubmit={submit}>
	<label class="col-span-2 grid gap-1 text-sm">
		Starting stack
		<input class="field" type="number" min="1" step="1" required bind:value={s.startingStack} />
	</label>
	<label class="grid gap-1 text-sm">
		Small blind
		<input class="field" type="number" min="1" step="1" required bind:value={s.smallBlind} />
	</label>
	<label class="grid gap-1 text-sm">
		Big blind
		<input class="field" type="number" min="2" step="1" required bind:value={s.bigBlind} />
	</label>
	<label class="col-span-2 grid gap-1 text-sm">
		Turn timer (seconds)
		<input
			class="field"
			type="number"
			min="10"
			max="300"
			step="1"
			required
			bind:value={s.turnSeconds}
		/>
	</label>
	<button class="btn-bet col-span-2" type="submit">{submitLabel}</button>
</form>
