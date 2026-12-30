<script lang="ts">
	import { SITE_NAME } from '$app/env/public';
	import Head from '#lib/components/Head.svelte';
	import LoginButton from '#lib/components/LoginButton.svelte';
</script>

<Head title="Log in" />

<h1>{SITE_NAME}</h1>
<p>Home of the streamer wikis.</p>
<LoginButton />
