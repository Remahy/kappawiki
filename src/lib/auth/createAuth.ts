import { betterAuth } from 'better-auth';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { genericOAuth } from 'better-auth/plugins';
import type { PrismaClient } from '../../generated/prisma/client.ts';
import { twitch } from './twitch.ts';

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
		appName: 'kappa.wiki',
		baseURL: origin,
		secret,
		database,
		// The name and picture come from Twitch, and the wikis trust them.
		disabledPaths: [
			'/account-info',
			'/change-email',
			'/change-password',
			'/get-access-token',
			'/link-social',
			'/list-accounts',
			'/refresh-token',
			'/request-password-reset',
			'/reset-password',
			'/reset-password/:token',
			'/send-verification-email',
			'/sign-in/email',
			'/sign-up/email',
			'/unlink-account',
			'/update-session',
			'/update-user',
			'/verify-email',
			'/verify-password',
		],
		session: { expiresIn: 60 * DAY_IN_SECONDS },
		account: { accountLinking: { enabled: false } },
		advanced: { ipAddress: { ipAddressHeaders: ['x-real-ip'] } },
		onAPIError: { errorURL },
		plugins: [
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
		],
	});
};
