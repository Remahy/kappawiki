import { error } from '@sveltejs/kit';
import { STATIC_DOMAIN } from '$app/env/public';
import { getAdminId } from '#lib/auth/admin.server.ts';
import { getDateText } from '#lib/dateText.ts';
import { getWikiFileURL } from '#lib/files/wikiFileURL.ts';
import prisma from '#lib/prisma.server.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ request, params: { hash } }) => {
	const file =
		STATIC_DOMAIN &&
		(await prisma.file.findFirst({
			where: { hash, storedAt: { not: null }, refusal: null, uses: { some: {} } },
			select: {
				contentType: true,
				size: true,
				width: true,
				height: true,
				createdAt: true,
				uses: {
					orderBy: { createdAt: 'asc' },
					select: {
						name: true,
						contentId: true,
						isNSFW: true,
						wiki: { select: { name: true, uri: true } },
					},
				},
			},
		}));

	if (!file) {
		error(404, 'Not Found');
	}

	const { uses, size, createdAt, ...info } = file;

	return {
		hash,
		isAdmin: (await getAdminId(request)) !== null,
		...info,
		size: Number(size),
		date: getDateText(createdAt),
		name: uses[0].name,
		isNSFW: uses.some(({ isNSFW }) => isNSFW),
		uses: uses.map(({ name, contentId, wiki }) => ({
			name,
			wiki: wiki.name ?? '',
			url: getWikiFileURL(wiki.uri, contentId),
		})),
	};
};
