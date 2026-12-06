<script lang="ts">
	import { router } from './lib/router.svelte';
	import Lobby from './routes/Lobby.svelte';
	import Table from './routes/Table.svelte';
</script>

{#if router.roomId}
	{#key router.roomId}
		<Table roomId={router.roomId} />
	{/key}
{:else}
	<Lobby />
{/if}
