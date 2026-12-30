import type { PrismaClient } from '../../generated/prisma/client.ts';
import type { Storage } from './storage.ts';

const DAYS_KEPT = 30;
const DAY_IN_MS = 24 * 60 * 60 * 1000;

/** Deletes files that no wiki has used for 30 days. */
export const deleteUnusedFiles = async (
	prisma: PrismaClient,
	storage: Storage,
	now = new Date()
) => {
	await prisma.$transaction([
		prisma.file.updateMany({
			where: { unusedSince: { not: null }, uses: { some: {} } },
			data: { unusedSince: null },
		}),
		prisma.file.updateMany({
			where: { unusedSince: null, storedAt: { not: null }, uses: { none: {} } },
			data: { unusedSince: now },
		}),
	]);

	const isUnused = {
		unusedSince: { lte: new Date(now.getTime() - DAYS_KEPT * DAY_IN_MS) },
		uses: { none: {} },
	};
	const [files, wikis] = await Promise.all([
		prisma.file.findMany({ where: isUnused, select: { hash: true } }),
		prisma.oauthClient.findMany({
			where: { fileList: null, fileUses: { some: {} } },
			select: { clientId: true, name: true },
		}),
	]);

	if (!files.length) {
		return;
	}

	// These wikis may have files in storage that aren't known here yet.
	if (wikis.length) {
		const names = wikis.map(({ name, clientId }) => name ?? clientId).join(', ');
		console.log(`Unused files are kept until these wikis send their list of files: ${names}`);
		return;
	}

	for (const { hash } of files) {
		try {
			// The row comes back if the file can't be deleted.
			const isDeleted = await prisma.$transaction(async (tx) => {
				const { count } = await tx.file.deleteMany({ where: { hash, ...isUnused } });

				if (count) {
					await storage.delete(hash);
				}

				return count > 0;
			});

			if (isDeleted) {
				await storage.clearCache(hash);
			}
		} catch (err) {
			console.warn(`Could not fully delete the unused file ${hash}.`, err);
		}
	}
};
