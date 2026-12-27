<script lang="ts">
	import { page } from '$app/state';
	import Head from '#lib/components/Head.svelte';
</script>

<Head title={String(page.status)} />

<h1>{page.status}</h1>
<p>{page.error?.message}</p>
