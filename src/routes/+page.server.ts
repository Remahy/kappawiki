import { auth } from '#lib/auth.server.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ request }) => {
	const session = await auth.api.getSession({
		headers: request.headers,
		query: { disableRefresh: true },
	});

	return { name: session?.user.name };
};
