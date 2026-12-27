<script lang="ts">
	import { authClient } from '#lib/authClient.ts';
	import Button from './Button.svelte';

	let isLoading = $state(false);
	let message = $state('');

	const logIn = async () => {
		isLoading = true;
		message = '';
		const { error } = await authClient.signIn.social({ provider: 'twitch', callbackURL: '/' });
		if (error) {
			isLoading = false;
			message = error.message ?? 'Something went wrong. Try again.';
		}
	};
</script>

<Button onclick={logIn} disabled={isLoading}>Log in with Twitch</Button>
<p role="alert">{message}</p>
