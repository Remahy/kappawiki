import { oauthProvider } from '@better-auth/oauth-provider';
import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { genericOAuth, jwt } from 'better-auth/plugins';
import type { PrismaClient } from '../../generated/prisma/client.ts';
import { accountRemoval } from './accountRemoval.ts';
import { getBan } from './bans.ts';
import { twitch } from './twitch.ts';
import { wikiAuthentication } from './wikiAuthentication.ts';
import { getWikiLoginOptions } from './wikiLogin.ts';

const DAY_IN_SECONDS = 60 * 60 * 24;

type Options = {
	origin: string;
	secret: string;
	twitchClientId: string;
	twitchClientSecret: string;
	prisma: PrismaClient;
	database?: ReturnType<typeof prismaAdapter>;
};

export const createAuth = ({
	origin,
	secret,
	twitchClientId,
	twitchClientSecret,
	prisma,
	database = prismaAdapter(prisma, { provider: 'postgresql' }),
}: Options) => {
	const errorURL = `${origin}/login-error`;

	return betterAuth({
		appName: 'KappaWiki',
		baseURL: origin,
		secret,
		database,
		// The name and picture come from Twitch, and the wikis trust them.
		disabledPaths: [
			'/account-info',
			'/change-email',
			'/change-password',
			'/delete-user/callback',
			'/get-access-token',
			'/link-social',
			'/list-accounts',
			'/oauth2/client/rotate-keys',
			'/oauth2/client/rotate-secret',
			'/oauth2/consent',
			'/oauth2/continue',
			'/oauth2/create-client',
			'/oauth2/delete-client',
			'/oauth2/delete-consent',
			'/oauth2/get-client',
			'/oauth2/get-clients',
			'/oauth2/get-consent',
			'/oauth2/get-consents',
			'/oauth2/public-client',
			'/oauth2/public-client-prelogin',
			'/oauth2/register',
			'/oauth2/update-client',
			'/oauth2/update-consent',
			'/refresh-token',
			'/request-password-reset',
			'/reset-password',
			'/reset-password/:token',
			'/send-verification-email',
			'/sign-in/email',
			'/sign-up/email',
			'/token',
			'/unlink-account',
			'/update-session',
			'/update-user',
			'/verify-email',
			'/verify-password',
		],
		session: { expiresIn: 60 * DAY_IN_SECONDS },
		user: { additionalFields: { role: { type: 'string', required: false, input: false } } },
		account: { accountLinking: { enabled: false }, updateAccountOnSignIn: false },
		databaseHooks: {
			account: {
				create: {
					// Twitch's tokens are only needed during the login.
					before: () =>
						Promise.resolve({
							data: {
								accessToken: null,
								refreshToken: null,
								idToken: null,
								accessTokenExpiresAt: null,
								refreshTokenExpiresAt: null,
							},
						}),
				},
			},
		},
		advanced: {
			// Better Auth turns this check off in tests.
			disableOriginCheck: false,
			ipAddress: { ipAddressHeaders: ['x-real-ip'] },
		},
		onAPIError: { errorURL },
		rateLimit: {
			// A wiki sends these for everyone who uses it, all from one address.
			customRules: {
				'/oauth2/end-session': false,
				'/oauth2/introspect': false,
				'/oauth2/token': false,
			},
		},
		plugins: [
			jwt({ disableSettingJwtHeader: true }),
			genericOAuth({
				config: [
					twitch({
						clientId: twitchClientId,
						clientSecret: twitchClientSecret,
						errorURL,
						isWhitelisted: async (providerAccountId) =>
							Boolean(
								await prisma.whitelistedAccounts.findFirst({
									where: { provider: 'twitch', providerAccountId },
								})
							),
					}),
				],
			}),
			oauthProvider(
				getWikiLoginOptions({
					isLocal: new URL(origin).hostname === 'localhost',
					getTwitchId: async (userId) =>
						(await prisma.account.findFirst({ where: { userId, providerId: 'twitch' } }))
							?.accountId,
					getBan: (userId) => getBan(prisma, userId),
				})
			),
			accountRemoval(),
			wikiAuthentication(),
		],
	});
};
