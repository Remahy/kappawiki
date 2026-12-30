import type { RequestHandler } from '@sveltejs/kit';
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { auth } from '#lib/auth.server.ts';
import { registerWikis } from '#lib/auth/registerWikis.ts';
import { HASH, MIB, PNG, send, START, testFiles } from '#lib/files/files.fixtures.ts';
import { POST as confirmHandler } from '../confirm/+server.ts';
import { POST as claimHandler } from './+server.ts';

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

const { blocked, files, uses, storage } = testFiles;
const FILE = {
	hash: HASH,
	size: 5 * MIB,
	start: START.toString('base64'),
	contentId: 'content-1',
	name: 'forsenE',
	uploaderId: 'viewer',
	authorId: 'author-1',
};
const PNG_INFO = {
	contentType: 'image/png',
	width: 1,
	height: 1,
	detection: { source: 'file-type', label: 'png' },
};
const NOT_CLAIMED = { status: 404, message: 'This wiki has not claimed the file.' };

let forsen: string;
let nymn: string;

const claim = (file: object, wiki = forsen) => send(claimHandler as RequestHandler, file, wiki);
const confirm = (wiki = forsen) => send(confirmHandler as RequestHandler, { hash: HASH }, wiki);

const upload = (contentType = 'image/png', start: Uint8Array = START) =>
	storage.read.mockResolvedValue({ contentType, size: 5 * MIB, start });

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
	storage.read.mockReset().mockResolvedValue(null);
	storage.delete.mockReset().mockResolvedValue();
});

test('a new file is claimed, uploaded and confirmed', async () => {
	expect(await claim(FILE)).toEqual({
		status: 200,
		isStored: false,
		...PNG_INFO,
		isNSFW: false,
		upload: { url: `https://storage.example/${HASH}`, headers: {} },
	});
	expect(uses).toEqual([
		{
			hash: HASH,
			clientId: forsen.split(':')[0],
			contentId: 'content-1',
			name: 'forsenE',
			isNSFW: false,
			uploaderId: 'viewer',
			authorId: 'author-1',
			listedAt: expect.any(Date) as Date,
		},
	]);
	expect(await confirm()).toEqual({ status: 409, message: 'The file has not been uploaded yet.' });

	upload();
	expect(await confirm()).toEqual({ status: 200, ...PNG_INFO });
	expect(files).toHaveLength(1);
	expect(files[0].storedAt).toBeInstanceOf(Date);

	storage.read.mockClear();
	expect(await confirm()).toEqual({ status: 200, ...PNG_INFO });
	expect(storage.read).not.toHaveBeenCalled();
});

test('a file that another wiki has is only added, with its NSFW mark', async () => {
	await claim({ ...FILE, isNSFW: true });
	upload();
	await confirm();

	expect(await claim({ ...FILE, contentId: 'other', name: 'monkaS' }, nymn)).toEqual({
		status: 200,
		isStored: true,
		...PNG_INFO,
		isNSFW: true,
		upload: null,
	});
	expect(files).toHaveLength(1);
	expect(uses.map(({ name, isNSFW }) => ({ name, isNSFW }))).toEqual([
		{ name: 'forsenE', isNSFW: true },
		{ name: 'monkaS', isNSFW: true },
	]);
});

test('a blocked file cannot be uploaded again', async () => {
	blocked.push({ hash: HASH, reason: 'Spam', createdAt: new Date(), deletedAt: null });

	expect(await claim(FILE)).toEqual({
		status: 422,
		message: 'This file was taken down. Reason: Spam',
	});
	expect(uses).toEqual([]);
});

test('claiming again replaces the earlier claim', async () => {
	await claim(FILE);
	await claim({ ...FILE, contentId: 'content-2', name: 'new name' });

	expect(uses).toEqual([expect.objectContaining({ contentId: 'content-2', name: 'new name' })]);
});

test('an uploader that no longer exists is left out, except for their ID on the wiki', async () => {
	await claim({ ...FILE, uploaderId: 'deleted' });

	expect(uses).toEqual([expect.objectContaining({ uploaderId: null, authorId: 'author-1' })]);
});

test('a file that is too large is not claimed', async () => {
	expect(await claim({ ...FILE, size: 26 * MIB })).toEqual({
		status: 422,
		message: 'The file is too large. Max is 25 MiB.',
	});
	expect([...files, ...uses]).toEqual([]);
});

test.each([
	['text/html', START, 'The file is image/png, but was stored as text/html.'],
	['image/png', Uint8Array.from([0x4d, 0x5a, 0, 0]), 'Unsupported file type.'],
])('an upload that is not what was claimed is deleted', async (contentType, start, message) => {
	await claim(FILE);
	await claim(FILE, nymn);
	upload(contentType, start);

	expect(await confirm()).toEqual({ status: 422, message });
	expect(storage.delete).toHaveBeenCalledExactlyOnceWith(HASH);
	expect([...files, ...uses]).toEqual([]);
	expect(await confirm(nymn)).toEqual(NOT_CLAIMED);
});

test("a wiki can't confirm a file that it hasn't claimed", async () => {
	await claim(FILE);
	upload();

	expect(await confirm(nymn)).toEqual(NOT_CLAIMED);
	expect(storage.read).not.toHaveBeenCalled();
});

test('uploading a refused old file again repairs it, and never deletes it', async () => {
	const long = new Date(0);
	files.push({ hash: HASH, createdAt: long, storedAt: long, refusal: 'Stored as text/html.' });
	expect(await claim(FILE)).toMatchObject({ isStored: false });

	upload('text/html');
	expect(await confirm()).toMatchObject({ status: 422 });
	expect(storage.delete).not.toHaveBeenCalled();
	expect(files).toHaveLength(1);

	upload();
	expect(await confirm()).toEqual({ status: 200, ...PNG_INFO });
	expect(files[0].refusal).toBeNull();
});

test('a claim needs a name and an ID', async () => {
	const result = await claim({ hash: HASH, size: PNG.length, start: PNG.toString('base64') });

	expect(result).toMatchObject({ status: 400 });
	expect(result).toHaveProperty('message', expect.stringMatching(/at contentId[^]*at name/));
});
