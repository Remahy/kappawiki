import { error, json } from '@sveltejs/kit';
import { updateSchema, updateUse } from '#lib/files/fileUse.ts';
import { readRequest } from '#lib/files/request.server.ts';
import prisma from '#lib/prisma.server.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	const { clientId, body } = await readRequest(request, updateSchema);
	const use = await updateUse(prisma, clientId, body);

	if (!use) {
		error(404, 'This wiki does not have the file.');
	}

	return json(use);
};
