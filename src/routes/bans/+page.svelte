<script lang="ts">
	import { enhance } from '$app/forms';
	import Button from '#lib/components/Button.svelte';
	import Head from '#lib/components/Head.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
</script>

{#snippet list(people: PageProps['data']['banned'] | PageProps['data']['found'])}
	<ul class="flex flex-col gap-4">
		{#each people as { twitchId, name, ban } (twitchId)}
			<li>
				<b>{name ?? 'Deleted account'}</b>
				<div>Twitch ID {twitchId}</div>
				{#if ban}
					<div>Reason: {ban.reason}</div>
					<div>Banned {ban.date}{ban.by ? ` by ${ban.by}` : ''}</div>
				{/if}
				<form method="POST" action={ban ? '?/unban' : '?/ban'} use:enhance>
					<input type="hidden" name="twitchId" value={twitchId} />
					{#if !ban}
						<input
							name="reason"
							aria-label="Reason (they can see it)"
							placeholder="Reason (they can see it)"
							required
							class="my-2 block min-h-11 border-2 px-4"
						/>
					{/if}
					<button class="cursor-pointer underline">
						{ban ? 'Unban' : 'Ban'}
						{name ?? twitchId}
					</button>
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
