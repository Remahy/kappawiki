import type { PrismaClient } from '../../generated/prisma/client.ts';
import { checkStoredFile } from './checkFile.ts';
import type { Storage } from './storage.ts';

export const confirmUpload = async (prisma: PrismaClient, storage: Storage, hash: string) => {
	const stored = await storage.read(hash);

	if (!stored) {
		return { type: 'missing' as const };
	}

	const info = await checkStoredFile(stored);

	if ('error' in info) {
		// The rows come back if the file can't be deleted.
		await prisma.$transaction(async (tx) => {
			await tx.fileUse.deleteMany({ where: { hash, file: { storedAt: null } } });
			const { count } = await tx.file.deleteMany({ where: { hash, storedAt: null } });

			if (count) {
				await storage.delete(hash);
			}
		});
		await storage.clearCache(hash).catch((err: unknown) => {
			console.warn(`Could not clear the refused file ${hash} from the cache.`, err);
		});

		return { type: 'refused' as const, message: info.error };
	}

	const file = await prisma.file.update({
		where: { hash },
		data: { width: null, height: null, ...info, storedAt: new Date(), refusal: null },
		select: { contentType: true, width: true, height: true, detection: true },
	});

	return { type: 'stored' as const, file };
};
