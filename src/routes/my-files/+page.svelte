<script lang="ts">
	import { resolve } from '$app/paths';
	import FileTile from '#lib/components/FileTile.svelte';
	import Head from '#lib/components/Head.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

<Head title="My files" />

<h1>My files</h1>
<p>Only you can see this list. To remove a file, open it on the wiki.</p>
{#if data.files.length}
	<ul class="grid w-full max-w-6xl grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
		{#each data.files as file (`${file.hash}:${file.clientId}`)}
			<FileTile {file}>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- another site -->
				<a href={file.url} class="underline">Open on {file.wiki}</a>
				{#if file.otherWikis}
					<div>Also on {file.otherWikis}</div>
				{/if}
			</FileTile>
		{/each}
	</ul>
{:else}
	<p>No files found.</p>
{/if}
{#if data.nextPage}
	<a href={resolve(`/my-files?page=${data.nextPage}`)} class="underline">Next page</a>
{/if}
<a href={resolve('/')} class="underline">Home</a>
