import { getOAuthProviderApi } from '@better-auth/oauth-provider';
import type { BetterAuthPlugin } from 'better-auth';
import { createAuthEndpoint } from 'better-auth/api';

export const wikiAuthentication = () =>
	({
		id: 'wiki-authentication',
		endpoints: {
			authenticateWiki: createAuthEndpoint.serverOnly(
				{ method: 'POST', requireRequest: true },
				async (ctx) => {
					const provider = ctx.context.getPlugin('oauth-provider');
					if (!provider) {
						throw new Error('The OAuth provider plugin is missing.');
					}

					const { clientId } = await getOAuthProviderApi(
						ctx,
						provider.options
					).authenticateClient();

					return { clientId };
				}
			),
		},
	}) satisfies BetterAuthPlugin;
