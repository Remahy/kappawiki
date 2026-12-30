import type { PrismaClient } from '../../generated/prisma/client.ts';
import { confirmUpload } from './confirmUpload.ts';
import type { Storage } from './storage.ts';

const DAY_IN_MS = 24 * 60 * 60 * 1000;

export const cleanUpUploads = async (prisma: PrismaClient, storage: Storage, now = new Date()) => {
	const isAbandoned = {
		storedAt: null,
		createdAt: { lt: new Date(now.getTime() - DAY_IN_MS) },
	};
	const files = await prisma.file.findMany({ where: isAbandoned, select: { hash: true } });

	for (const { hash } of files) {
		try {
			const { type } = await confirmUpload(prisma, storage, hash);

			if (type === 'missing') {
				// Checked again, in case it was claimed in the meantime.
				await prisma.$transaction([
					prisma.fileUse.deleteMany({ where: { hash, file: isAbandoned } }),
					prisma.file.deleteMany({ where: { hash, ...isAbandoned } }),
				]);
			}
		} catch (err) {
			console.warn(`Could not clean up the upload ${hash}.`, err);
		}
	}
};
