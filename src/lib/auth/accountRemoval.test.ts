import { createLocalJWKSet, jwtVerify } from 'jose';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { registerWikis } from './registerWikis.ts';
import { createTestAuth, ORIGIN } from './auth.fixtures.ts';

const FORSEN = { name: 'forsen.wiki', url: 'https://forsen.wiki' };
const NYMN = { name: 'nymn.kappa.wiki', url: 'https://nymn.kappa.wiki' };
const DAY_IN_MS = 24 * 60 * 60 * 1000;

const createLoggedIn = async () => {
	const testAuth = createTestAuth();
	const { auth, db, logIn, send, sendToWiki } = testAuth;
	const [forsen, nymn] = await registerWikis(auth, [FORSEN, NYMN]);
	const { cookie } = await logIn();
	const userId = db.user[0].id as string;

	for (const { clientId } of [forsen, forsen, nymn]) {
		db.oauthAccessToken.push({ id: crypto.randomUUID(), clientId, userId, createdAt: new Date() });
	}

	const post = (path: string, body = {}, headers = {}) =>
		send(`/api/auth${path}`, {
			method: 'POST',
			headers: { cookie, ...headers },
			body: JSON.stringify(body),
		});
	const getSentURLs = () => sendToWiki.mock.calls.map(([url]) => url).sort();
	const accept = () => new Response(null, { status: 202 });

	return { ...testAuth, accept, forsen, getSentURLs, nymn, post, userId };
};

beforeEach(() => {
	vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
	vi.useRealTimers();
});

test('leaves one wiki, and tells only that wiki', async () => {
	const { accept, auth, db, forsen, getSentURLs, nymn, post, sendToWiki, userId } =
		await createLoggedIn();
	sendToWiki.mockImplementation(accept);

	expect((await post('/leave-wiki', { clientId: forsen.clientId })).status).toBe(200);

	await vi.waitFor(() => expect(db.pendingPurge).toEqual([]));
	expect(getSentURLs()).toEqual(['https://forsen.wiki/security-events']);
	expect(db.oauthAccessToken.map(({ clientId }) => clientId)).toEqual([nymn.clientId]);
	expect(db.user).toHaveLength(1);

	const { payload, protectedHeader } = await jwtVerify(
		sendToWiki.mock.calls[0][1],
		createLocalJWKSet(await auth.api.getJwks()),
		{ issuer: `${ORIGIN}/api/auth`, audience: forsen.clientId }
	);
	expect(protectedHeader.typ).toBe('secevent+jwt');
	expect(payload).toMatchObject({
		sub_id: { format: 'iss_sub', iss: `${ORIGIN}/api/auth`, sub: userId },
		events: { 'https://schemas.openid.net/secevent/risc/event-type/account-purged': {} },
	});
});

test('leaving a wiki forgets who uploaded files there', async () => {
	const { accept, db, fileUses, forsen, nymn, post, sendToWiki, userId } = await createLoggedIn();
	sendToWiki.mockImplementation(accept);
	fileUses.push(
		{ clientId: forsen.clientId, uploaderId: userId },
		{ clientId: forsen.clientId, uploaderId: 'viewer' },
		{ clientId: nymn.clientId, uploaderId: userId }
	);

	await post('/leave-wiki', { clientId: forsen.clientId });

	await vi.waitFor(() => expect(db.pendingPurge).toEqual([]));
	expect(fileUses.map(({ uploaderId }) => uploaderId)).toEqual([null, 'viewer', userId]);
});

test('deletes the account everywhere, and tells every wiki', async () => {
	const { accept, db, getSentURLs, post, sendToWiki } = await createLoggedIn();
	sendToWiki.mockImplementation(accept);

	expect((await post('/delete-user')).status).toBe(200);

	await vi.waitFor(() => expect(db.pendingPurge).toEqual([]));
	expect(getSentURLs()).toEqual([
		'https://forsen.wiki/security-events',
		'https://nymn.kappa.wiki/security-events',
	]);
	expect(db.user).toEqual([]);
	expect(db.session).toEqual([]);
	expect(db.account).toEqual([]);
});

test('tries again until the wiki confirms', async () => {
	const { accept, auth, db, forsen, post, sendToWiki } = await createLoggedIn();
	sendToWiki.mockImplementation(() => new Response(null, { status: 500 }));

	await post('/leave-wiki', { clientId: forsen.clientId });
	await vi.waitFor(() => expect(sendToWiki).toHaveBeenCalledOnce());
	await auth.api.deliverPurges();
	expect(db.pendingPurge).toHaveLength(1);

	sendToWiki.mockImplementation(accept);
	await auth.api.deliverPurges();
	expect(db.pendingPurge).toEqual([]);
});

test('a wiki that is down does not hold up the others', async () => {
	const { accept, auth, db, forsen, nymn, sendToWiki } = await createLoggedIn();
	const requestedAt = new Date();
	for (let i = 0; i < 150; i++) {
		db.pendingPurge.push({ id: `f${i}`, clientId: forsen.clientId, subject: `${i}`, requestedAt });
	}
	db.pendingPurge.push({ id: 'n', clientId: nymn.clientId, subject: '1', requestedAt });
	sendToWiki.mockImplementation((url) => {
		if (url.startsWith(FORSEN.url)) {
			throw new TypeError('fetch failed');
		}
		return accept();
	});

	await auth.api.deliverPurges();

	expect(sendToWiki).toHaveBeenCalledTimes(2);
	expect(db.pendingPurge).toHaveLength(150);
	expect(db.pendingPurge.every(({ clientId }) => clientId === forsen.clientId)).toBe(true);
});

test('refuses a wiki without an account, another site and an old login', async () => {
	const { db, forsen, post } = await createLoggedIn();

	expect((await post('/leave-wiki', { clientId: 'unknown' })).status).toBe(404);
	const origin = { origin: 'https://forsen.wiki', 'sec-fetch-site': 'same-site' };
	const body = { clientId: forsen.clientId };
	expect((await post('/leave-wiki', body, origin)).status).toBe(403);
	expect((await post('/delete-user', {}, origin)).status).toBe(403);
	expect((await post('/leave-wiki', body, { cookie: '' })).status).toBe(401);

	vi.useFakeTimers({ now: Date.now() + DAY_IN_MS + 1000, toFake: ['Date'] });
	expect(await (await post('/leave-wiki', body)).json()).toMatchObject({
		code: 'SESSION_NOT_FRESH',
	});
	expect(await (await post('/delete-user')).json()).toMatchObject({ code: 'SESSION_EXPIRED' });

	expect(db.pendingPurge).toEqual([]);
	expect(db.user).toHaveLength(1);
	expect(db.oauthAccessToken).toHaveLength(3);
});

test('coming back after deleting everything gives a new account', async () => {
	const { db, logIn, post, userId } = await createLoggedIn();
	await post('/delete-user');

	await logIn();

	expect(db.user).toHaveLength(1);
	expect(db.user[0].id).not.toBe(userId);
});
