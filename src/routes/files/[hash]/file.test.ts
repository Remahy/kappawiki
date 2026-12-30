import { expect, test, vi } from 'vitest';
import { load } from './+page.server.ts';

const { prisma } = vi.hoisted(() => ({ prisma: { file: { findFirst: vi.fn() } } }));

vi.mock('$app/env/public', () => ({ STATIC_DOMAIN: 'https://cdn.kappa.wiki' }));
vi.mock('#lib/auth/admin.server.ts', () => ({ getAdminId: () => null }));
vi.mock('#lib/prisma.server.ts', () => ({ default: prisma }));

const HASH = 'a'.repeat(64);
const DATE = new Date('2026-12-30T10:00:00Z');
const FORSEN = { name: 'forsen.wiki', uri: 'https://forsen.wiki' };
const NYMN = { name: 'nymn.kappa.wiki', uri: 'https://nymn.kappa.wiki' };

const openFile = () => load({ params: { hash: HASH } } as unknown as Parameters<typeof load>[0]);

test("a file's page links to the wikis, and is NSFW if one of them says so", async () => {
	prisma.file.findFirst.mockResolvedValue({
		contentType: 'image/png',
		size: 5000n,
		width: 1,
		height: 1,
		createdAt: DATE,
		uses: [
			{ name: 'forsenE', contentId: 'a/b', isNSFW: false, wiki: FORSEN },
			{ name: 'The Bald One', contentId: '2', isNSFW: true, wiki: NYMN },
		],
	});

	expect(await openFile()).toMatchObject({
		name: 'forsenE',
		size: 5000,
		isNSFW: true,
		date: '30 December 2026',
		uses: [
			{ wiki: 'forsen.wiki', url: 'https://forsen.wiki/content/a%2Fb' },
			{ wiki: 'nymn.kappa.wiki', url: 'https://nymn.kappa.wiki/content/2' },
		],
	});
});

test('an unknown file has no page', async () => {
	prisma.file.findFirst.mockResolvedValue(null);

	await expect(openFile()).rejects.toMatchObject({ status: 404 });
});
