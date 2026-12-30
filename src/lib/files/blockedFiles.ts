import type { PrismaClient } from '../../generated/prisma/client.ts';
import type { Storage } from './storage.ts';

const TWO_HOURS_IN_MS = 2 * 60 * 60 * 1000;

type Block = { hash: string; reason: string; blockedById: string };

const deleteFile = async (prisma: PrismaClient, storage: Storage, hash: string) => {
	await prisma.$transaction([
		prisma.fileUse.deleteMany({ where: { hash } }),
		prisma.file.deleteMany({ where: { hash } }),
	]);
	await storage.delete(hash);
	await storage.clearCache(hash);
};

export const blockFile = async (
	prisma: PrismaClient,
	storage: Storage,
	{ hash, ...block }: Block
) => {
	const data = { ...block, createdAt: new Date(), deletedAt: null };
	await prisma.blockedFile.upsert({ where: { hash }, create: { hash, ...data }, update: data });
	await deleteFile(prisma, storage, hash);
};

/** Deletes blocked files again, because upload links from before the block work for an hour. */
export const deleteBlockedFiles = async (
	prisma: PrismaClient,
	storage: Storage,
	now = new Date()
) => {
	const files = await prisma.blockedFile.findMany({
		where: { deletedAt: null, createdAt: { lt: new Date(now.getTime() - TWO_HOURS_IN_MS) } },
		select: { hash: true },
	});

	for (const { hash } of files) {
		try {
			await deleteFile(prisma, storage, hash);
			await prisma.blockedFile.updateMany({ where: { hash }, data: { deletedAt: now } });
		} catch (err) {
			console.warn(`Could not delete the blocked file ${hash}.`, err);
		}
	}
};
