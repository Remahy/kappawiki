import { error, json } from '@sveltejs/kit';
import { finishList, finishSchema } from '#lib/files/listFiles.ts';
import { readRequest } from '#lib/files/request.server.ts';
import prisma from '#lib/prisma.server.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	const { clientId, body } = await readRequest(request, finishSchema);
	const result = await finishList(prisma, clientId, body);

	if ('error' in result) {
		error(409, result.error);
	}

	return json(result);
};
