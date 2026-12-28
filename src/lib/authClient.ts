import { oauthProviderClient } from '@better-auth/oauth-provider/client';
import { createAuthClient } from 'better-auth/svelte';

// https://better-auth.com/docs/integrations/svelte-kit#create-a-client
export const authClient = createAuthClient({ plugins: [oauthProviderClient()] });
