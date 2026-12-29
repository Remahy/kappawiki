import { registerWikis } from '../src/lib/auth/registerWikis.ts';
import { WIKIS } from '../src/lib/wikis.ts';
import { auth, prisma } from './auth.ts';

for (const { name, clientId, clientSecret } of await registerWikis(auth, WIKIS)) {
	if (clientSecret) {
		console.log(`\nRegistered ${name}. Put these in its .env, the secret is not shown again:`);
		console.log(`AUTH_KAPPA_ID=${clientId}`);
		console.log(`AUTH_KAPPA_SECRET=${clientSecret}`);
		console.log(`AUTH_KAPPA_ISSUER=${auth.options.baseURL}/api/auth`);
	} else {
		console.log(`Updated ${name}.`);
	}
}

await prisma.$disconnect();
