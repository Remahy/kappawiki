import type { RequestHandler } from '@sveltejs/kit';
import { beforeAll, beforeEach, expect, test, vi } from 'vitest';
import { auth } from '#lib/auth.server.ts';
import { registerWikis } from '#lib/auth/registerWikis.ts';
import { HASH, MIB, PNG, send, START } from '#lib/files/files.fixtures.ts';
import { POST } from './+server.ts';

const findFile = vi.hoisted(() => vi.fn());

vi.mock('#lib/auth.server.ts', async () => {
	const { createTestAuth } = await import('#lib/auth/auth.fixtures.ts');
	return { auth: createTestAuth().auth };
});
vi.mock('#lib/prisma.server.ts', () => ({
	default: { file: { findFirst: findFile }, blockedFile: { findUnique: () => null } },
}));
vi.mock('#lib/files/storage.server.ts', () => ({ storage: {} }));

const FILE = { hash: HASH, size: 20 * MIB, start: START.toString('base64') };

let credentials: string;

const check = (file: object, as: string | null = credentials) =>
	send(POST as RequestHandler, file, as);

beforeAll(async () => {
	const [{ clientId, clientSecret }] = await registerWikis(auth, [
		{ name: 'forsen.wiki', url: 'https://forsen.wiki' },
	]);
	credentials = `${clientId}:${clientSecret}`;
});

beforeEach(() => {
	findFile.mockReset().mockResolvedValue(null);
});

test('a new file is described', async () => {
	expect(await check(FILE)).toEqual({
		status: 200,
		isStored: false,
		contentType: 'image/png',
		width: 1,
		height: 1,
		detection: { source: 'file-type', label: 'png' },
	});
});

test('a stored file is described from the list, however large it is', async () => {
	const stored = { contentType: 'video/mp4', width: null, height: null, detection: null };
	findFile.mockResolvedValue(stored);

	expect(await check({ ...FILE, size: 2000 * MIB })).toEqual({
		status: 200,
		isStored: true,
		...stored,
	});
});

test('a file that is too large is refused, moderators can upload larger ones', async () => {
	expect(await check({ ...FILE, size: 26 * MIB })).toEqual({
		status: 422,
		message: 'The file is too large. Max is 25 MiB.',
	});
	expect(await check({ ...FILE, size: 26 * MIB, isModerator: true })).toMatchObject({
		status: 200,
	});
	expect(await check({ ...FILE, size: 5121 * MIB, isModerator: true })).toEqual({
		status: 422,
		message: 'The file is too large. Max is 5120 MiB.',
	});
});

test('an unsupported file is refused', async () => {
	const program = Buffer.from([0x4d, 0x5a, 0, 0]).toString('base64');

	expect(await check({ ...FILE, size: 4, start: program })).toEqual({
		status: 422,
		message: 'Unsupported file type.',
	});
});

test('only registered wikis can ask', async () => {
	const [clientId] = credentials.split(':');
	const refused = { status: 401, message: 'Unknown wiki or wrong secret.' };

	expect(await check(FILE, null)).toEqual(refused);
	expect(await check(FILE, `${clientId}:wrong`)).toEqual(refused);
	expect(await check(FILE, 'someone:else')).toEqual(refused);
	expect(await check({ ...FILE, client_id: clientId }, null)).toEqual(refused);
	expect(findFile).not.toHaveBeenCalled();
});

test.each([
	['hash', { hash: 'A'.repeat(64) }],
	['size', { size: 0 }],
	['start', { start: 'not base64!' }],
	['start', { start: PNG.toString('base64') }],
])('a wrong %s is refused', async (field, change) => {
	const result = await check({ ...FILE, ...change });

	expect(result).toMatchObject({ status: 400 });
	expect(result).toHaveProperty('message', expect.stringContaining(`at ${field}`));
});
