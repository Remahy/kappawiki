import type { PrismaClient } from '../../generated/prisma/client.ts';

export const removeExpiredLogins = (prisma: PrismaClient) => {
	const now = new Date();
	const isExpired = { expiresAt: { lt: now } };

	return prisma.$transaction([
		// Better Auth accepts a token whose session is gone, unless it is revoked.
		prisma.oauthAccessToken.updateMany({
			where: { revoked: null, session: isExpired },
			data: { revoked: now },
		}),
		prisma.session.deleteMany({ where: isExpired }),
		// The first token on a wiki stays, because it says when someone joined.
		prisma.$executeRaw`
			DELETE FROM "oauthAccessToken" token
			USING "oauthAccessToken" earlier
			WHERE token."expiresAt" < ${now}
				AND earlier."userId" = token."userId"
				AND earlier."clientId" = token."clientId"
				AND (earlier."createdAt", earlier.id) < (token."createdAt", token.id)
		`,
	]);
};
