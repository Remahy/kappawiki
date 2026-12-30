import { error, json } from '@sveltejs/kit';
import { addFile, addSchema } from '#lib/files/fileUse.ts';
import { readRequest } from '#lib/files/request.server.ts';
import prisma from '#lib/prisma.server.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	const { clientId, body } = await readRequest(request, addSchema);
	const file = await addFile(prisma, clientId, body);

	if (!file) {
		error(404, 'The file is not in storage.');
	}

	return json(file);
};
