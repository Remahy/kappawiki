import { error } from '@sveltejs/kit';
import type { Prisma } from '../../generated/prisma/client.ts';
import { auth } from '#lib/auth.server.ts';
import { getBan } from '#lib/auth/bans.ts';
import { getDateText } from '#lib/dateText.ts';
import prisma from '#lib/prisma.server.ts';
import type { Actions, PageServerLoad } from './$types';

const getAdminId = async (request: Request) => {
	const session = await auth.api.getSession({
		headers: request.headers,
		query: { disableRefresh: true },
	});

	if (session?.user.role !== 'admin' || (await getBan(prisma, session.user.id))) {
		error(404, 'Not Found');
	}

	return session.user.id;
};

const getAccounts = (where: Prisma.AccountWhereInput) =>
	prisma.account.findMany({
		where: { ...where, providerId: 'twitch' },
		orderBy: { user: { name: 'asc' } },
		select: { accountId: true, user: { select: { name: true } } },
	});

const getBans = async (where: Prisma.BanWhereInput = {}) => {
	const bans = await prisma.ban.findMany({
		where,
		orderBy: { createdAt: 'desc' },
		include: { bannedBy: { select: { name: true } } },
	});

	return bans.map(({ twitchId, reason, createdAt, bannedBy }) => ({
		twitchId,
		reason,
		date: getDateText(createdAt),
		by: bannedBy?.name,
	}));
};

const findPeople = async (search: string) => {
	const accounts = await getAccounts({
		OR: [{ user: { name: { equals: search, mode: 'insensitive' } } }, { accountId: search }],
	});
	const bans = await getBans({ twitchId: { in: accounts.map(({ accountId }) => accountId) } });

	return accounts.map(({ accountId, user }) => ({
		twitchId: accountId,
		name: user.name,
		ban: bans.find(({ twitchId }) => twitchId === accountId),
	}));
};

const getBanned = async () => {
	const bans = await getBans();
	const accounts = await getAccounts({ accountId: { in: bans.map(({ twitchId }) => twitchId) } });

	return bans.map((ban) => ({
		twitchId: ban.twitchId,
		name: accounts.find(({ accountId }) => accountId === ban.twitchId)?.user.name,
		ban,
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
	await getAdminId(request);

	const search = url.searchParams.get('search')?.trim() ?? '';

	return {
		search,
		found: search ? await findPeople(search) : [],
		banned: await getBanned(),
	};
};

export const actions: Actions = {
	ban: async ({ request }) => {
		const bannedById = await getAdminId(request);
		const formData = await request.formData();
		const twitchId = getText(formData, 'twitchId');
		const reason = getText(formData, 'reason');

		if (await prisma.account.findFirst({ where: { userId: bannedById, accountId: twitchId } })) {
			error(400, 'You cannot ban yourself.');
		}

		await prisma.ban.upsert({
			where: { twitchId },
			create: { twitchId, reason, bannedById },
			update: { reason, bannedById },
		});
	},
	unban: async ({ request }) => {
		await getAdminId(request);
		await prisma.ban.deleteMany({
			where: { twitchId: getText(await request.formData(), 'twitchId') },
		});
	},
};
