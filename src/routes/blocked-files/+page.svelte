<script lang="ts">
	import { enhance } from '$app/forms';
	import { resolve } from '$app/paths';
	import Button from '#lib/components/Button.svelte';
	import Head from '#lib/components/Head.svelte';
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
</script>

<Head title="Blocked files" />

<h1>Blocked files</h1>
<form
	method="POST"
	action="?/block"
	class="flex flex-wrap justify-center gap-4"
	use:enhance={({ cancel }) => {
		if (!confirm("Delete this file from all wikis? It can't be uploaded again.")) {
			cancel();
		}
	}}
>
	<input
		name="file"
		value={data.file}
		aria-label="Address of the file"
		placeholder="Address of the file"
		required
		class="min-h-11 border-2 px-4"
	/>
	<input
		name="reason"
		aria-label="Reason (uploaders can see it)"
		placeholder="Reason (uploaders can see it)"
		required
		class="min-h-11 border-2 px-4"
	/>
	<Button>Delete and block</Button>
</form>
<p role="alert">{form?.message}</p>

<ul class="flex flex-col gap-4">
	{#each data.files as { hash, reason, date, by } (hash)}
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
