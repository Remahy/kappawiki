import { createHash } from 'node:crypto';
import { decodeJwt } from 'jose';
import { afterEach, expect, test, vi } from 'vitest';
import { registerWikis, replaceSecret } from './registerWikis.ts';
import { createTestAuth, getCookies, ORIGIN } from './auth.fixtures.ts';

const FORSEN = { name: 'forsen.wiki', url: 'https://forsen.wiki' };
const NYMN = { name: 'nymn.kappa.wiki', url: 'https://nymn.kappa.wiki' };
const CODE_VERIFIER = 'code-verifier-code-verifier-code-verifier-1';

type TestAuth = ReturnType<typeof createTestAuth>;
type Client = Awaited<ReturnType<typeof registerWikis>>[number];

const getAuthorizePath = ({ url }: typeof FORSEN, { clientId }: Client) =>
	`/api/auth/oauth2/authorize?${new URLSearchParams({
		client_id: clientId,
		redirect_uri: `${url}/auth/callback/kappa`,
		response_type: 'code',
		scope: 'openid profile',
		state: 'state',
		code_challenge: createHash('sha256').update(CODE_VERIFIER).digest('base64url'),
		code_challenge_method: 'S256',
	}).toString()}`;

/** What a wiki's server sends: a form, without cookies or an origin. */
const sendFromWiki = async (
	{ auth }: TestAuth,
	{ clientId, clientSecret }: Client,
	path: string,
	body: Record<string, string>
) => {
	const res = await auth.handler(
		new Request(new URL(`/api/auth/oauth2/${path}`, ORIGIN), {
			method: 'POST',
			headers: { authorization: `Basic ${btoa(`${clientId}:${clientSecret}`)}` },
			body: new URLSearchParams(body),
		})
	);
	return { status: res.status, body: (await res.json().catch(() => null)) as never };
};

const getTokens = async (testAuth: TestAuth, wiki: typeof FORSEN, client: Client, url: string) => {
	const { body } = await sendFromWiki(testAuth, client, 'token', {
		grant_type: 'authorization_code',
		code: new URL(url).searchParams.get('code') ?? '',
		redirect_uri: `${wiki.url}/auth/callback/kappa`,
		code_verifier: CODE_VERIFIER,
	});
	return body as { access_token: string; id_token: string; expires_in: number };
};

const isActive = async (testAuth: TestAuth, client: Client, token: string) => {
	const { body } = await sendFromWiki(testAuth, client, 'introspect', { token });
	return (body as { active: boolean }).active;
};

afterEach(() => {
	vi.unstubAllGlobals();
});

test('registers a wiki once, and updates it after that', async () => {
	const { auth, db } = createTestAuth();
	const [first] = await registerWikis(auth, [FORSEN]);
	const [second] = await registerWikis(auth, [{ ...FORSEN, url: 'https://www.forsen.wiki' }]);

	expect(first.clientSecret).toEqual(expect.any(String));
	expect(second).toEqual({ name: 'forsen.wiki', clientId: first.clientId });
	expect(db.oauthClient).toMatchObject([
		{
			uri: 'https://www.forsen.wiki',
			redirectUris: ['https://www.forsen.wiki/auth/callback/kappa'],
			backchannelLogoutUri: 'https://www.forsen.wiki/backchannel-logout',
			skipConsent: true,
			enableEndSession: true,
		},
	]);
});

test('a new secret replaces the old one, and nobody is logged out', async () => {
	const testAuth = createTestAuth();
	const { auth, db, logIn, send } = testAuth;
	const [forsen, nymn] = await registerWikis(auth, [FORSEN, NYMN]);
	const { cookie } = await logIn();
	const { headers } = await send(getAuthorizePath(FORSEN, forsen), { headers: { cookie } });
	const url = headers.get('location') ?? '';
	const { access_token } = await getTokens(testAuth, FORSEN, forsen, url);
	const secrets = db.oauthClient.map(({ clientSecret }) => clientSecret);

	const replaced = await replaceSecret(auth, 'forsen.wiki');

	expect(replaced).toMatchObject({ name: 'forsen.wiki', clientId: forsen.clientId });
	expect((await sendFromWiki(testAuth, forsen, 'introspect', { token: access_token })).status).toBe(
		401
	);
	expect(await isActive(testAuth, replaced as Client, access_token)).toBe(true);
	expect(db.oauthClient[0].clientSecret).not.toBe(secrets[0]);
	expect(db.oauthClient[1]).toMatchObject({ clientId: nymn.clientId, clientSecret: secrets[1] });
	expect(db.user).toHaveLength(1);
});

