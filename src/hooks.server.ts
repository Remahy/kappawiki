import type { ServerInit } from '@sveltejs/kit/hooks';
import { auth } from '#lib/auth.server.ts';
import { removeExpiredLogins } from '#lib/auth/expiredLogins.ts';
import { cleanUpUploads } from '#lib/files/abandonedUploads.ts';
import { deleteBlockedFiles } from '#lib/files/blockedFiles.ts';
import { getMagika } from '#lib/files/detectType.ts';
import { storage } from '#lib/files/storage.server.ts';
import { deleteUnusedFiles } from '#lib/files/unusedFiles.ts';
import prisma from '#lib/prisma.server.ts';

const FIVE_MINUTES_IN_MS = 5 * 60 * 1000;
const DAY_IN_MS = 24 * 60 * 60 * 1000;

const deliverPurges = async () => {
	try {
		await auth.api.deliverPurges();
	} catch (err) {
		console.error('Could not deliver account deletions.', err);
	}
};

const cleanUpLogins = async () => {
	try {
		await removeExpiredLogins(prisma);
	} catch (err) {
		console.error('Could not remove expired logins.', err);
	}
};

const cleanUpBlockedFiles = async () => {
	if (!storage) {
		return;
	}
	try {
		await deleteBlockedFiles(prisma, storage);
	} catch (err) {
		console.error('Could not delete blocked files.', err);
	}
};

const cleanUpFiles = async () => {
	if (!storage) {
		return;
	}
	try {
		await cleanUpUploads(prisma, storage);
		await deleteUnusedFiles(prisma, storage);
	} catch (err) {
		console.error('Could not clean up files.', err);
	}
};

// https://svelte.dev/docs/kit/hooks#init
export const init: ServerInit = () => {
	if (storage) {
		getMagika().catch((err: unknown) => console.error('Could not load Magika.', err));
	}
	setInterval(() => {
		void deliverPurges();
		void cleanUpLogins();
		void cleanUpBlockedFiles();
	}, FIVE_MINUTES_IN_MS).unref();
	void cleanUpFiles();
	setInterval(() => void cleanUpFiles(), DAY_IN_MS).unref();
	// https://svelte.dev/docs/kit/adapter-node#Graceful-shutdown
	process.on('sveltekit:shutdown', () => void prisma.$disconnect());
};
