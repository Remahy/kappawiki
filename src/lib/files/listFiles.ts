import { z } from 'zod';
import type { PrismaClient } from '../../generated/prisma/client.ts';
import { checkStoredFile } from './checkFile.ts';
import { hashSchema } from './checkUpload.ts';
import { newUseFields } from './fileUse.ts';
import type { Storage } from './storage.ts';

const MAX_FILES = 100;
const MAX_READS_AT_ONCE = 20;
const HOUR_IN_MS = 60 * 60 * 1000;

const dateSchema = z.iso.datetime().pipe(z.coerce.date());
const startedAtSchema = dateSchema.refine((date) => date <= new Date(), "Can't be in the future.");

export const listSchema = z.object({
	startedAt: startedAtSchema.nullable().default(null),
	files: z
		.array(
			z.object({
				hash: hashSchema,
				...newUseFields,
				// One long name shouldn't stop the whole list.
				name: z
					.string()
					.min(1)
					.transform((name) => name.slice(0, 255)),
				createdAt: dateSchema,
			})
		)
		.max(MAX_FILES)
		.refine(
			(files) => new Set(files.map(({ hash }) => hash)).size === files.length,
			"Can't have the same file twice."
		),
});

export const finishSchema = z.object({
	startedAt: startedAtSchema,
	total: z.int().nonnegative(),
});

const readFile = async (storage: Storage, hash: string) => {
	const stored = await storage.read(hash);

	if (!stored) {
		return { hash, data: null };
	}

	const info = await checkStoredFile(stored);

	if ('error' in info) {
		const { contentType = 'application/octet-stream', size } = stored;

		return { hash, data: { contentType, size, refusal: info.error } };
	}

	return { hash, data: { width: null, height: null, ...info, refusal: null } };
};

const readFiles = async (storage: Storage, hashes: string[]) => {
	const files: Awaited<ReturnType<typeof readFile>>[] = [];

	for (let i = 0; i < hashes.length; i += MAX_READS_AT_ONCE) {
		const batch = hashes.slice(i, i + MAX_READS_AT_ONCE);
		files.push(...(await Promise.all(batch.map((hash) => readFile(storage, hash)))));
	}

	return files;
};

/** Saves a part of all files that a wiki has. */
export const listFiles = async (
	prisma: PrismaClient,
	storage: Storage,
	clientId: string,
	{ startedAt, files }: z.infer<typeof listSchema>
) => {
	const now = new Date();
	const hashes = files.map(({ hash }) => hash);
	const uploaderIds = files.flatMap(({ uploaderId }) => uploaderId ?? []);

	const [knownFiles, uploaders, blockedFiles] = await Promise.all([
		prisma.file.findMany({
			where: { hash: { in: hashes }, storedAt: { not: null }, refusal: null },
			select: { hash: true },
		}),
		prisma.user.findMany({ where: { id: { in: uploaderIds } }, select: { id: true } }),
		prisma.blockedFile.findMany({
			where: { hash: { in: hashes } },
			select: { hash: true, reason: true },
		}),
	]);

	const known = new Set(knownFiles.map(({ hash }) => hash));
	const blocked = new Set(blockedFiles.map(({ hash }) => hash));
	const userIds = new Set(uploaders.map(({ id }) => id));
	const newFiles = await readFiles(
		storage,
		// In the same order for every wiki, so that two lists never wait for each other.
		hashes.filter((hash) => !known.has(hash) && !blocked.has(hash)).sort()
	);
	const missing = new Set([
		...blocked,
		...newFiles.flatMap(({ hash, data }) => (data ? [] : hash)),
	]);

	const sent = files
		.filter(({ hash }) => !missing.has(hash))
		.map(({ uploaderId, createdAt, ...file }) => ({
			...file,
			uploaderId: uploaderId && userIds.has(uploaderId) ? uploaderId : null,
			createdAt: createdAt < now ? createdAt : now,
		}));
	const createdAt = new Map(sent.map((file) => [file.hash, file.createdAt]));

	await prisma.$transaction([
		...newFiles.flatMap(({ hash, data }) =>
			data
				? prisma.file.upsert({
						where: { hash },
						create: { hash, ...data, createdAt: createdAt.get(hash), storedAt: now },
						update: { ...data, storedAt: now },
					})
				: []
		),
		...sent.map(({ hash, ...use }) =>
			prisma.fileUse.upsert({
				where: { hash_clientId: { hash, clientId } },
				create: { hash, clientId, ...use, listedAt: now },
				update: { ...use, listedAt: now },
			})
		),
	]);

	return {
		startedAt: startedAt ?? now,
		missing: [...missing],
		blocked: blockedFiles,
		refused: newFiles.flatMap(({ hash, data }) =>
			data?.refusal ? { hash, message: data.refusal } : []
		),
	};
};

/** Removes the files that a wiki no longer has. */
export const finishList = async (
	prisma: PrismaClient,
	clientId: string,
	{ startedAt, total }: z.infer<typeof finishSchema>
) => {
	const received = await prisma.fileUse.count({
		where: { clientId, listedAt: { gte: startedAt } },
	});

	if (received < total) {
		return { error: `Only ${received} of ${total} files arrived.` };
	}

	// The wiki may not have known about files that were added shortly before.
	const isOld = { lt: new Date(startedAt.getTime() - HOUR_IN_MS) };
	const finishedAt = new Date();

	const [{ count }] = await prisma.$transaction([
		prisma.fileUse.deleteMany({
			where: { clientId, listedAt: isOld, file: { storedAt: isOld } },
		}),
		prisma.fileList.upsert({
			where: { clientId },
			create: { clientId, finishedAt },
			update: { finishedAt },
		}),
	]);

	return { removed: count };
};
