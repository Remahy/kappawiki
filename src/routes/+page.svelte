<script lang="ts">
	import { SITE_NAME, STATIC_DOMAIN } from '$app/env/public';
	import { invalidateAll } from '$app/navigation';
	import { resolve } from '$app/paths';
	import { authClient } from '#lib/authClient.ts';
	import Accounts from '#lib/components/Accounts.svelte';
	import Button from '#lib/components/Button.svelte';
	import Head from '#lib/components/Head.svelte';
	import LoginButton from '#lib/components/LoginButton.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	const logOut = async () => {
		await authClient.signOut();
		await invalidateAll();
	};
</script>

<Head description="Home of the streamer wikis." />

<h1>{SITE_NAME}</h1>
{#if data.user}
	<p>Logged in as <b>{data.user.name}</b></p>
	{#if data.user.banReason}
		<p>You are banned on all wikis. Reason: {data.user.banReason}</p>
	{/if}
	<Button onclick={logOut}>Log out</Button>
	{#if data.user.isAdmin}
		<a href={resolve('/bans')} class="underline">Bans</a>
		<a href={resolve('/blocked-files')} class="underline">Blocked files</a>
	{/if}
	{#if STATIC_DOMAIN}
		<a href={resolve('/files')} class="underline">All files</a>
		<a href={resolve('/my-files')} class="underline">My files</a>
	{/if}
	<a href={resolve('/my-data')} class="underline">Download my data</a>
	<Accounts wikis={data.user.wikis} />
{:else}
	<p>Home of the streamer wikis.</p>
	<LoginButton />
	{#if STATIC_DOMAIN}
		<a href={resolve('/files')} class="underline">All files</a>
	{/if}
{/if}
