<script lang="ts">
	import type { Snippet } from 'svelte';
	import { resolve } from '$app/paths';
	import { getThumbnailURL } from '#lib/files/fileURL.ts';

	type Props = {
		file: {
			hash: string;
			name: string;
			contentType: string;
			isNSFW: boolean;
			date: string;
			isPublic?: boolean;
		};
		children?: Snippet;
	};

	let { file, children }: Props = $props();
</script>

<li class="flex min-w-0 flex-col text-base">
	<a
		href={file.isPublic === false ? undefined : resolve('/files/[hash]', { hash: file.hash })}
		class="font-bold underline"
	>
		<span class="flex aspect-square items-center justify-center overflow-hidden border-2">
			{#if file.contentType.startsWith('image/')}
				<img
					src={getThumbnailURL(file.hash)}
					alt=""
					loading="lazy"
					class="size-full object-cover {file.isNSFW ? 'blur-2xl' : ''}"
				/>
			{:else}
				{file.contentType}
			{/if}
		</span>
		<span class="block truncate" title={file.name}>{file.name}</span>
	</a>
	{#if file.isNSFW}
		<div>NSFW</div>
	{/if}
	<div>{file.date}</div>
	{@render children?.()}
</li>
