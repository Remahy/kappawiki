import { memoryAdapter } from 'better-auth/adapters/memory';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client.ts';
import { createAuth } from './createAuth.ts';

const ORIGIN = 'https://kappa.wiki';
const YEAR_IN_MS = 31_556_952_000;

const getTwitchUser = (user = {}) => ({
	id: '1001',
	login: 'old_viewer',
	profile_image_url: 'https://static-cdn.jtvnw.net/1001.png',
	created_at: new Date(Date.now() - 3 * YEAR_IN_MS).toISOString(),
	...user,
});

const findWhitelisted = vi.fn();
let twitchUser = getTwitchUser();
let db: Record<'user' | 'session' | 'account' | 'verification', Record<string, unknown>[]>;
let auth: ReturnType<typeof createAuth>;

const send = (path: string, { headers, ...init }: RequestInit = {}) =>
	auth.handler(
		new Request(new URL(path, ORIGIN), {
			...init,
			headers: { origin: ORIGIN, 'content-type': 'application/json', ...headers },
		})
	);

const getCookies = (res: Response) =>
	res.headers
		.getSetCookie()
		.map((cookie) => cookie.split(';')[0])
		.join('; ');

const logIn = async () => {
	const start = await send('/api/auth/sign-in/social', {
		method: 'POST',
		body: JSON.stringify({ provider: 'twitch', callbackURL: '/' }),
	});
	const { url } = (await start.json()) as { url: string };
	const twitchURL = new URL(url);
	const callback = await send(
		`/api/auth/callback/twitch?code=abc&state=${twitchURL.searchParams.get('state')}`,
		{ headers: { cookie: getCookies(start) } }
	);
	return { twitchURL, callback, cookie: getCookies(callback) };
};

beforeEach(() => {
	db = { user: [], session: [], account: [], verification: [] };
	twitchUser = getTwitchUser();
	findWhitelisted.mockResolvedValue(null);
	vi.stubGlobal('fetch', (input: string | URL | Request) => {
		const { href } = new URL(input instanceof Request ? input.url : input);
		if (href === 'https://id.twitch.tv/oauth2/token') {
			return Promise.resolve(
				Response.json({ access_token: 'token', token_type: 'bearer', expires_in: 3600 })
			);
		}
		if (href === 'https://api.twitch.tv/helix/users') {
			return Promise.resolve(Response.json({ data: [twitchUser] }));
		}
		throw new Error(`Unexpected request to ${href}`);
	});
	auth = createAuth({
		origin: ORIGIN,
		secret: 'test-secret-test-secret-test-secret',
		twitchClientId: 'client-id',
		twitchClientSecret: 'client-secret',
		prisma: { whitelistedAccounts: { findFirst: findWhitelisted } } as unknown as PrismaClient,
		database: memoryAdapter(db),
	});
});

afterEach(() => {
	vi.unstubAllGlobals();
});

test('sends people to Twitch without asking for permissions', async () => {
	const { twitchURL } = await logIn();

	expect(twitchURL.origin + twitchURL.pathname).toBe('https://id.twitch.tv/oauth2/authorize');
	expect(twitchURL.searchParams.get('client_id')).toBe('client-id');
	expect(twitchURL.searchParams.get('scope')).toBe('');
	expect(twitchURL.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/api/auth/callback/twitch`);
});

test('creates a user at the first login', async () => {
	const { callback, cookie } = await logIn();

	expect(callback.headers.get('location')).toBe('/');
	expect(db.user).toMatchObject([
		{
			name: 'old_viewer',
			image: twitchUser.profile_image_url,
			email: 'twitch-1001@users.kappa.invalid',
		},
	]);
	expect(db.account).toMatchObject([{ providerId: 'twitch', accountId: '1001' }]);
	expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toMatchObject({
		user: { name: 'old_viewer' },
	});
});

test('keeps the user after a Twitch rename', async () => {
	await logIn();
	const [{ id }] = db.user;

	twitchUser = getTwitchUser({ login: 'new_name' });
	await logIn();

	expect(db.user).toMatchObject([{ id, name: 'new_name' }]);
});

test('refuses a Twitch account under two years old', async () => {
	twitchUser = getTwitchUser({ created_at: new Date(Date.now() - YEAR_IN_MS).toISOString() });

	const { callback } = await logIn();

	expect(callback.headers.get('location')).toBe(`${ORIGIN}/login-error?error=account_too_new`);
	expect(db.user).toEqual([]);
	expect(db.session).toEqual([]);
});

test('accepts a whitelisted account under two years old', async () => {
	twitchUser = getTwitchUser({ created_at: new Date(Date.now() - YEAR_IN_MS).toISOString() });
	findWhitelisted.mockResolvedValue({ id: 'whitelisted' });

	await logIn();

	expect(findWhitelisted).toHaveBeenCalledWith({
		where: { provider: 'twitch', providerAccountId: '1001' },
	});
	expect(db.user).toHaveLength(1);
});

test('does not let people change their name', async () => {
	const { cookie } = await logIn();

	const res = await send('/api/auth/update-user', {
		method: 'POST',
		headers: { cookie },
		body: JSON.stringify({ name: 'forsen' }),
	});

	expect(res.status).toBe(404);
	expect(db.user).toMatchObject([{ name: 'old_viewer' }]);
});

test('only has these public endpoints', () => {
	const paths = Object.values(auth.api)
		.map(({ path }) => path)
		.filter((path) => path && !auth.options.disabledPaths.includes(path));

	expect(paths.sort()).toEqual([
		'/callback/:id',
		'/delete-user',
		'/delete-user/callback',
		'/error',
		'/get-session',
		'/list-sessions',
		'/ok',
		'/revoke-other-sessions',
		'/revoke-session',
		'/revoke-sessions',
		'/sign-in/social',
		'/sign-out',
	]);
});
