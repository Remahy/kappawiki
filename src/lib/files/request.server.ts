import { error } from '@sveltejs/kit';
import { isAPIError } from 'better-auth/api';
import { z } from 'zod';
import { auth } from '#lib/auth.server.ts';
import { storage } from '#lib/files/storage.server.ts';

const authenticate = async (request: Request) => {
	try {
		// Without `asResponse: false`, a refusal is returned instead of thrown.
		return await auth.api.authenticateWiki({ request, asResponse: false });
	} catch (err) {
		if (isAPIError(err) && err.statusCode < 500) {
			error(401, 'Unknown wiki or wrong secret.');
		}
		throw err;
	}
};

/** A wiki's request to the files API, see docs/FILES_API.md. */
export const readRequest = async <T extends z.ZodType>(request: Request, schema: T) => {
	if (!storage) {
		error(503, 'File storage is not set up.');
	}

	const { clientId } = await authenticate(request);
	const body = schema.safeParse(await request.json().catch(() => null));

	if (!body.success) {
		error(400, z.prettifyError(body.error));
	}

	return { clientId, body: body.data, storage };
};
