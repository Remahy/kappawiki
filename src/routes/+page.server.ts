import { auth } from '#lib/auth.server.ts';
import { getBan } from '#lib/auth/bans.ts';
import { getDateText } from '#lib/dateText.ts';
import prisma from '#lib/prisma.server.ts';
import type { PageServerLoad } from './$types';

const getWikis = async (userId: string) => {
	const clients = await prisma.oauthClient.findMany({
		where: { oauthaccesstokens: { some: { userId } } },
		orderBy: { name: 'asc' },
		select: {
			clientId: true,
			name: true,
			uri: true,
			oauthaccesstokens: {
				where: { userId },
				orderBy: { createdAt: 'asc' },
				take: 1,
				select: { createdAt: true },
			},
		},
	});

	return clients.map(({ clientId, name, uri, oauthaccesstokens: [{ createdAt }] }) => ({
		clientId,
		name: name ?? '',
		url: uri ?? '',
		joined: getDateText(createdAt),
	}));
};

export const load: PageServerLoad = async ({ request }) => {
	const session = await auth.api.getSession({
		headers: request.headers,
		query: { disableRefresh: true },
	});

	if (!session) {
		return { user: null };
	}

	const { id, name, role } = session.user;
	const [ban, wikis] = await Promise.all([getBan(prisma, id), getWikis(id)]);
	return {
		user: { name, isAdmin: role === 'admin' && !ban, banReason: ban?.reason, wikis },
	};
};
