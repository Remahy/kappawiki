<script lang="ts">
	import { enhance } from '$app/forms';
	import Button from '#lib/components/Button.svelte';
	import Head from '#lib/components/Head.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

{#snippet list(people: PageProps['data']['banned'])}
	<ul class="flex flex-col gap-4">
		{#each people as { id, name, twitchId, isBanned, banReason, bannedAt, bannedBy } (id)}
			<li>
				<b>{name}</b>
				<div>Twitch ID {twitchId}</div>
				{#if isBanned}
					<div>Reason: {banReason}</div>
					{#if bannedAt}
						<div>Banned {bannedAt}{bannedBy ? ` by ${bannedBy}` : ''}</div>
					{/if}
				{/if}
				<form method="POST" action={isBanned ? '?/unban' : '?/ban'} use:enhance>
					<input type="hidden" name="userId" value={id} />
					{#if !isBanned}
						<input
							name="reason"
							aria-label="Reason"
							placeholder="Reason"
							required
							class="my-2 block min-h-11 border-2 px-4"
						/>
					{/if}
					<button class="cursor-pointer underline">{isBanned ? 'Unban' : 'Ban'} {name}</button>
				</form>
			</li>
		{/each}
	</ul>
{/snippet}

<Head title="Bans" />

<h1>Ban spam bots</h1>
<form class="flex flex-wrap justify-center gap-4">
	<input
		name="search"
		value={data.search}
		aria-label="Twitch username or ID"
		placeholder="Twitch username or ID"
		required
		class="min-h-11 border-2 px-4"
	/>
	<Button>Search</Button>
</form>
{#if data.found.length}
	{@render list(data.found)}
{:else if data.search}
	<p>Nobody with this username or ID has logged in here.</p>
{/if}

{#if data.banned.length}
	<h2 class="text-2xl font-bold">Banned</h2>
	{@render list(data.banned)}
{/if}
