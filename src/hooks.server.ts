import type { ServerInit } from '@sveltejs/kit/hooks';
import { auth } from '#lib/auth.server.ts';
import { removeExpiredLogins } from '#lib/auth/expiredLogins.ts';
import prisma from '#lib/prisma.server.ts';

const FIVE_MINUTES_IN_MS = 5 * 60 * 1000;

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

// https://svelte.dev/docs/kit/hooks#init
export const init: ServerInit = () => {
	setInterval(() => {
		void deliverPurges();
		void cleanUpLogins();
	}, FIVE_MINUTES_IN_MS).unref();
	// https://svelte.dev/docs/kit/adapter-node#Graceful-shutdown
	process.on('sveltekit:shutdown', () => void prisma.$disconnect());
};
