import { expect, test, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client.ts';
import { PAGE_SIZE, searchFiles, searchSchema } from './searchFiles.ts';

const HASH = 'a'.repeat(64);
const DATE = '2026-12-30T10:00:00.000Z';
const FORSEN = { name: 'forsen.wiki', uri: 'https://forsen.wiki' };
const NYMN = { name: 'nymn.kappa.wiki', uri: 'https://nymn.kappa.wiki' };
const FILE = {
	hash: HASH,
	contentType: 'image/png',
	size: 5000n,
	width: 1,
	height: 1,
	createdAt: new Date(DATE),
	uses: [
		{ name: 'forsenE', isNSFW: false, wiki: FORSEN },
		{ name: 'The Bald One', isNSFW: true, wiki: NYMN },
	],
};

const search = (body: object, files = [FILE]) => {
	const prisma = { file: { findMany: vi.fn().mockResolvedValue(files) } };

	return searchFiles(prisma as unknown as PrismaClient, 'wiki', searchSchema.parse(body));
};

test('a file has the name that was searched for, and says which wikis have it', async () => {
	const { files, next } = await search({ query: ' bald ' });

	expect(files).toEqual([
		{
			hash: HASH,
			contentType: 'image/png',
			size: 5000,
			width: 1,
			height: 1,
			createdAt: new Date(DATE),
			name: 'The Bald One',
			isNSFW: true,
			wikis: [
				{ name: 'forsen.wiki', url: 'https://forsen.wiki' },
				{ name: 'nymn.kappa.wiki', url: 'https://nymn.kappa.wiki' },
			],
		},
	]);
	expect(next).toBeNull();
	expect((await search({ query: HASH })).files[0].name).toBe('forsenE');
});

test('the next page starts after the last file', async () => {
	const { next } = await search({}, Array(PAGE_SIZE).fill(FILE) as (typeof FILE)[]);

	expect(next).toBe(`${DATE}_${HASH}`);
	expect(searchSchema.parse({ after: next }).after).toEqual({
		createdAt: new Date(DATE),
		hash: HASH,
	});
});

test.each([[`yesterday_${HASH}`], [DATE], [`${DATE}_nothash`]])(
	'%s is not a place to continue from',
	(after) => {
		expect(searchSchema.safeParse({ after }).success).toBe(false);
	}
);
