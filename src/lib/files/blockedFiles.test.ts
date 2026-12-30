import { beforeEach, expect, test, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client.ts';
import { blockFile, deleteBlockedFiles } from './blockedFiles.ts';
import { HASH, testFiles } from './files.fixtures.ts';
import type { Storage } from './storage.ts';

const { blocked, files, uses } = testFiles;
const HOUR_IN_MS = 60 * 60 * 1000;
const prisma = testFiles.prisma as unknown as PrismaClient;
const storage = testFiles.storage as unknown as Storage;

const addFile = (hash: string) => {
	files.push({ hash, createdAt: new Date(), storedAt: new Date() });
	uses.push({ hash, clientId: 'forsen', isNSFW: false }, { hash, clientId: 'nymn', isNSFW: false });
};
const block = () => blockFile(prisma, storage, { hash: HASH, reason: 'Spam', blockedById: 'bald' });
const runAfter = (hours: number) =>
	deleteBlockedFiles(prisma, storage, new Date(Date.now() + hours * HOUR_IN_MS));
const getHashes = () => [files, uses].map((rows) => rows.map(({ hash }) => hash));

beforeEach(() => {
	blocked.length = 0;
	files.length = 0;
	uses.length = 0;
	testFiles.storage.delete.mockReset().mockResolvedValue();
	testFiles.storage.clearCache.mockReset().mockResolvedValue();
});

test('a blocked file is deleted from all wikis, others stay', async () => {
	addFile(HASH);
	addFile('other');
	await block();

	expect(getHashes()).toEqual([['other'], ['other', 'other']]);
	expect(storage.delete).toHaveBeenCalledExactlyOnceWith(HASH);
	expect(blocked).toEqual([expect.objectContaining({ hash: HASH, reason: 'Spam' })]);
});

test('it is deleted once more, after earlier upload links have expired', async () => {
	await block();
	addFile(HASH);

	await runAfter(1);
	expect(storage.delete).toHaveBeenCalledOnce();

	await runAfter(3);
	await runAfter(4);
	expect(storage.delete).toHaveBeenCalledTimes(2);
	expect(getHashes()).toEqual([[], []]);
});

test('it is tried again while storage is down', async () => {
	const warn = vi.spyOn(console, 'warn').mockReturnValue();
	testFiles.storage.delete.mockRejectedValue(new Error('down'));
	await expect(block()).rejects.toThrow('down');
	await runAfter(3);
	expect(blocked[0].deletedAt).toBeNull();

	testFiles.storage.delete.mockResolvedValue();
	await runAfter(3);
	expect(blocked[0].deletedAt).toBeInstanceOf(Date);
	expect(warn).toHaveBeenCalledOnce();
	warn.mockRestore();
});

test("it is tried again until Cloudflare's copy is gone", async () => {
	const warn = vi.spyOn(console, 'warn').mockReturnValue();
	await block();
	testFiles.storage.clearCache.mockRejectedValueOnce(new Error('down'));
	await runAfter(3);
	expect(blocked[0].deletedAt).toBeNull();

	await runAfter(3);
	expect(blocked[0].deletedAt).toBeInstanceOf(Date);
	expect(storage.clearCache).toHaveBeenCalledTimes(3);
	warn.mockRestore();
});
