import { error, json } from '@sveltejs/kit';
import { checkUpload, uploadSchema } from '#lib/files/checkUpload.ts';
import { readRequest } from '#lib/files/request.server.ts';
import prisma from '#lib/prisma.server.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	const { body } = await readRequest(request, uploadSchema);
	const result = await checkUpload(prisma, body);

	if ('error' in result) {
		error(422, result.error);
	}

	return json(result);
};
