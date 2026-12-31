import { serializeSignedCookie } from 'better-call';
import type { Wiki } from '../wikis.ts';
import type { createAuth } from './createAuth.ts';

const getMetadata = ({ name, url }: Wiki) => ({
	client_name: name,
	client_uri: url,
	redirect_uris: [`${url}/auth/callback/kappa`],
	backchannel_logout_uri: `${url}/backchannel-logout`,
	scope: 'openid profile',
	skip_consent: true,
	enable_end_session: true,
});

const ADMIN_EMAIL = 'wiki-registration@users.kappa.invalid';

/** Only an admin can register wikis, so this makes one and removes it again. */
const withAdmin = async <T>(
	auth: ReturnType<typeof createAuth>,
	run: (headers: Headers) => Promise<T>
) => {
	const { authCookies, internalAdapter, secret } = await auth.$context;
	// Still there if an earlier run was cut off.
	const leftover = await internalAdapter.findUserByEmail(ADMIN_EMAIL);
	if (leftover) {
		await internalAdapter.deleteUser(leftover.user.id);
	}
	const { id } = await internalAdapter.createUser(
		{
			name: 'Wiki registration',
			email: ADMIN_EMAIL,
			role: 'admin',
		},
		{ method: 'admin' }
	);

	try {
		const { token } = await internalAdapter.createSession(id);
		const cookie = await serializeSignedCookie(authCookies.sessionToken.name, token, secret);
		return await run(new Headers({ cookie }));
	} finally {
		await internalAdapter.deleteUser(id);
	}
};

/** Returns the secret of new wikis. It is stored as a hash, so this is the only time to see it. */
export const registerWikis = (auth: ReturnType<typeof createAuth>, wikis: Wiki[]) =>
	withAdmin(auth, async (headers) => {
		const registered = (await auth.api.getOAuthClients({ headers })) ?? [];
		const results: { name: string; clientId: string; clientSecret?: string }[] = [];

		for (const wiki of wikis) {
			const { name } = wiki;
			const clientId = registered.find(({ client_name }) => client_name === name)?.client_id;

			if (clientId) {
				await auth.api.adminUpdateOAuthClient({
					headers,
					body: { client_id: clientId, update: getMetadata(wiki) },
				});
				results.push({ name, clientId });
			} else {
				const { client_id, client_secret } = await auth.api.adminCreateOAuthClient({
					headers,
					body: getMetadata(wiki),
				});
				results.push({ name, clientId: client_id, clientSecret: client_secret });
			}
		}

		return results;
	});

/** The old secret stops working right away. Returns null if no wiki has this name. */
export const replaceSecret = (auth: ReturnType<typeof createAuth>, name: string) =>
	withAdmin(auth, async (headers) => {
		const registered = (await auth.api.getOAuthClients({ headers })) ?? [];
		const wiki = registered.find(({ client_name }) => client_name === name);

		if (!wiki) {
			return null;
		}

		const { client_id, client_secret } = await auth.api.rotateClientSecret({
			headers,
			body: { client_id: wiki.client_id },
		});

		return { name, clientId: client_id, clientSecret: client_secret };
	});
