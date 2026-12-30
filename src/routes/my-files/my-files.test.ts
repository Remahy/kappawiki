import { beforeEach, expect, test, vi } from 'vitest';
import { load } from './+page.server.ts';

const { prisma, getSession } = vi.hoisted(() => ({
	prisma: { fileUse: { findMany: vi.fn() } },
	getSession: vi.fn(),
}));

vi.mock('$app/env/public', () => ({ STATIC_DOMAIN: 'https://cdn.kappa.wiki' }));
vi.mock('#lib/prisma.server.ts', () => ({ default: prisma }));
vi.mock('#lib/auth.server.ts', () => ({ auth: { api: { getSession } } }));

const FORSEN = { name: 'forsen.wiki', uri: 'https://forsen.wiki' };
const NYMN = { name: 'nymn.kappa.wiki', uri: 'https://nymn.kappa.wiki' };

const openMyFiles = (page: string) =>
	load({
		request: new Request('https://kappa.wiki/my-files'),
		url: new URL(`https://kappa.wiki/my-files?page=${page}`),
	} as unknown as Parameters<typeof load>[0]);

beforeEach(() => {
	vi.resetAllMocks();
});

test('my files need a login', async () => {
	getSession.mockResolvedValue(null);

	await expect(openMyFiles('1')).rejects.toMatchObject({ status: 401 });
	expect(prisma.fileUse.findMany).not.toHaveBeenCalled();
});

test('my files are only my own, and say which other wikis have them', async () => {
	getSession.mockResolvedValue({ user: { id: 'viewer' } });
	const use = {
		hash: 'a'.repeat(64),
		clientId: 'forsen',
		contentId: '1',
		name: 'forsenE',
		isNSFW: false,
		createdAt: new Date(),
		wiki: FORSEN,
		file: {
			contentType: 'image/png',
			refusal: null,
			uses: [
				{ clientId: 'forsen', wiki: FORSEN },
				{ clientId: 'nymn', wiki: NYMN },
			],
		},
	};
	prisma.fileUse.findMany.mockResolvedValue(Array(51).fill(use));

	const result = await openMyFiles('2');

	expect(prisma.fileUse.findMany).toHaveBeenCalledWith(
		expect.objectContaining({
			where: { uploaderId: 'viewer', file: { storedAt: { not: null } } },
			skip: 50,
		})
	);
	expect(result).toMatchObject({ nextPage: 3 });
	const { files } = result as { files: unknown[] };
	expect(files).toHaveLength(50);
	expect(files[0]).toMatchObject({
		url: 'https://forsen.wiki/content/1',
		otherWikis: 'nymn.kappa.wiki',
	});
	await expect(openMyFiles('-1')).rejects.toMatchObject({ status: 404 });
});
