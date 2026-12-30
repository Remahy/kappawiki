import { error, json } from '@sveltejs/kit';
import { z } from 'zod';
import { hashSchema } from '#lib/files/checkUpload.ts';
import { confirmUpload } from '#lib/files/confirmUpload.ts';
import { readRequest } from '#lib/files/request.server.ts';
import prisma from '#lib/prisma.server.ts';
import type { RequestHandler } from './$types';

const schema = z.object({ hash: hashSchema });

export const POST: RequestHandler = async ({ request }) => {
	const {
		clientId,
		body: { hash },
		storage,
	} = await readRequest(request, schema);

	const use = await prisma.fileUse.findUnique({
		where: { hash_clientId: { hash, clientId } },
		select: {
			file: {
				select: {
					storedAt: true,
					refusal: true,
					contentType: true,
					width: true,
					height: true,
					detection: true,
				},
			},
		},
	});

	if (!use) {
		error(404, 'This wiki has not claimed the file.');
	}

	const { storedAt, refusal, ...file } = use.file;

	if (storedAt && !refusal) {
		return json(file);
	}

	const result = await confirmUpload(prisma, storage, hash);

	if (result.type === 'missing') {
		error(409, 'The file has not been uploaded yet.');
	}

	if (result.type === 'refused') {
		error(422, result.message);
	}

	return json(result.file);
};
