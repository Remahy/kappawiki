import { beforeEach, expect, test, vi } from 'vitest';
import { testFiles } from '#lib/files/files.fixtures.ts';
import { actions } from './+page.server.ts';

vi.mock('#lib/auth/admin.server.ts', () => ({ requireAdminId: () => 'bald' }));
vi.mock('#lib/prisma.server.ts', () => ({ default: testFiles.prisma }));
vi.mock('#lib/files/storage.server.ts', () => ({ storage: testFiles.storage }));

const { blocked, storage } = testFiles;
const [A, B] = ['a', 'b'].map((character) => character.repeat(64));

const block = (...files: string[]) => {
	const body = new URLSearchParams([
		['reason', 'Spam'],
		...files.map((file): [string, string] => ['file', file]),
	]);
	const request = new Request('https://kappa.wiki/blocked-files', { method: 'POST', body });

	return actions.block({ request } as Parameters<typeof actions.block>[0]);
};

beforeEach(() => {
	blocked.length = 0;
	storage.delete.mockReset().mockResolvedValue();
});

test('files are blocked by their address or hash, also several', async () => {
	expect(await block(`https://cdn.kappa.wiki/${A.toUpperCase()}`, B)).toEqual({
		message: 'Deleted files: 2.',
		uploaders: [],
	});
	expect(blocked).toEqual([
		expect.objectContaining({ hash: A, reason: 'Spam', blockedById: 'bald' }),
		expect.objectContaining({ hash: B }),
	]);
});

test('nothing is blocked if one of them is not a file', async () => {
	expect(await block(A, 'https://forsen.wiki/content/cmb1x')).toMatchObject({ status: 400 });
	expect(await block()).toMatchObject({ status: 400 });
	expect(blocked).toEqual([]);
});

test('one file that fails does not stop the others', async () => {
	const log = vi.spyOn(console, 'error').mockReturnValue();
	storage.delete.mockRejectedValueOnce(new Error('down'));

	expect(await block(A, B)).toMatchObject({
		status: 500,
		data: { message: 'Files that could not be deleted yet: 1. Try again.' },
	});
	expect(storage.delete.mock.calls).toEqual([[A], [B]]);
	log.mockRestore();
});
