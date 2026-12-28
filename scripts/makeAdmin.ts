import { prisma } from './auth.ts';

const twitchId = process.argv[2];
const account =
	twitchId &&
	(await prisma.account.findFirst({
		where: { providerId: 'twitch', accountId: twitchId },
		select: { user: true },
	}));

if (!twitchId) {
	console.error('Usage: npm run make-admin <Twitch ID>');
	process.exitCode = 1;
} else if (!account) {
	console.error(`Nobody with the Twitch ID ${twitchId} has logged in on kappa.wiki.`);
	process.exitCode = 1;
} else {
	await prisma.user.update({ where: { id: account.user.id }, data: { role: 'admin' } });
	console.log(`${account.user.name} is now an admin.`);
}

await prisma.$disconnect();
