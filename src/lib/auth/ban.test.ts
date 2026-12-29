import { afterEach, expect, test, vi } from 'vitest';
import { registerWikis } from './registerWikis.ts';
import { createTestAuth, getTwitchUser, ORIGIN } from './auth.fixtures.ts';

afterEach(() => {
	vi.unstubAllGlobals();
});

const createWithAdmin = async () => {
	const testAuth = createTestAuth();
	const { db, logIn, twitch } = testAuth;
	const admin = await logIn();
	db.user[0].role = 'admin';

	twitch.user = getTwitchUser({ id: '1002', login: 'spam_bot' });
	const bot = await logIn();
	const botId = db.user[1].id as string;

	return { ...testAuth, adminCookie: admin.cookie, botCookie: bot.cookie, botId };
};

test('a ban ends every login, tells the wikis and stops new logins', async () => {
	const { adminCookie, auth, botCookie, botId, db, logIn, sendToWiki } = await createWithAdmin();
	const [{ clientId }] = await registerWikis(auth, [
		{ name: 'forsen.wiki', url: 'https://forsen.wiki' },
	]);
	const { id: sessionId } = db.session.find(({ userId }) => userId === botId)!;
	db.oauthAccessToken.push({
		id: 'token',
		clientId,
		userId: botId,
		sessionId,
		scopes: ['openid'],
		createdAt: new Date(),
		expiresAt: new Date(Date.now() + 60_000),
	});

	await auth.api.banUser({
		headers: new Headers({ cookie: adminCookie }),
		body: { userId: botId, banReason: 'Spam bot' },
	});
	expect(db.user[1]).toMatchObject({
		banReason: 'Spam bot',
		bannedAt: expect.any(Date) as Date,
		bannedById: db.user[0].id,
	});

	expect(await auth.api.getSession({ headers: new Headers({ cookie: botCookie }) })).toBeNull();
	await vi.waitFor(() =>
		expect(sendToWiki.mock.calls.map(([url]) => url)).toEqual([
			'https://forsen.wiki/backchannel-logout',
		])
	);

	const { callback } = await logIn();
	const errorURL = new URL(callback.headers.get('location') ?? '');
	expect(errorURL.origin + errorURL.pathname).toBe(`${ORIGIN}/login-error`);
	expect(errorURL.searchParams.get('error')).toBe('BANNED_USER');
	expect(errorURL.href).not.toContain('Spam');
	expect(db.session.filter(({ userId }) => userId === botId)).toEqual([]);
});

test('people can log in again after an unban', async () => {
	const { adminCookie, auth, botId, db, logIn } = await createWithAdmin();
	const headers = new Headers({ cookie: adminCookie });
	await auth.api.banUser({ headers, body: { userId: botId } });
	await auth.api.unbanUser({ headers, body: { userId: botId } });
	expect(db.user[1]).toMatchObject({ bannedAt: null, bannedById: null });

	await logIn();

	expect(db.session.filter(({ userId }) => userId === botId)).toHaveLength(1);
});

test('only an admin can ban', async () => {
	const { auth, botCookie, db } = await createWithAdmin();

	await expect(
		auth.api.banUser({
			headers: new Headers({ cookie: botCookie }),
			body: { userId: db.user[0].id },
		})
	).rejects.toMatchObject({ status: 'FORBIDDEN' });
	expect(db.user[0].banned).not.toBe(true);
});
