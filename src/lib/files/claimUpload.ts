import type { z } from 'zod';
import type { PrismaClient } from '../../generated/prisma/client.ts';
import { checkUpload, uploadSchema } from './checkUpload.ts';
import { newUseFields, prepareUse } from './fileUse.ts';
import type { Storage } from './storage.ts';

export const claimSchema = uploadSchema.safeExtend(newUseFields);

/** Adds a file to a wiki's files, with a link to upload it if it isn't here yet. */
export const claimUpload = async (
	prisma: PrismaClient,
	storage: Storage,
	clientId: string,
	{ contentId, name, isNSFW, uploaderId, authorId, ...upload }: z.infer<typeof claimSchema>
) => {
	const { hash, size } = upload;
	const result = await checkUpload(prisma, upload);

	if ('error' in result) {
		return result;
	}

	const { isNSFW: isAnyNSFW, save } = await prepareUse(prisma, {
		hash,
		clientId,
		contentId,
		name,
		isNSFW,
		uploaderId,
		authorId,
	});

	if (result.isStored) {
		await save;

		return { ...result, isNSFW: isAnyNSFW, upload: null };
	}

	const { contentType, width, height, detection } = result;

	await prisma.$transaction([
		prisma.file.upsert({
			where: { hash },
			create: { hash, size, contentType, width, height, detection },
			// The new link needs time too, before the upload counts as abandoned.
			update: { createdAt: new Date() },
		}),
		save,
	]);

	return {
		...result,
		isNSFW: isAnyNSFW,
		upload: await storage.getUpload({ hash, contentType, size }),
	};
};
