<script lang="ts">
	import '../app.css';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<main class="flex min-h-svh flex-col items-center justify-center gap-4 p-4 text-center text-lg">
	{@render children()}
</main>
