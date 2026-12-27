import { toSvelteKitHandler } from 'better-auth/svelte-kit';
import { auth } from '#lib/auth.server.ts';

export const fallback = toSvelteKitHandler(auth);
