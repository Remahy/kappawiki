import { z } from 'zod';
import type { PrismaClient } from '../../generated/prisma/client.ts';
import { checkUpload, uploadSchema } from './checkUpload.ts';
import type { Storage } from './storage.ts';

export const claimSchema = uploadSchema.safeExtend({
	contentId: z.string().min(1).max(255),
	name: z.string().min(1).max(255),
	isNSFW: z.boolean().default(false),
	uploaderId: z.string().nullable().default(null),
});

/** Adds a file to a wiki's files, with a link to upload it if it isn't here yet. */
export const claimUpload = async (
	prisma: PrismaClient,
	storage: Storage,
	clientId: string,
	{ contentId, name, isNSFW, uploaderId, ...upload }: z.infer<typeof claimSchema>
) => {
	const { hash, size } = upload;
	const result = await checkUpload(prisma, upload);

	if ('error' in result) {
		return result;
	}

	const [uploader, nsfwUse] = await Promise.all([
		uploaderId === null
			? null
			: prisma.user.findUnique({ where: { id: uploaderId }, select: { id: true } }),
		prisma.fileUse.findFirst({ where: { hash, isNSFW: true }, select: { hash: true } }),
	]);
	const use = {
		contentId,
		name,
		isNSFW: isNSFW || nsfwUse !== null,
		uploaderId: uploader?.id ?? null,
	};
	const saveUse = prisma.fileUse.upsert({
		where: { hash_clientId: { hash, clientId } },
		create: { hash, clientId, ...use },
		update: use,
	});

	if (result.isStored) {
		await saveUse;

		return { ...result, isNSFW: use.isNSFW, upload: null };
	}

	const { contentType, width, height, detection } = result;

	await prisma.$transaction([
		prisma.file.upsert({
			where: { hash },
			create: { hash, size, contentType, width, height, detection },
			// The new link needs time too, before the upload counts as abandoned.
			update: { createdAt: new Date() },
		}),
		saveUse,
	]);

	return {
		...result,
		isNSFW: use.isNSFW,
		upload: await storage.getUpload({ hash, contentType, size }),
	};
};
