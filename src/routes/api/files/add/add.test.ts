import type { RequestHandler } from '@sveltejs/kit';
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { auth } from '#lib/auth.server.ts';
import { registerWikis } from '#lib/auth/registerWikis.ts';
import { HASH, send, testFiles } from '#lib/files/files.fixtures.ts';
import { POST as releaseHandler } from '../release/+server.ts';
import { POST as updateHandler } from '../update/+server.ts';
import { POST as addHandler } from './+server.ts';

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

const { files, uses } = testFiles;
const INFO = { contentType: 'image/png', width: 1, height: 1, detection: null };
const NOT_HERE = { status: 404, message: 'This wiki does not have the file.' };

let forsen: string;
let nymn: string;

const add = (file = {}, wiki = nymn) =>
	send(addHandler as RequestHandler, { hash: HASH, contentId: 'content-2', ...file }, wiki);
const update = (change: object, wiki = nymn) =>
	send(updateHandler as RequestHandler, { hash: HASH, ...change }, wiki);
const release = (wiki = nymn) => send(releaseHandler as RequestHandler, { hash: HASH }, wiki);

const getUse = (wiki: string) => uses.find(({ clientId }) => clientId === wiki.split(':')[0]);

beforeAll(async () => {
	const wikis = await registerWikis(auth, [
		{ name: 'forsen.wiki', url: 'https://forsen.wiki' },
		{ name: 'nymn.kappa.wiki', url: 'https://nymn.kappa.wiki' },
	]);
	[forsen, nymn] = wikis.map(({ clientId, clientSecret }) => `${clientId}:${clientSecret}`);
});

beforeEach(() => {
	const now = new Date();
	files.splice(0, files.length, {
		hash: HASH,
		size: 5000n,
		createdAt: now,
		storedAt: now,
		...INFO,
	});
	uses.splice(0, uses.length, {
		hash: HASH,
		clientId: forsen.split(':')[0],
		contentId: 'content-1',
		name: 'forsenE',
		isNSFW: false,
	});
});

test('a file from another wiki is added with its name', async () => {
	expect(await add()).toEqual({
		status: 200,
		...INFO,
		size: 5000,
		name: 'forsenE',
		isNSFW: false,
	});
	expect(getUse(nymn)).toMatchObject({ contentId: 'content-2', name: 'forsenE' });
});

test('an added file can get another name, and keeps the NSFW mark', async () => {
	uses[0].isNSFW = true;

	expect(await add({ name: 'monkaS' })).toMatchObject({ name: 'monkaS', isNSFW: true });
	expect(getUse(nymn)).toMatchObject({ name: 'monkaS', isNSFW: true });
});

test('a file that is not in storage is not added', async () => {
	files[0].storedAt = null;

	expect(await add()).toEqual({ status: 404, message: 'The file is not in storage.' });
	expect(uses).toHaveLength(1);
});

test('a refused old file is not added', async () => {
	files[0].refusal = 'Unsupported file type.';

	expect(await add()).toMatchObject({ status: 404 });
	expect(uses).toHaveLength(1);
});

test('a wiki only changes its own name and NSFW mark', async () => {
	expect(await update({ name: 'new' })).toEqual(NOT_HERE);

	await add();
	expect(await update({ name: 'new' })).toEqual({ status: 200, name: 'new', isNSFW: false });
	expect(await update({ isNSFW: true })).toEqual({ status: 200, name: 'new', isNSFW: true });
	expect(getUse(forsen)).toMatchObject({ name: 'forsenE', isNSFW: false });
});

test('releasing a file only removes it from that wiki', async () => {
	await add();

	expect(await release()).toEqual({ status: 200, isReleased: true });
	expect(await release()).toEqual({ status: 200, isReleased: false });
	expect(uses).toEqual([getUse(forsen)]);
	expect(files).toHaveLength(1);
});
