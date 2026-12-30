import { beforeEach, expect, test, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client.ts';
import { cleanUpUploads } from './abandonedUploads.ts';
import { START, testFiles } from './files.fixtures.ts';
import type { Storage } from './storage.ts';

const { files, uses, storage } = testFiles;
const HOUR_IN_MS = 60 * 60 * 1000;

const addClaim = (hash: string, hours: number) => {
	files.push({ hash, createdAt: new Date(Date.now() - hours * HOUR_IN_MS), storedAt: null });
	uses.push({ hash, clientId: 'wiki', isNSFW: false });
};

const cleanUp = () =>
	cleanUpUploads(testFiles.prisma as unknown as PrismaClient, storage as unknown as Storage);

const getHashes = () => [files, uses].map((rows) => rows.map(({ hash }) => hash));

beforeEach(() => {
	files.length = 0;
	uses.length = 0;
	storage.read.mockReset().mockResolvedValue(null);
	storage.delete.mockReset().mockResolvedValue();
});

test('a claim without an upload is removed after a day', async () => {
	addClaim('old', 25);
	addClaim('new', 23);
	await cleanUp();

	expect(getHashes()).toEqual([['new'], ['new']]);
	expect(storage.read).toHaveBeenCalledExactlyOnceWith('old');
});

test('an upload that was never confirmed is checked after all', async () => {
	addClaim('good', 25);
	addClaim('bad', 25);
	storage.read.mockImplementation((hash) =>
		Promise.resolve({
			contentType: hash === 'good' ? 'image/png' : 'text/html',
			size: 5000,
			start: START,
		})
	);
	await cleanUp();

	expect(getHashes()).toEqual([['good'], ['good']]);
	expect(files[0].storedAt).toBeInstanceOf(Date);
	expect(storage.delete).toHaveBeenCalledExactlyOnceWith('bad');
});

test('nothing is removed while storage is down, and the rest goes on', async () => {
	const warn = vi.spyOn(console, 'warn').mockReturnValue();
	addClaim('unknown', 25);
	addClaim('missing', 25);
	storage.read.mockRejectedValueOnce(new Error('down'));
	await cleanUp();

	expect(getHashes()).toEqual([['unknown'], ['unknown']]);
	expect(warn).toHaveBeenCalledOnce();
	warn.mockRestore();
});
