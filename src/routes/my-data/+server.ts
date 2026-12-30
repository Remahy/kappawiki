import { error, json } from '@sveltejs/kit';
import { auth } from '#lib/auth.server.ts';
import { getBan } from '#lib/auth/bans.ts';
import prisma from '#lib/prisma.server.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ request }) => {
	const session = await auth.api.getSession({
		headers: request.headers,
		query: { disableRefresh: true },
	});

	if (!session) {
		error(401, 'Log in to download your data.');
	}

	const { sessions, accounts, oauthaccesstokens, fileUses, ...user } =
		await prisma.user.findUniqueOrThrow({
			where: { id: session.user.id },
			select: {
				id: true,
				name: true,
				image: true,
				role: true,
				createdAt: true,
				updatedAt: true,
				accounts: { select: { accountId: true } },
				sessions: {
					orderBy: { createdAt: 'asc' },
					select: { createdAt: true, expiresAt: true, ipAddress: true, userAgent: true },
				},
				oauthaccesstokens: {
					orderBy: { createdAt: 'asc' },
					select: { createdAt: true, oauthclient: { select: { name: true, uri: true } } },
				},
				fileUses: {
					orderBy: { createdAt: 'asc' },
					select: {
						hash: true,
						name: true,
						isNSFW: true,
						authorId: true,
						createdAt: true,
						wiki: { select: { name: true, uri: true } },
					},
				},
			},
		});

	return json(
		{
			...user,
			twitchId: accounts[0]?.accountId,
			ban: await getBan(prisma, user.id),
			logins: sessions,
			wikiLogins: oauthaccesstokens.map(({ createdAt, oauthclient: { name, uri } }) => ({
				name,
				url: uri,
				createdAt,
			})),
			files: fileUses.map(({ wiki, ...file }) => ({ ...file, wiki: wiki.name, url: wiki.uri })),
		},
		{
			headers: {
				'Cache-Control': 'private, no-store',
				'Content-Disposition': 'attachment; filename="my_data.json"',
			},
		}
	);
};
