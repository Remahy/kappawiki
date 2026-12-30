import { memoryAdapter } from 'better-auth/adapters/memory';
import { vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client.ts';
import { createAuth } from './createAuth.ts';

export const ORIGIN = 'https://kappa.wiki';
export const YEAR_IN_MS = 31_556_952_000;

type Row = Record<string, unknown>;

export const getTwitchUser = (user = {}) => ({
	id: '1001',
	login: 'old_viewer',
	profile_image_url: 'https://static-cdn.jtvnw.net/1001.png',
	created_at: new Date(Date.now() - 3 * YEAR_IN_MS).toISOString(),
	...user,
});

export const getCookies = (res: Response) =>
	res.headers
		.getSetCookie()
		.map((cookie) => cookie.split(';')[0])
		.join('; ');

/** The real login with a database in memory and made-up answers from Twitch and the wikis. */
export const createTestAuth = ({ origin = ORIGIN } = {}) => {
	const twitch = { user: getTwitchUser() };
	const findWhitelisted = vi.fn().mockResolvedValue(null);
	const sendToWiki = vi.fn((_url: string, _body: string) => Response.json({}));
	const db = {
		ban: [] as Row[],
		user: [] as Row[],
		session: [] as Row[],
		account: [] as Row[],
		verification: [] as Row[],
		jwks: [] as Row[],
		oauthClient: [] as Row[],
		oauthClientResource: [] as Row[],
		oauthResource: [] as Row[],
		oauthAccessToken: [] as Row[],
		oauthRefreshToken: [] as Row[],
		oauthConsent: [] as Row[],
		oauthClientAssertion: [] as Row[],
		pendingPurge: [] as Row[],
	};
	const fileUses: Row[] = [];

	vi.stubGlobal('fetch', async (input: string | URL | Request, init?: RequestInit) => {
		const request = new Request(input, init);
		if (request.url === 'https://id.twitch.tv/oauth2/token') {
			return Response.json({ access_token: 'token', token_type: 'bearer', expires_in: 3600 });
		}
		if (request.url === 'https://api.twitch.tv/helix/users') {
			return Response.json({ data: [twitch.user] });
		}
		return sendToWiki(request.url, await request.text());
	});

	const prisma = {
		whitelistedAccounts: { findFirst: findWhitelisted },
		account: {
			findFirst: ({ where }: { where: { userId: string } }) =>
				Promise.resolve(db.account.find(({ userId }) => userId === where.userId)),
		},
		ban: {
			findUnique: ({ where }: { where: { twitchId: string } }) =>
				Promise.resolve(db.ban.find(({ twitchId }) => twitchId === where.twitchId) ?? null),
		},
		fileUse: {
			updateMany: ({ where, data }: { where: Row; data: Row }) => {
				fileUses
					.filter(
						({ uploaderId, clientId }) =>
							uploaderId === where.uploaderId && clientId === where.clientId
					)
					.forEach((use) => Object.assign(use, data));
				return Promise.resolve();
			},
		},
	} as unknown as PrismaClient;

	const auth = createAuth({
		origin,
		secret: 'test-secret-test-secret-test-secret',
		twitchClientId: 'client-id',
		twitchClientSecret: 'client-secret',
		prisma,
		database: memoryAdapter(db),
	});

	const send = (path: string, { headers, ...init }: RequestInit = {}) =>
		auth.handler(
			new Request(new URL(path, origin), {
				...init,
				headers: { origin, 'content-type': 'application/json', ...headers },
			})
		);

	/** `oauthQuery` is what a wiki's login request adds to the address of the login page. */
	const logIn = async (oauthQuery?: string) => {
		const start = await send('/api/auth/sign-in/social', {
			method: 'POST',
			body: JSON.stringify({ provider: 'twitch', callbackURL: '/', oauth_query: oauthQuery }),
		});
		const { url } = (await start.json()) as { url: string };
		const twitchURL = new URL(url);
		const callback = await send(
			`/api/auth/callback/twitch?code=abc&state=${twitchURL.searchParams.get('state')}`,
			{ headers: { cookie: getCookies(start), 'sec-fetch-mode': 'navigate' } }
		);
		return { twitchURL, callback, cookie: getCookies(callback) };
	};

	return { auth, db, fileUses, findWhitelisted, logIn, send, sendToWiki, twitch };
};
