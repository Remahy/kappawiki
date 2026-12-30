<script lang="ts">
	import { SITE_NAME } from '$app/env/public';
	import { resolve } from '$app/paths';
	import { page } from '$app/state';
	import Head from '#lib/components/Head.svelte';

	const messages = new Map([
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
<a href={resolve('/')} class="underline">Back to {SITE_NAME}</a>
