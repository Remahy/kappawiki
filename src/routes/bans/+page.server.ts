import { error } from '@sveltejs/kit';
import type { Prisma } from '../../generated/prisma/client.ts';
import { auth } from '#lib/auth.server.ts';
import { getDateText } from '#lib/dateText.ts';
import prisma from '#lib/prisma.server.ts';
import type { Actions, PageServerLoad } from './$types';

const checkIsAdmin = async (request: Request) => {
	const session = await auth.api.getSession({
		headers: request.headers,
		query: { disableRefresh: true },
	});

	if (session?.user.role !== 'admin') {
		error(404, 'Not Found');
	}
};

const getPeople = async (where: Prisma.UserWhereInput) => {
	const users = await prisma.user.findMany({
		where,
		orderBy: { name: 'asc' },
		select: {
			id: true,
			name: true,
			banned: true,
			banReason: true,
			bannedAt: true,
			bannedBy: { select: { name: true } },
			accounts: { select: { accountId: true } },
		},
	});

	return users.map(({ id, name, banned, banReason, bannedAt, bannedBy, accounts }) => ({
		id,
		name,
		isBanned: Boolean(banned),
		banReason,
		bannedAt: bannedAt && getDateText(bannedAt),
		bannedBy: bannedBy?.name,
		twitchId: accounts[0]?.accountId,
	}));
};

const getText = (formData: FormData, name: string) => {
	const value = formData.get(name);

	if (typeof value !== 'string' || !value.trim()) {
		error(400, `Missing ${name}`);
	}

	return value.trim();
};

export const load: PageServerLoad = async ({ request, url }) => {
	await checkIsAdmin(request);

	const search = url.searchParams.get('search')?.trim() ?? '';

	return {
		search,
		found: search
			? await getPeople({
					OR: [
						{ name: { equals: search, mode: 'insensitive' } },
						{ accounts: { some: { providerId: 'twitch', accountId: search } } },
					],
				})
			: [],
		banned: await getPeople({ banned: true }),
	};
};

export const actions: Actions = {
	ban: async ({ request }) => {
		await checkIsAdmin(request);
		const formData = await request.formData();
		await auth.api.banUser({
			headers: request.headers,
			body: { userId: getText(formData, 'userId'), banReason: getText(formData, 'reason') },
		});
	},
	unban: async ({ request }) => {
		await checkIsAdmin(request);
		await auth.api.unbanUser({
			headers: request.headers,
			body: { userId: getText(await request.formData(), 'userId') },
		});
	},
};
