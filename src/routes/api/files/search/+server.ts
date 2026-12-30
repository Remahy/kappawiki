import { json } from '@sveltejs/kit';
import { readRequest } from '#lib/files/request.server.ts';
import { searchFiles, searchSchema } from '#lib/files/searchFiles.ts';
import prisma from '#lib/prisma.server.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	const { clientId, body } = await readRequest(request, searchSchema);

	return json(await searchFiles(prisma, clientId, body));
};
