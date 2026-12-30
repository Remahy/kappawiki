import { error, fail } from '@sveltejs/kit';
import { requireAdminId } from '#lib/auth/admin.server.ts';
import { getDateText } from '#lib/dateText.ts';
import { blockFile } from '#lib/files/blockedFiles.ts';
import { storage } from '#lib/files/storage.server.ts';
import { getText } from '#lib/formText.ts';
import prisma from '#lib/prisma.server.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ request, url }) => {
	await requireAdminId(request);

	const files = await prisma.blockedFile.findMany({
		orderBy: { createdAt: 'desc' },
		include: { blockedBy: { select: { name: true } } },
	});

	return {
		file: url.searchParams.get('file') ?? '',
		files: files.map(({ hash, reason, createdAt, blockedBy }) => ({
			hash,
			reason,
			date: getDateText(createdAt),
			by: blockedBy?.name,
		})),
	};
};

export const actions: Actions = {
	block: async ({ request }) => {
		const blockedById = await requireAdminId(request);

		if (!storage) {
			error(503, 'File storage is not set up.');
		}

		const formData = await request.formData();
		const reason = getText(formData, 'reason');
		const hash = /[0-9a-f]{64}/i.exec(getText(formData, 'file'))?.[0].toLowerCase();

		if (!hash) {
			return fail(400, { message: "This is not a file's address." });
		}

		try {
			await blockFile(prisma, storage, { hash, reason, blockedById });
		} catch (err) {
			console.error(`Could not delete the file ${hash}.`, err);
			return fail(500, { message: 'The file could not be deleted yet. Try again.' });
		}

		return { message: 'The file is deleted.' };
	},
	unblock: async ({ request }) => {
		await requireAdminId(request);
		await prisma.blockedFile.deleteMany({
			where: { hash: getText(await request.formData(), 'hash') },
		});
	},
};
