import { createHash } from 'node:crypto';
import { afterEach, expect, test, vi } from 'vitest';
import { createTestAuth, ORIGIN } from './auth.fixtures.ts';
import { registerWikis } from './registerWikis.ts';

afterEach(() => {
	vi.unstubAllGlobals();
});

const BAN = { twitchId: '1001', reason: 'Spam bot' };

const createWithWiki = async () => {
	const testAuth = createTestAuth();
	const { auth, db, logIn, send } = testAuth;
	const [{ clientId, clientSecret }] = await registerWikis(auth, [
		{ name: 'forsen.wiki', url: 'https://forsen.wiki' },
	]);
	const { cookie } = await logIn();

	const logInToWiki = () =>
		db.oauthAccessToken.splice(0, Infinity, {
			id: 'token',
			token: createHash('sha256').update('token').digest('base64url'),
			clientId,
			userId: db.user[0].id,
			sessionId: db.session[0].id,
			scopes: ['openid'],
			createdAt: new Date(),
			expiresAt: new Date(Date.now() + 60_000),
		});
	logInToWiki();

	const checkLogin = async () => {
		const res = await send('/api/auth/oauth2/introspect', {
			method: 'POST',
			headers: {
				authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}`,
				'content-type': 'application/x-www-form-urlencoded',
			},
			body: 'token=token&token_type_hint=access_token',
		});

		return (await res.json()) as Record<string, unknown>;
	};

	return { ...testAuth, checkLogin, cookie, logInToWiki };
};

test('a wiki hears about a ban and its reason when it checks a login', async () => {
	const { checkLogin, db } = await createWithWiki();

	const before = await checkLogin();
	expect(before.active).toBe(true);
	expect(before).not.toHaveProperty('banned');

	db.ban.push(BAN);
	expect(await checkLogin()).toMatchObject({
		active: true,
		banned: true,
		ban_reason: 'Spam bot',
	});

	db.ban.pop();
	expect(await checkLogin()).not.toHaveProperty('banned');
});

test('banned people can still log in', async () => {
	const { db, logIn } = createTestAuth();
	db.ban.push(BAN);

	const { callback } = await logIn();

	expect(callback.headers.get('location')).toBe('/');
	expect(db.session).toHaveLength(1);
});

test('a ban stays after deleting the account', async () => {
	const { checkLogin, cookie, db, logIn, logInToWiki, send } = await createWithWiki();
	db.ban.push(BAN);

	const res = await send('/api/auth/delete-user', {
		method: 'POST',
		headers: { cookie, origin: ORIGIN },
		body: '{}',
	});
	expect(res.status).toBe(200);
	expect(db.user).toEqual([]);

	await logIn();
	logInToWiki();
	expect(await checkLogin()).toMatchObject({ active: true, banned: true });
});
