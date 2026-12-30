import { error, json } from '@sveltejs/kit';
import { LIMITS } from '#lib/files/limits.ts';
import { storage } from '#lib/files/storage.server.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => {
	if (!storage) {
		error(503, 'File storage is not set up.');
	}

	return json(LIMITS);
};
