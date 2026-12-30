import { beforeEach, expect, test, vi } from 'vitest';
import type { PrismaClient } from '../../generated/prisma/client.ts';
import { testFiles } from './files.fixtures.ts';
import type { Storage } from './storage.ts';
import { deleteUnusedFiles } from './unusedFiles.ts';

const { clients, files, lists, storage, uses } = testFiles;
const DAY_IN_MS = 24 * 60 * 60 * 1000;
const START = new Date('2027-02-01T10:00:00.000Z');

const runOnDay = (day: number) =>
	deleteUnusedFiles(
		testFiles.prisma as unknown as PrismaClient,
		storage as unknown as Storage,
		new Date(START.getTime() + day * DAY_IN_MS)
	);

const addFile = (hash: string, storedAt: Date | null = START) =>
	files.push({ hash, createdAt: START, storedAt, unusedSince: null });
const addUse = (hash: string, clientId = 'forsen') => uses.push({ hash, clientId, isNSFW: false });
const getHashes = () => files.map(({ hash }) => hash);

beforeEach(() => {
	files.length = 0;
	uses.length = 0;
	clients.splice(0, clients.length, { clientId: 'forsen', name: 'forsen.wiki' });
	lists.splice(0, lists.length, { clientId: 'forsen', finishedAt: START });
	storage.delete.mockReset().mockResolvedValue();
	storage.clearCache.mockReset().mockResolvedValue();
});

test('a file is deleted after 30 days without a wiki', async () => {
	addFile('unused');
	addFile('used');
	addFile('uploading', null);
	addUse('used');

	await runOnDay(0);
	await runOnDay(29);
	expect(getHashes()).toEqual(['unused', 'used', 'uploading']);

	await runOnDay(30);
	expect(getHashes()).toEqual(['used', 'uploading']);
	expect(storage.delete).toHaveBeenCalledExactlyOnceWith('unused');
	expect(storage.clearCache).toHaveBeenCalledExactlyOnceWith('unused');
});

test('the 30 days start over when a wiki used the file in between', async () => {
	addFile('again');
	await runOnDay(0);

	addUse('again');
	await runOnDay(20);
	expect(files[0].unusedSince).toBeNull();

	uses.length = 0;
	await runOnDay(21);
	await runOnDay(50);
	expect(getHashes()).toEqual(['again']);

	await runOnDay(51);
	expect(getHashes()).toEqual([]);
});

test('nothing is deleted until every wiki with files has sent its list', async () => {
	const log = vi.spyOn(console, 'log').mockReturnValue();
	clients.push(
		{ clientId: 'nymn', name: 'nymn.kappa.wiki' },
		{ clientId: 'other', name: 'only-login.kappa.wiki' }
	);
	addFile('unused');
	addFile('used');
	addUse('used', 'nymn');
	await runOnDay(0);
	expect(log).not.toHaveBeenCalled();

	await runOnDay(40);
	expect(getHashes()).toEqual(['unused', 'used']);
	expect(storage.delete).not.toHaveBeenCalled();
	expect(log).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(/: nymn\.kappa\.wiki$/));

	lists.push({ clientId: 'nymn', finishedAt: START });
	await runOnDay(41);
	expect(getHashes()).toEqual(['used']);
	log.mockRestore();
});

test('one file that fails does not stop the others', async () => {
	const warn = vi.spyOn(console, 'warn').mockReturnValue();
	addFile('fails');
	addFile('works');
	await runOnDay(0);

	storage.delete.mockRejectedValueOnce(new Error('down'));
	await runOnDay(30);
	expect(storage.delete.mock.calls).toEqual([['fails'], ['works']]);
	expect(warn).toHaveBeenCalledOnce();
	warn.mockRestore();
});

test("a file stays deleted if Cloudflare's copy can't be cleared", async () => {
	const warn = vi.spyOn(console, 'warn').mockReturnValue();
	addFile('unused');
	await runOnDay(0);

	storage.clearCache.mockRejectedValueOnce(new Error('down'));
	await runOnDay(30);
	expect(getHashes()).toEqual([]);
	expect(warn).toHaveBeenCalledOnce();
	warn.mockRestore();
});
