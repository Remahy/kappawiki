<script lang="ts">
	let { title, description }: { title?: string; description?: string } = $props();
</script>

<svelte:head>
	<title>{title ? `${title} - kappa.wiki` : 'kappa.wiki'}</title>
	{#if description}
		<meta name="description" content={description} />
	{/if}
</svelte:head>
