import { registerWikis } from '../src/lib/auth/registerWikis.ts';
import { auth, prisma } from './auth.ts';

const { hostname, host, origin } = new URL(process.argv[2] ?? 'http://localhost:5173');
if (hostname !== 'localhost') {
	throw new Error('Only for wikis on localhost. Add other wikis to src/lib/wikis.ts.');
}

// Better Auth refuses to register http addresses, so they are filled in afterwards.
const [{ clientId, clientSecret }] = await registerWikis(auth, [
	{ name: host, url: 'https://local-wiki.example' },
]);
await prisma.oauthClient.update({
	where: { clientId },
	data: {
		uri: origin,
		redirectUris: [`${origin}/auth/callback/kappa`],
		backchannelLogoutUri: `${origin}/backchannel-logout`,
	},
});

if (clientSecret) {
	console.log(`\nRegistered ${host}. Put these in its .env, the secret is not shown again:`);
	console.log(`AUTH_KAPPA_ID=${clientId}`);
	console.log(`AUTH_KAPPA_SECRET=${clientSecret}`);
	console.log(`AUTH_KAPPA_ISSUER=${auth.options.baseURL}/api/auth`);
} else {
	console.log(`Updated ${host}.`);
}

await prisma.$disconnect();
