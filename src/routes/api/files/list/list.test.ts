import type { RequestHandler } from '@sveltejs/kit';
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { auth } from '#lib/auth.server.ts';
import { registerWikis } from '#lib/auth/registerWikis.ts';
import { HASH, send, START, testFiles } from '#lib/files/files.fixtures.ts';
import { POST as listHandler } from './+server.ts';
import { POST as finishHandler } from './finish/+server.ts';

vi.mock('#lib/auth.server.ts', async () => {
	const { createTestAuth } = await import('#lib/auth/auth.fixtures.ts');
	return { auth: createTestAuth().auth };
});
vi.mock('#lib/prisma.server.ts', async () => {
	const { testFiles } = await import('#lib/files/files.fixtures.ts');
	return { default: testFiles.prisma };
});
vi.mock('#lib/files/storage.server.ts', async () => {
	const { testFiles } = await import('#lib/files/files.fixtures.ts');
	return { storage: testFiles.storage };
});

const { blocked, files, uses, lists, storage } = testFiles;
const MINUTE_IN_MS = 60 * 1000;
const OTHER_HASH = 'b'.repeat(64);
const CREATED_AT = '2026-03-24T10:00:00.000Z';
const FILE = {
	hash: HASH,
	contentId: 'content-1',
	name: 'forsenE',
	uploaderId: 'viewer',
	authorId: 'author-1',
	createdAt: CREATED_AT,
};
const STORED = { contentType: 'image/png', size: 5000, start: START };

let forsen: string;
let nymn: string;

const list = (sent: object[], startedAt: unknown = null, wiki = forsen) =>
	send(listHandler as RequestHandler, { startedAt, files: sent }, wiki);
const finish = (startedAt: unknown, total: number, wiki = forsen) =>
	send(finishHandler as RequestHandler, { startedAt, total }, wiki);

const getId = (wiki: string) => wiki.split(':')[0];
const getHashes = (wiki: string) =>
	uses.filter(({ clientId }) => clientId === getId(wiki)).map(({ hash }) => hash);

const addUse = (hash: string, wiki: string, minutes: number, isStored = true) => {
	const date = new Date(Date.now() - minutes * MINUTE_IN_MS);
	files.push({ hash, createdAt: date, storedAt: isStored ? date : null });
	uses.push({ hash, clientId: getId(wiki), isNSFW: false, listedAt: date });
};

beforeAll(async () => {
	const wikis = await registerWikis(auth, [
		{ name: 'forsen.wiki', url: 'https://forsen.wiki' },
		{ name: 'nymn.kappa.wiki', url: 'https://nymn.kappa.wiki' },
	]);
	[forsen, nymn] = wikis.map(({ clientId, clientSecret }) => `${clientId}:${clientSecret}`);
});

beforeEach(() => {
	blocked.length = 0;
	files.length = 0;
	uses.length = 0;
	lists.length = 0;
	storage.read.mockReset().mockResolvedValue(STORED);
});

test('an unknown file is read from storage, a known one is not', async () => {
	expect(await list([FILE])).toEqual({
		status: 200,
		startedAt: expect.any(String) as string,
		missing: [],
		blocked: [],
		refused: [],
	});
	expect(files).toEqual([
		expect.objectContaining({
			hash: HASH,
			contentType: 'image/png',
			size: 5000,
			width: 1,
			height: 1,
			createdAt: new Date(CREATED_AT),
			storedAt: expect.any(Date) as Date,
		}),
	]);

	await list([{ ...FILE, name: 'new name', isNSFW: true, uploaderId: 'deleted' }]);
	expect(storage.read).toHaveBeenCalledOnce();
	expect(uses).toEqual([
		{
			hash: HASH,
			clientId: getId(forsen),
			contentId: 'content-1',
			name: 'new name',
			isNSFW: true,
			uploaderId: null,
			authorId: 'author-1',
			createdAt: new Date(CREATED_AT),
			listedAt: expect.any(Date) as Date,
		},
	]);
});

