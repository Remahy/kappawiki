<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { authClient } from '#lib/authClient.ts';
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

<h1>KappaWiki</h1>
{#if data.name}
	<p>Logged in as <b>{data.name}</b></p>
	<Button onclick={logOut}>Log out</Button>
{:else}
	<p>Home of the streamer wikis.</p>
	<LoginButton />
{/if}
