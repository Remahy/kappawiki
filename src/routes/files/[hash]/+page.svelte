<script lang="ts">
	import { resolve } from '$app/paths';
	import Head from '#lib/components/Head.svelte';
	import { getFileURL } from '#lib/files/fileURL.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const url = $derived(getFileURL(data.hash));

	const getSizeText = (bytes: number) =>
		bytes < 1024 ** 2 ? `${Math.ceil(bytes / 1024)} KiB` : `${(bytes / 1024 ** 2).toFixed(1)} MiB`;
</script>

{#snippet preview()}
	{#if data.contentType.startsWith('image/')}
		<img src={url} alt={data.name} class="max-h-[70svh] max-w-full" />
	{:else if data.contentType.startsWith('video/')}
		<!-- svelte-ignore a11y_media_has_caption -->
		<video src={url} controls preload="metadata" class="max-h-[70svh] max-w-full"></video>
	{:else if data.contentType.startsWith('audio/')}
		<audio src={url} controls preload="metadata"></audio>
	{/if}
{/snippet}

<Head title={data.name} />

<h1 class="max-w-full text-3xl break-words sm:text-4xl">{data.name}</h1>
{#key data.hash}
	{#if data.isNSFW}
		<details>
			<summary class="cursor-pointer">NSFW</summary>
			{@render preview()}
		</details>
	{:else}
		{@render preview()}
	{/if}
{/key}
<p>
	{data.contentType}, {getSizeText(data.size)}{data.width && data.height
		? `, ${data.width}x${data.height}`
		: ''}<br />
	{data.date}
</p>
<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- another site -->
<a href={url} class="underline">Open file</a>
<h2 class="text-2xl font-bold">Used on</h2>
<ul>
	{#each data.uses as { wiki, url, name } (wiki)}
		<li>
			<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- another site -->
			<a href={url} class="underline">{wiki}</a>: {name}
		</li>
	{/each}
</ul>
{#if data.isAdmin}
	<a href={resolve(`/blocked-files?file=${data.hash}`)} class="underline">Delete and block</a>
{/if}
<a href={resolve('/files')} class="underline">All files</a>
