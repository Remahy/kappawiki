import { afterEach, expect, test, vi } from 'vitest';
import { createTestAuth, getTwitchUser, ORIGIN, YEAR_IN_MS } from './auth.fixtures.ts';

afterEach(() => {
	vi.unstubAllGlobals();
});

test('sends people to Twitch without asking for permissions', async () => {
	const { logIn } = createTestAuth();
	const { twitchURL } = await logIn();

	expect(twitchURL.origin + twitchURL.pathname).toBe('https://id.twitch.tv/oauth2/authorize');
	expect(twitchURL.searchParams.get('client_id')).toBe('client-id');
	expect(twitchURL.searchParams.get('scope')).toBe('');
	expect(twitchURL.searchParams.get('redirect_uri')).toBe(`${ORIGIN}/api/auth/callback/twitch`);
});

test('creates a user at the first login', async () => {
	const { auth, db, logIn, twitch } = createTestAuth();
	const { callback, cookie } = await logIn();

	expect(callback.headers.get('location')).toBe('/');
	expect(db.user).toMatchObject([
		{
			name: 'old_viewer',
			image: twitch.user.profile_image_url,
			email: 'twitch-1001@users.kappa.invalid',
		},
	]);
	expect(db.account).toMatchObject([{ providerId: 'twitch', accountId: '1001' }]);
	expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toMatchObject({
		user: { name: 'old_viewer' },
	});
});

test('keeps the user after a Twitch rename', async () => {
	const { db, logIn, twitch } = createTestAuth();
	await logIn();
	const [{ id }] = db.user;

	twitch.user = getTwitchUser({ login: 'new_name' });
	await logIn();

	expect(db.user).toMatchObject([{ id, name: 'new_name' }]);
});

test("does not keep Twitch's tokens", async () => {
	const { db, logIn } = createTestAuth();
	const noTokens = { accessToken: null, refreshToken: null, idToken: null };

	await logIn();
	expect(db.account).toMatchObject([noTokens]);

	await logIn();
	expect(db.account).toMatchObject([noTokens]);
});

test('refuses a Twitch account under two years old', async () => {
	const { db, logIn, twitch } = createTestAuth();
	twitch.user = getTwitchUser({ created_at: new Date(Date.now() - YEAR_IN_MS).toISOString() });

	const { callback } = await logIn();

	expect(callback.headers.get('location')).toBe(`${ORIGIN}/login-error?error=account_too_new`);
	expect(db.user).toEqual([]);
	expect(db.session).toEqual([]);
});

test('accepts a whitelisted account under two years old', async () => {
	const { db, findWhitelisted, logIn, twitch } = createTestAuth();
	twitch.user = getTwitchUser({ created_at: new Date(Date.now() - YEAR_IN_MS).toISOString() });
	findWhitelisted.mockResolvedValue({ id: 'whitelisted' });

	await logIn();

	expect(findWhitelisted).toHaveBeenCalledWith({
		where: { provider: 'twitch', providerAccountId: '1001' },
	});
	expect(db.user).toHaveLength(1);
});

test('does not let people change their name', async () => {
	const { db, logIn, send } = createTestAuth();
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
	const { auth } = createTestAuth();
	const paths = Object.values(auth.api)
		.filter(({ options }) => !('metadata' in options && 'SERVER_ONLY' in (options.metadata ?? {})))
		.map(({ path }) => path)
		.filter((path) => path && !auth.options.disabledPaths.includes(path));

	expect(paths.sort()).toEqual([
		'/callback/:id',
		'/delete-user',
		'/error',
		'/get-session',
		'/jwks',
		'/leave-wiki',
		'/list-sessions',
		'/oauth2/authorize',
		'/oauth2/end-session',
		'/oauth2/end-session/confirm',
		'/oauth2/introspect',
		'/oauth2/revoke',
		'/oauth2/token',
		'/oauth2/userinfo',
		'/ok',
		'/revoke-other-sessions',
		'/revoke-session',
		'/revoke-sessions',
		'/sign-in/social',
		'/sign-out',
	]);
});
