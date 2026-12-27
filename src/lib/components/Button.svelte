<script lang="ts">
	import type { HTMLButtonAttributes } from 'svelte/elements';

	let { children, ...rest }: HTMLButtonAttributes = $props();
</script>

<button
	{...rest}
	class="min-h-11 cursor-pointer border-2 px-6 font-bold hover:bg-black hover:text-white disabled:pointer-events-none disabled:opacity-50 dark:hover:bg-white dark:hover:text-black"
>
	{@render children?.()}
</button>
