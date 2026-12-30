<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Button from '#lib/components/Button.svelte';
	import FileTile from '#lib/components/FileTile.svelte';
	import Head from '#lib/components/Head.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const nextPage = $derived.by(() => {
		const params = Object.fromEntries(page.url.searchParams);
		return new URLSearchParams({ ...params, after: data.next ?? '' }).toString();
	});

	const TYPES = { image: 'Images', video: 'Videos', audio: 'Audio', document: 'Documents' };
</script>

<Head title="Files" description="Files of all wikis." />

<h1>Files</h1>
<form class="flex flex-wrap justify-center gap-4">
	<input
		name="search"
		value={data.search.query}
		aria-label="Name"
		placeholder="Name"
		class="min-h-11 border-2 px-4"
	/>
	<select name="type" value={data.search.type} aria-label="Type" class="min-h-11 border-2 px-4">
		<option value="">All types</option>
		{#each Object.entries(TYPES) as [type, label] (type)}
			<option value={type}>{label}</option>
		{/each}
	</select>
	<select name="wiki" value={data.search.wiki} aria-label="Wiki" class="min-h-11 border-2 px-4">
		<option value="">All wikis</option>
		{#each data.wikis as wiki (wiki)}
			<option value={wiki}>{wiki}</option>
		{/each}
	</select>
	<select name="order" value={data.search.order} aria-label="Order" class="min-h-11 border-2 px-4">
		<option value="newest">Newest</option>
		<option value="oldest">Oldest</option>
	</select>
	<Button>Search</Button>
</form>

{#if data.files.length}
	<ul class="grid w-full max-w-6xl grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
		{#each data.files as file (file.hash)}
			<FileTile {file}>
				<div class="truncate" title={file.wikis}>{file.wikis}</div>
			</FileTile>
		{/each}
	</ul>
{:else}
	<p>No files found.</p>
{/if}
{#if data.next}
	<a href={resolve(`/files?${nextPage}`)} class="underline">Next page</a>
{/if}
<a href={resolve('/')} class="underline">Home</a>
