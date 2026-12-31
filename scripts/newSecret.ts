import { replaceSecret } from '../src/lib/auth/registerWikis.ts';
import { auth, prisma } from './auth.ts';

const name = process.argv[2];
const wiki = name ? await replaceSecret(auth, name) : null;

if (!name) {
	console.error('Usage: npm run new-secret <name of the wiki>');
	process.exitCode = 1;
} else if (!wiki) {
	console.error(`No wiki called ${name} is registered.`);
	process.exitCode = 1;
} else {
	console.log(`Put this in the .env of ${name}, the secret is not shown again:`);
	console.log(`AUTH_KAPPA_SECRET=${wiki.clientSecret}`);
}

await prisma.$disconnect();
