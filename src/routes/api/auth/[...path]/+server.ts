import { toSvelteKitHandler } from 'better-auth/svelte-kit';
import { auth } from '#lib/auth.server.ts';

// https://github.com/better-auth/better-auth/blob/v1.7.31/packages/better-auth/src/integrations/svelte-kit.ts
export const fallback = toSvelteKitHandler(auth);
