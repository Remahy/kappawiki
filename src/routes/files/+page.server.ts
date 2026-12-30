import { error } from '@sveltejs/kit';
import { STATIC_DOMAIN } from '$app/env/public';
import { getDateText } from '#lib/dateText.ts';
import { browseFiles, searchSchema } from '#lib/files/searchFiles.ts';
import prisma from '#lib/prisma.server.ts';
import type { PageServerLoad } from './$types';

const getWikis = async () => {
	const clients = await prisma.oauthClient.findMany({
		where: { fileUses: { some: {} } },
		orderBy: { name: 'asc' },
		select: { name: true },
	});

	return clients.map(({ name }) => name ?? '');
};

export const load: PageServerLoad = async ({ url: { searchParams } }) => {
	if (!STATIC_DOMAIN) {
		error(404, 'Not Found');
	}

	const search = searchSchema.safeParse({
		query: searchParams.get('search') ?? '',
		types: searchParams.getAll('type').filter(Boolean),
		order: searchParams.get('order') ?? 'newest',
		after: searchParams.get('after'),
	});

	if (!search.success) {
		error(400, 'Unknown search.');
	}

	const wiki = searchParams.get('wiki') ?? '';
	const [wikis, { files, next }] = await Promise.all([
		getWikis(),
		browseFiles(prisma, wiki, search.data),
	]);
	const { query, types, order } = search.data;

	return {
		search: { query, type: types[0] ?? '', order, wiki },
		wikis,
		files: files.map(({ hash, name, contentType, isNSFW, createdAt, wikis }) => ({
			hash,
			name,
			contentType,
			isNSFW,
			date: getDateText(createdAt),
			wikis: wikis.map(({ name }) => name).join(', '),
		})),
		next,
	};
};
