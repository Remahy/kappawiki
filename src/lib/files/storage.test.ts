import { expect, test } from 'vitest';
import { createStorage } from './storage.ts';

const HASH = 'a'.repeat(64);

test('an upload link locks the type, size and hash', async () => {
	const storage = createStorage({
		endpoint: 'https://account.r2.cloudflarestorage.com',
		accessKeyId: 'key',
		secretAccessKey: 'secret',
		bucket: 'usercontent',
	});
	const upload = await storage.getUpload({ hash: HASH, contentType: 'image/png', size: 5000 });
	const url = new URL(upload.url);

	expect(url.origin).toBe('https://usercontent.account.r2.cloudflarestorage.com');
	expect(url.pathname).toBe(`/${HASH}`);
	expect(url.searchParams.get('X-Amz-Expires')).toBe('3600');
	expect(url.searchParams.get('X-Amz-SignedHeaders')?.split(';')).toEqual([
		'content-length',
		'content-type',
		'host',
		'x-amz-checksum-sha256',
	]);
	expect(upload.headers).toEqual({
		'content-type': 'image/png',
		'x-amz-checksum-sha256': Buffer.from(HASH, 'hex').toString('base64'),
	});
});
