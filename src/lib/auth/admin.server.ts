import { error } from '@sveltejs/kit';
import { auth } from '#lib/auth.server.ts';
import prisma from '#lib/prisma.server.ts';
import { getBan } from './bans.ts';

/** Null if the person isn't an admin. */
export const getAdminId = async ({ headers }: Request) => {
	const session = await auth.api.getSession({ headers, query: { disableRefresh: true } });

	return session?.user.role === 'admin' && !(await getBan(prisma, session.user.id))
		? session.user.id
		: null;
};

export const requireAdminId = async (request: Request) =>
	(await getAdminId(request)) ?? error(404, 'Not Found');
