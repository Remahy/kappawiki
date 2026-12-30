import { error, json } from '@sveltejs/kit';
import { claimSchema, claimUpload } from '#lib/files/claimUpload.ts';
import { readRequest } from '#lib/files/request.server.ts';
import prisma from '#lib/prisma.server.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	const { clientId, body, storage } = await readRequest(request, claimSchema);
	const result = await claimUpload(prisma, storage, clientId, body);

	if ('error' in result) {
		error(422, result.error);
	}

	return json(result);
};
