import type { PrismaClient } from '../../generated/prisma/client.ts';

export const getBan = async (prisma: PrismaClient, userId: string) => {
	const account = await prisma.account.findFirst({ where: { userId, providerId: 'twitch' } });

	return (
		account &&
		prisma.ban.findUnique({
			where: { twitchId: account.accountId },
			select: { reason: true, createdAt: true },
		})
	);
};
