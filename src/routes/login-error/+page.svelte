<script lang="ts">
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Head from '#lib/components/Head.svelte';

	const messages = new Map([
		['BANNED_USER', 'You are banned from all wikis.'],
		['access_denied', 'You cancelled the login on Twitch.'],
		['account_too_new', 'Your Twitch account has to be at least two years old.'],
	]);

	const message = $derived(
		messages.get(page.url.searchParams.get('error') ?? '') ?? 'Something went wrong. Try again.'
	);
</script>

<Head title="Could not log in" />

<h1>Could not log in</h1>
<p>{message}</p>
<a href={resolve('/')} class="underline">Back to kappa.wiki</a>
