<script lang="ts">
	import { SITE_NAME } from '$app/env/public';

	let { title, description }: { title?: string; description?: string } = $props();
</script>

<svelte:head>
	<title>{title ? `${title} - ${SITE_NAME}` : SITE_NAME}</title>
	{#if description}
		<meta name="description" content={description} />
	{/if}
</svelte:head>