test('a blocked file is reported as missing, and does not come back', async () => {
	blocked.push({ hash: HASH, reason: 'Spam', createdAt: new Date(), deletedAt: null });
	const { startedAt, ...answer } = (await list([
		FILE,
		{ ...FILE, hash: OTHER_HASH },
	])) as unknown as {
		startedAt: string;
	};

	expect(answer).toMatchObject({ missing: [HASH], blocked: [{ hash: HASH, reason: 'Spam' }] });
	expect(getHashes(forsen)).toEqual([OTHER_HASH]);
	expect(await finish(startedAt, 1)).toEqual({ status: 200, removed: 0 });
});

test('files that are missing or refused are reported, refused ones are kept', async () => {
	storage.read.mockImplementation((hash) =>
		Promise.resolve(hash === HASH ? { size: 0, start: new Uint8Array() } : null)
	);

	expect(await list([FILE, { ...FILE, hash: OTHER_HASH }])).toMatchObject({
		missing: [OTHER_HASH],
		refused: [{ hash: HASH, message: 'Unsupported file type.' }],
	});
	expect(files).toEqual([
		expect.objectContaining({ hash: HASH, refusal: 'Unsupported file type.' }),
	]);
	expect(getHashes(forsen)).toEqual([HASH]);

	storage.read.mockResolvedValue(STORED);
	expect(await list([FILE])).toMatchObject({ refused: [] });
	expect(files[0]).toMatchObject({ contentType: 'image/png', refusal: null });
});

test('finishing removes what the wiki no longer has', async () => {
	addUse('gone', forsen, 24 * 60);
	addUse('other wiki', nymn, 24 * 60);
	addUse('claimed shortly before', forsen, 59);
	addUse('still uploading', forsen, 90, false);
	const { startedAt } = (await list([FILE])) as unknown as { startedAt: string };

	expect(await finish(startedAt, 1)).toEqual({ status: 200, removed: 1 });
	expect(getHashes(forsen)).toEqual(['claimed shortly before', 'still uploading', HASH]);
	expect(getHashes(nymn)).toEqual(['other wiki']);
	expect(lists).toEqual([{ clientId: getId(forsen), finishedAt: expect.any(Date) as Date }]);
});

test('an incomplete list changes nothing', async () => {
	addUse('gone', forsen, 24 * 60);
	const { startedAt } = (await list([FILE])) as unknown as { startedAt: string };

	expect(await finish(startedAt, 2)).toEqual({
		status: 409,
		message: 'Only 1 of 2 files arrived.',
	});
	expect(getHashes(forsen)).toEqual(['gone', HASH]);
	expect(lists).toEqual([]);
});

test('all parts of a list have the time of the first one', async () => {
	const { startedAt } = (await list([FILE])) as unknown as { startedAt: string };

	expect(await list([{ ...FILE, hash: OTHER_HASH }], startedAt)).toMatchObject({ startedAt });
	expect(await finish(startedAt, 2)).toMatchObject({ removed: 0 });
});

test('a wiki without files can send its list', async () => {
	const { startedAt } = (await list([])) as unknown as { startedAt: string };

	expect(await finish(startedAt, 0)).toEqual({ status: 200, removed: 0 });
	expect(lists).toHaveLength(1);
});

test('a long name is cut off, and a file from the future is from now', async () => {
	await list([{ ...FILE, name: 'a'.repeat(300), createdAt: '2999-01-01T00:00:00.000Z' }]);

	expect(uses[0].name).toBe('a'.repeat(255));
	expect((uses[0].createdAt as Date).getTime()).toBeLessThanOrEqual(Date.now());
});

test('wrong lists are refused', async () => {
	const future = new Date(Date.now() + MINUTE_IN_MS).toISOString();

	expect(await list([FILE, FILE])).toMatchObject({ status: 400 });
	expect(await list([FILE], future)).toMatchObject({ status: 400 });
	expect(await finish(future, 0)).toMatchObject({ status: 400 });
	expect([...files, ...uses, ...lists]).toEqual([]);
});
