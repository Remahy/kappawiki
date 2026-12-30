import { z } from 'zod';
import type { PrismaClient } from '../../generated/prisma/client.ts';
import { getFileInfo } from './checkFile.ts';
import { getMaxBytes } from './limits.ts';
import { CHECKED_BYTES } from './storage.ts';

export const hashSchema = z
	.string()
	.regex(/^[0-9a-f]{64}$/, "Must be the file's SHA-256 in lowercase hex.");

export const uploadSchema = z
	.object({
		hash: hashSchema,
		size: z.int().positive(),
		start: z.base64().transform((value) => new Uint8Array(Buffer.from(value, 'base64'))),
		isModerator: z.boolean().default(false),
	})
	.refine(({ size, start }) => start.length === Math.min(size, CHECKED_BYTES), {
		path: ['start'],
		message: `Must be the first ${CHECKED_BYTES} bytes, or the whole file if it is smaller.`,
	});

/** What a file is, and whether it can be uploaded or is here already. */
export const checkUpload = async (
	prisma: PrismaClient,
	{ hash, size, start, isModerator }: z.infer<typeof uploadSchema>
) => {
	const [blocked, stored] = await Promise.all([
		prisma.blockedFile.findUnique({ where: { hash }, select: { reason: true } }),
		prisma.file.findFirst({
			where: { hash, storedAt: { not: null }, refusal: null },
			select: { contentType: true, width: true, height: true, detection: true },
		}),
	]);

	if (blocked) {
		return { error: `This file was taken down. Reason: ${blocked.reason}` };
	}

	if (stored) {
		return { isStored: true as const, ...stored };
	}

	const info = await getFileInfo(start);

	if ('error' in info) {
		return info;
	}

	const maxBytes = getMaxBytes(info.contentType, isModerator);

	if (size > maxBytes) {
		return { error: `The file is too large. Max is ${maxBytes / 1024 ** 2} MiB.` };
	}

	return { isStored: false as const, width: null, height: null, ...info };
};
