import { z } from 'zod';
import type { PrismaClient } from '../../generated/prisma/client.ts';
import { hashSchema } from './checkUpload.ts';

const nameSchema = z.string().min(1).max(255);

export const newUseFields = {
	contentId: z.string().min(1).max(255),
	name: nameSchema,
	isNSFW: z.boolean().default(false),
	uploaderId: z.string().nullable().default(null),
	authorId: z.string().min(1).max(255).nullable().default(null),
};

export const addSchema = z.object({
	hash: hashSchema,
	...newUseFields,
	name: nameSchema.optional(),
});

export const updateSchema = z.object({
	hash: hashSchema,
	name: nameSchema.optional(),
	isNSFW: z.boolean().optional(),
});

type NewUse = {
	hash: string;
	clientId: string;
	contentId: string;
	name: string;
	isNSFW: boolean;
	uploaderId: string | null;
	authorId: string | null;
};

export const prepareUse = async (
	prisma: PrismaClient,
	{ hash, clientId, uploaderId, ...use }: NewUse
) => {
	const [uploader, nsfwUse] = await Promise.all([
		uploaderId === null
			? null
			: prisma.user.findUnique({ where: { id: uploaderId }, select: { id: true } }),
		prisma.fileUse.findFirst({ where: { hash, isNSFW: true }, select: { hash: true } }),
	]);
	const data = {
		...use,
		isNSFW: use.isNSFW || nsfwUse !== null,
		uploaderId: uploader?.id ?? null,
		listedAt: new Date(),
	};

	return {
		isNSFW: data.isNSFW,
		// Prisma only runs this once it is awaited or in a transaction.
		save: prisma.fileUse.upsert({
			where: { hash_clientId: { hash, clientId } },
			create: { hash, clientId, ...data },
			update: data,
		}),
	};
};

export const addFile = async (
	prisma: PrismaClient,
	clientId: string,
	{ name, ...use }: z.infer<typeof addSchema>
) => {
	const file = await prisma.file.findFirst({
		where: { hash: use.hash, storedAt: { not: null }, refusal: null },
		select: {
			contentType: true,
			size: true,
			width: true,
			height: true,
			detection: true,
			uses: { orderBy: { createdAt: 'asc' }, take: 1, select: { name: true } },
		},
	});

	if (!file) {
		return null;
	}

	const { uses, size, ...info } = file;
	const newName = name ?? uses.at(0)?.name ?? 'Uploaded file';
	const { isNSFW, save } = await prepareUse(prisma, { ...use, clientId, name: newName });
	await save;

	return { ...info, size: Number(size), name: newName, isNSFW };
};

export const updateUse = async (
	prisma: PrismaClient,
	clientId: string,
	{ hash, ...data }: z.infer<typeof updateSchema>
) => {
	const [use] = await prisma.fileUse.updateManyAndReturn({
		where: { hash, clientId },
		data,
		select: { name: true, isNSFW: true },
	});

	return use ?? null;
};
