import { json } from '@sveltejs/kit';
import { z } from 'zod';
import { hashSchema } from '#lib/files/checkUpload.ts';
import { readRequest } from '#lib/files/request.server.ts';
import prisma from '#lib/prisma.server.ts';
import type { RequestHandler } from './$types';

const schema = z.object({ hash: hashSchema });

export const POST: RequestHandler = async ({ request }) => {
	const { clientId, body } = await readRequest(request, schema);
	const { count } = await prisma.fileUse.deleteMany({ where: { hash: body.hash, clientId } });

	return json({ isReleased: count > 0 });
};
