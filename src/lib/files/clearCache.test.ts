import { afterEach, expect, test, vi } from 'vitest';
import { clearCache } from './clearCache.ts';

const URL = 'https://cdn.kappa.wiki/file';
const clear = () => clearCache({ apiToken: 'token', zoneId: 'zone' }, URL, ['https://forsen.wiki']);

afterEach(() => {
	vi.unstubAllGlobals();
});

test("clears the file, and the copy for each wiki's videos", async () => {
	const send = vi.fn((_url: string, _init: RequestInit) =>
		Promise.resolve(Response.json({ success: true }))
	);
	vi.stubGlobal('fetch', send);
	await clear();

	const [url, { body, headers }] = send.mock.calls[0];
	expect(url).toBe('https://api.cloudflare.com/client/v4/zones/zone/purge_cache');
	expect(headers).toMatchObject({ authorization: 'Bearer token' });
	expect(JSON.parse(body as string)).toEqual({
		files: [{ url: URL }, { url: URL, headers: { Origin: 'https://forsen.wiki' } }],
	});
});

test('a refusal is an error, so that it is tried again', async () => {
	vi.stubGlobal('fetch', () => Promise.resolve(new Response('Invalid token', { status: 403 })));

	await expect(clear()).rejects.toThrow('(403): Invalid token');
});
