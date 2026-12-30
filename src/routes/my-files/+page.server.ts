import { error } from '@sveltejs/kit';
import { STATIC_DOMAIN } from '$app/env/public';
import { auth } from '#lib/auth.server.ts';
import { getDateText } from '#lib/dateText.ts';
import { getWikiFileURL } from '#lib/files/wikiFileURL.ts';
import prisma from '#lib/prisma.server.ts';
import type { PageServerLoad } from './$types';

const PAGE_SIZE = 50;

export const load: PageServerLoad = async ({ request, url }) => {
	if (!STATIC_DOMAIN) {
		error(404, 'Not Found');
	}

	const session = await auth.api.getSession({
		headers: request.headers,
		query: { disableRefresh: true },
	});

	if (!session) {
		error(401, 'Log in to see your files.');
	}

	const page = Number(url.searchParams.get('page') ?? 1);

	if (!Number.isInteger(page) || page < 1 || page > 10_000) {
		error(404, 'Not Found');
	}

	const uses = await prisma.fileUse.findMany({
		where: { uploaderId: session.user.id, file: { storedAt: { not: null } } },
		orderBy: [{ createdAt: 'desc' }, { hash: 'asc' }, { clientId: 'asc' }],
		skip: (page - 1) * PAGE_SIZE,
		take: PAGE_SIZE + 1,
		select: {
			hash: true,
			clientId: true,
			contentId: true,
			name: true,
			isNSFW: true,
			createdAt: true,
			wiki: { select: { name: true, uri: true } },
			file: {
				select: {
					contentType: true,
					refusal: true,
					uses: {
						orderBy: { createdAt: 'asc' },
						select: { clientId: true, wiki: { select: { name: true } } },
					},
				},
			},
		},
	});

	return {
		files: uses
			.slice(0, PAGE_SIZE)
			.map(({ hash, clientId, contentId, name, isNSFW, createdAt, wiki, file }) => ({
				hash,
				clientId,
				name,
				isNSFW,
				date: getDateText(createdAt),
				contentType: file.contentType,
				isPublic: file.refusal === null,
				wiki: wiki.name ?? '',
				url: getWikiFileURL(wiki.uri, contentId),
				otherWikis: file.uses
					.filter((use) => use.clientId !== clientId)
					.map(({ wiki }) => wiki.name)
					.join(', '),
			})),
		nextPage: uses.length > PAGE_SIZE ? page + 1 : null,
	};
};
