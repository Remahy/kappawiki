import { expect, test } from 'vitest';
import { checkStoredFile, getFileInfo } from './checkFile.ts';

const png = (width: number, height: number) => {
	const bytes = Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
		'base64'
	);
	bytes.writeUInt32BE(width, 16);
	bytes.writeUInt32BE(height, 20);
	return new Uint8Array(bytes);
};

const text = (value: string) => new TextEncoder().encode(value);

const check = (start: Uint8Array, expectedType: string, contentType = expectedType) =>
	checkStoredFile({ contentType, size: 5000, start }, expectedType);

const PROSE = 'Today we went to the store and bought some milk, and forsen played a game. '.repeat(
	5
);

test('the real type, size and dimensions are given back', async () => {
	expect(await check(png(640, 480), 'image/png')).toEqual({
		contentType: 'image/png',
		size: 5000,
		width: 640,
		height: 480,
		detection: { source: 'file-type', label: 'png' },
	});
});

test.each([
	['text/plain', PROSE],
	['text/csv', 'name,age,city\n' + 'forsen,34,Solna\n'.repeat(30)],
	['text/markdown', `# Hello\n\n${PROSE}\n\n- one\n- two\n\n[link](https://example.org)\n`],
	['text/vtt', 'WEBVTT\n\n00:01.000 --> 00:02.000\nhi'],
])('%s is recognized', async (contentType, content) => {
	expect(await getFileInfo(text(content))).toMatchObject({ contentType });
});

test('a web page, a program and an old Office file that is no document are refused', async () => {
	const error = { error: 'Unsupported file type.' };
	const page =
		'<!DOCTYPE html><html><head><title>Login</title></head><body><script>alert(1)</script></body></html>';
	const oldOffice = new Uint8Array(600);
	oldOffice.set([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]);

	expect(await check(text(page), 'image/png')).toEqual(error);
	expect(await check(text(page), 'text/plain')).toEqual(error);
	expect(await check(Uint8Array.from([0x4d, 0x5a, 0, 0]), 'text/plain')).toEqual(error);
	expect(await check(oldOffice, 'application/msword')).toEqual(error);
});

test('another type than announced, or than it was stored as, is refused', async () => {
	expect(await check(png(1, 1), 'image/jpeg')).toEqual({
		error: 'The file is image/png, not image/jpeg.',
	});
	expect(await check(png(1, 1), 'image/png', 'text/html')).toEqual({
		error: 'The file was stored as text/html, not image/png.',
	});
});

test('an image that is too large or broken is refused', async () => {
	expect(await check(png(20_000, 100), 'image/png')).toEqual({
		error: 'The image is 20000x100. Max is 10000x10000.',
	});
	expect(await check(png(0, 100), 'image/png')).toEqual({
		error: "Couldn't read the image's width and height.",
	});
});
