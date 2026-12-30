import { z } from 'zod';
import type { Prisma, PrismaClient } from '../../generated/prisma/client.ts';

export const PAGE_SIZE = 50;

const MEDIA = ['image', 'video', 'audio'] as const;

export const searchSchema = z.object({
	query: z.string().trim().max(255).default(''),
	types: z.array(z.enum([...MEDIA, 'document'])).default([]),
	order: z.enum(['newest', 'oldest']).default('newest'),
	after: z
		.string()
		.regex(/^[^_]+_[0-9a-f]{64}$/, 'Must be the `next` of an earlier search.')
		.transform((value, ctx) => {
			const [date, hash] = value.split('_');
			const createdAt = new Date(date);

			if (Number.isNaN(createdAt.getTime())) {
				ctx.addIssue('Must be the `next` of an earlier search.');
				return z.NEVER;
			}

			return { createdAt, hash };
		})
		.nullable()
		.default(null),
});

type Search = z.infer<typeof searchSchema>;

const isType = (type: Search['types'][number]): Prisma.FileWhereInput =>
	type === 'document'
		? { NOT: { OR: MEDIA.map(isType) } }
		: { contentType: { startsWith: `${type}/` } };

const isAfter = ({ after, order }: Search): Prisma.FileWhereInput => {
	if (!after) {
		return {};
	}

	const { createdAt, hash } = after;

	return order === 'newest'
		? { OR: [{ createdAt: { lt: createdAt } }, { createdAt, hash: { lt: hash } }] }
		: { OR: [{ createdAt: { gt: createdAt } }, { createdAt, hash: { gt: hash } }] };
};

const findFiles = async (
	prisma: PrismaClient,
	uses: Prisma.FileUseListRelationFilter,
	search: Search
) => {
	const { query, types } = search;
	const order = search.order === 'newest' ? 'desc' : 'asc';

	const files = await prisma.file.findMany({
		where: {
			storedAt: { not: null },
			refusal: null,
			uses,
			AND: [
				types.length ? { OR: types.map(isType) } : {},
				query
					? {
							OR: [
								{ hash: query.toLowerCase() },
								{ uses: { some: { name: { contains: query, mode: 'insensitive' } } } },
							],
						}
					: {},
				isAfter(search),
			],
		},
		orderBy: [{ createdAt: order }, { hash: order }],
		take: PAGE_SIZE,
		select: {
			hash: true,
			contentType: true,
			size: true,
			width: true,
			height: true,
			createdAt: true,
			uses: {
				orderBy: { createdAt: 'asc' },
				select: { name: true, isNSFW: true, wiki: { select: { name: true, uri: true } } },
			},
		},
	});

	const last = files.length === PAGE_SIZE ? files[PAGE_SIZE - 1] : null;

	return {
		files: files.map(({ uses, size, ...file }) => {
			const found = uses.find(({ name }) => name.toLowerCase().includes(query.toLowerCase()));

			return {
				...file,
				size: Number(size),
				name: (found ?? uses[0]).name,
				isNSFW: uses.some(({ isNSFW }) => isNSFW),
				wikis: uses.map(({ wiki }) => ({ name: wiki.name, url: wiki.uri })),
			};
		}),
		next: last && `${last.createdAt.toISOString()}_${last.hash}`,
	};
};

/** Files of the other wikis that this wiki doesn't have. */
export const searchFiles = (prisma: PrismaClient, clientId: string, search: Search) =>
	findFiles(prisma, { some: {}, none: { clientId } }, search);

export const browseFiles = (prisma: PrismaClient, wiki: string, search: Search) =>
	findFiles(prisma, { some: wiki ? { wiki: { name: wiki } } : {} }, search);
