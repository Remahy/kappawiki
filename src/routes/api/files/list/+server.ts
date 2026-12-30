import { json } from '@sveltejs/kit';
import { listFiles, listSchema } from '#lib/files/listFiles.ts';
import { readRequest } from '#lib/files/request.server.ts';
import prisma from '#lib/prisma.server.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ request }) => {
	const { clientId, body, storage } = await readRequest(request, listSchema);

	return json(await listFiles(prisma, storage, clientId, body));
};
