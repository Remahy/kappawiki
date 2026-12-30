<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Button from '#lib/components/Button.svelte';
	import FileTile from '#lib/components/FileTile.svelte';
	import Head from '#lib/components/Head.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();

	let selected: string[] = $state([]);

	const query = $derived(
		data.uploads ? `&${new URLSearchParams({ wiki: data.wiki, author: data.author })}` : ''
	);
	const uploaders = $derived(
		data.uploads ? [] : form && 'uploaders' in form ? form.uploaders : data.uploaders
	);
	const count = $derived(data.uploads ? selected.length : 1);
</script>

<Head title="Blocked files" />

<h1>Blocked files</h1>
<form
	method="POST"
	action="?/block{query}"
	class="flex w-full flex-col items-center gap-4"
	use:enhance={({ cancel }) => {
		if (
			!confirm(
				`Delete ${count === 1 ? 'this file' : `${count} files`} from all wikis? Uploading again will be refused.`
			)
		) {
			cancel();
		}

		return async ({ update }) => {
			await update();
			selected = [];
		};
	}}
>
	<div class="flex flex-wrap justify-center gap-4">
		{#if !data.uploads}
			<input
				name="file"
				value={data.file}
				aria-label="Address of the file"
				placeholder="Address of the file"
				required
				class="min-h-11 border-2 px-4"
			/>
		{/if}
		<input
			name="reason"
			aria-label="Reason (uploaders can see it)"
			placeholder="Reason (uploaders can see it)"
			required
			class="min-h-11 border-2 px-4"
		/>
		<Button disabled={!count}>Delete and block</Button>
	</div>
	<p role="alert">{form?.message}</p>

	{#if data.uploads}
		<h2 class="text-2xl font-bold">Files from one uploader on {data.wiki}</h2>
		{#if data.uploads.length}
			<button
				type="button"
				class="cursor-pointer underline"
				onclick={() => (selected = data.uploads?.map(({ hash }) => hash) ?? [])}
			>
				Select all
			</button>
			<ul class="grid w-full max-w-6xl grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
				{#each data.uploads as file (file.hash)}
					<FileTile {file}>
						<label>
							<input type="checkbox" name="file" value={file.hash} bind:group={selected} />
							Select
						</label>
					</FileTile>
				{/each}
			</ul>
		{:else}
			<p>No files found.</p>
		{/if}
	{/if}
</form>
{#each uploaders as { wiki, author } (wiki)}
	<a href={resolve(`/blocked-files?${new URLSearchParams({ wiki, author })}`)} class="underline">
		All files from this uploader on {wiki}
	</a>
{/each}

<ul class="flex flex-col gap-4">
	{#each data.blocked as { hash, reason, date, by } (hash)}
		<li>
			<div class="text-base break-all">{hash}</div>
			<div>Reason: {reason}</div>
			<div>Blocked {date}{by ? ` by ${by}` : ''}</div>
			<form method="POST" action="?/unblock" use:enhance>
				<input type="hidden" name="hash" value={hash} />
				<button class="cursor-pointer underline">Allow uploading it again</button>
			</form>
		</li>
	{/each}
</ul>
<a href={resolve('/')} class="underline">Home</a>
