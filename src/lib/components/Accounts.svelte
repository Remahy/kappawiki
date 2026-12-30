<script lang="ts">
	import { SITE_NAME } from '$app/env/public';
	import { invalidateAll } from '$app/navigation';
	import { authClient } from '#lib/authClient.ts';
	import Button from './Button.svelte';

	type Wiki = { clientId: string; name: string; url: string; joined: string };

	let { wikis }: { wikis: Wiki[] } = $props();

	let isLoading = $state(false);
	let message = $state('');

	const showResult = async (error: { code?: string } | null) => {
		if (error?.code === 'SESSION_NOT_FRESH' || error?.code === 'SESSION_EXPIRED') {
			message = 'You logged in more than a day ago. Log out, log in again and then try again.';
		} else if (error) {
			message = 'Something went wrong. Try again.';
		} else {
			await invalidateAll();
		}
		isLoading = false;
	};

	const leaveWiki = async ({ clientId, name }: Wiki) => {
		if (!confirm(`Delete your account on ${name}? Your account will be anonymized.`)) {
			return;
		}
		isLoading = true;
		message = '';
		const { error } = await authClient.$fetch<unknown, { code?: string }>('/leave-wiki', {
			method: 'POST',
			body: { clientId },
		});
		await showResult(error);
	};

	const deleteEverything = async () => {
		if (
			!confirm(
				`Delete your account on ${SITE_NAME} and all wikis? Your edits and uploads stay, anonymized.`
			)
		) {
			return;
		}
		isLoading = true;
		message = '';
		const { error } = await authClient.deleteUser();
		await showResult(error);
	};
</script>

{#if wikis.length}
	<ul class="flex flex-col gap-4">
		{#each wikis as wiki (wiki.clientId)}
			<li>
				<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -- another site -->
				<a href={wiki.url} class="font-bold underline">{wiki.name}</a>
				<div>Joined {wiki.joined}</div>
				<button
					class="cursor-pointer underline disabled:opacity-50"
					disabled={isLoading}
					onclick={() => leaveWiki(wiki)}
				>
					Delete account on {wiki.name}
				</button>
			</li>
		{/each}
	</ul>
{/if}
<Button onclick={deleteEverything} disabled={isLoading}>Delete all my accounts</Button>
<p role="alert">{message}</p>