test('no new secret for a wiki that is not registered', async () => {
	const { auth } = createTestAuth();
	await registerWikis(auth, [FORSEN]);

	expect(await replaceSecret(auth, 'nymn.kappa.wiki')).toBeNull();
});

test('leaves no admin behind, and no wiki belongs to one', async () => {
	const { auth, db } = createTestAuth();
	await registerWikis(auth, [FORSEN]);

	expect(db.user).toEqual([]);
	expect(db.session).toEqual([]);
	expect(db.oauthClient[0].userId ?? null).toBeNull();
});

test('works after a run that was cut off', async () => {
	const { auth, db } = createTestAuth();
	const { internalAdapter } = await auth.$context;
	await internalAdapter.createUser(
		{ name: 'x', email: 'wiki-registration@users.kappa.invalid', role: 'admin' },
		{ method: 'admin' }
	);

	expect(await registerWikis(auth, [FORSEN])).toHaveLength(1);
	expect(db.user).toEqual([]);
});

test('logs in on two wikis, and logs out of both at once', async () => {
	const testAuth = createTestAuth();
	const { auth, logIn, send, sendToWiki } = testAuth;
	const [forsen, nymn] = await registerWikis(auth, [FORSEN, NYMN]);

	const loginPage = (await send(getAuthorizePath(FORSEN, forsen))).headers.get('location') ?? '';
	expect(new URL(loginPage, ORIGIN).pathname).toBe('/login');

	const { callback, cookie } = await logIn(new URL(loginPage, ORIGIN).search.slice(1));
	const forsenURL = callback.headers.get('location') ?? '';
	expect(forsenURL).toMatch(/^https:\/\/forsen\.wiki\/auth\/callback\/kappa\?/);
	const forsenTokens = await getTokens(testAuth, FORSEN, forsen, forsenURL);
	expect(forsenTokens.expires_in).toBe(60 * 60 * 24 * 30);
	expect(decodeJwt(forsenTokens.id_token)).toMatchObject({
		iss: `${ORIGIN}/api/auth`,
		aud: forsen.clientId,
		name: 'old_viewer',
		twitch_id: '1001',
	});

	const second = await send(getAuthorizePath(NYMN, nymn), { headers: { cookie } });
	const nymnURL = second.headers.get('location') ?? '';
	expect(nymnURL).toMatch(/^https:\/\/nymn\.kappa\.wiki\/auth\/callback\/kappa\?/);
	const nymnTokens = await getTokens(testAuth, NYMN, nymn, nymnURL);
	expect(await isActive(testAuth, nymn, nymnTokens.access_token)).toBe(true);

	const { status } = await sendFromWiki(testAuth, forsen, 'end-session', {
		id_token_hint: forsenTokens.id_token,
		client_id: forsen.clientId,
	});
	expect(status).toBe(200);
	expect(await isActive(testAuth, nymn, nymnTokens.access_token)).toBe(false);
	await vi.waitFor(() =>
		expect(sendToWiki.mock.calls.map(([url]) => url).sort()).toEqual([
			'https://forsen.wiki/backchannel-logout',
			'https://nymn.kappa.wiki/backchannel-logout',
		])
	);
	expect(
		getCookies(await send(getAuthorizePath(NYMN, nymn), { headers: { cookie } }))
	).not.toContain('session_token=ey');
});

test('sends nobody to an address that is not registered', async () => {
	const { auth, send } = createTestAuth();
	const [forsen] = await registerWikis(auth, [FORSEN]);

	const res = await send(getAuthorizePath({ ...FORSEN, url: 'https://evil.example' }, forsen));

	expect(res.headers.get('location') ?? '').not.toContain('evil.example/');
});

test.each([
	['http://localhost:5174', true],
	[ORIGIN, false],
])('with KappaWiki on %s, a wiki on localhost can log in: %s', async (origin, isAllowed) => {
	const { auth, db, logIn, send } = createTestAuth({ origin });
	const [wiki] = await registerWikis(auth, [FORSEN]);
	const local = { ...FORSEN, url: 'http://localhost:5173' };
	db.oauthClient[0].redirectUris = [`${local.url}/auth/callback/kappa`];

	const { cookie } = await logIn();
	const res = await send(getAuthorizePath(local, wiki), { headers: { cookie } });

	expect((res.headers.get('location') ?? '').startsWith(`${local.url}/auth/callback/kappa?`)).toBe(
		isAllowed
	);
});
