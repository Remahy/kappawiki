import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// https://github.com/sveltejs/cli/blob/main/packages/sv/src/create/templates/minimal/vite.config.ts
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true,
			},
			adapter: adapter(),
		}),
	],
	// 5173 is used by forsen.wiki.
	server: { port: 5174, strictPort: true },
	// Vite bundles better-auth. Without this, the plugin loads a second copy that knows nothing of the first.
	ssr: { noExternal: ['@better-auth/oauth-provider'] },
	test: {
		include: ['{src,scripts}/**/*.test.ts'],
	},
});
