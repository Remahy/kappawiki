import { error, fail } from '@sveltejs/kit';
import { requireAdminId } from '#lib/auth/admin.server.ts';
import { getDateText } from '#lib/dateText.ts';
import { blockFile } from '#lib/files/blockedFiles.ts';
import { storage } from '#lib/files/storage.server.ts';
import { getText } from '#lib/formText.ts';
import prisma from '#lib/prisma.server.ts';
import type { Actions, PageServerLoad } from './$types';

const MAX_UPLOADS = 50;

const getHash = (value: FormDataEntryValue) =>
	typeof value === 'string' ? /[0-9a-f]{64}/i.exec(value)?.[0].toLowerCase() : undefined;

const getUploaders = async (hash: string) => {
	const uses = await prisma.fileUse.findMany({
		where: { hash, authorId: { not: null } },
		select: { authorId: true, wiki: { select: { name: true } } },
	});

	return uses.map(({ authorId, wiki }) => ({ author: authorId ?? '', wiki: wiki.name ?? '' }));
};

const getUploads = async (wiki: string, authorId: string) => {
	const uses = await prisma.fileUse.findMany({
		where: { authorId, wiki: { name: wiki }, file: { storedAt: { not: null } } },
		orderBy: [{ createdAt: 'desc' }, { hash: 'asc' }],
		take: MAX_UPLOADS,
		select: {
			hash: true,
			name: true,
			isNSFW: true,
			createdAt: true,
			file: { select: { contentType: true, refusal: true } },
		},
	});

	return uses.map(({ createdAt, file, ...use }) => ({
		...use,
		date: getDateText(createdAt),
		contentType: file.contentType,
		isPublic: file.refusal === null,
	}));
};

export const load: PageServerLoad = async ({ request, url: { searchParams } }) => {
	await requireAdminId(request);

	const file = searchParams.get('file') ?? '';
	const wiki = searchParams.get('wiki') ?? '';
	const author = searchParams.get('author') ?? '';

	const [uploaders, uploads, blocked] = await Promise.all([
		getUploaders(getHash(file) ?? ''),
		author ? getUploads(wiki, author) : null,
		prisma.blockedFile.findMany({
			orderBy: { createdAt: 'desc' },
			include: { blockedBy: { select: { name: true } } },
		}),
	]);

	return {
		file,
		wiki,
		author,
		uploaders,
		uploads,
		blocked: blocked.map(({ hash, reason, createdAt, blockedBy }) => ({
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
		const files = formData.getAll('file').map(getHash);
		const hashes = files.filter((hash) => hash !== undefined);

		if (!hashes.length || hashes.length < files.length) {
			return fail(400, { message: "This is not a file's address." });
		}

		// Blocking a file also deletes who uploaded it.
		const uploaders = hashes.length === 1 ? await getUploaders(hashes[0]) : [];
		let failed = 0;

		for (const hash of hashes) {
			try {
				await blockFile(prisma, storage, { hash, reason, blockedById });
			} catch (err) {
				console.error(`Could not delete the file ${hash}.`, err);
				failed++;
			}
		}

		return failed
			? fail(500, { message: `Files that could not be deleted yet: ${failed}. Try again.` })
			: { message: `Deleted files: ${hashes.length}.`, uploaders };
	},
	unblock: async ({ request }) => {
		await requireAdminId(request);
		await prisma.blockedFile.deleteMany({
			where: { hash: getText(await request.formData(), 'hash') },
		});
	},
};
