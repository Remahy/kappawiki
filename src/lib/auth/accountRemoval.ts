import type { BetterAuthPlugin, GenericEndpointContext } from 'better-auth';
import {
	APIError,
	createAuthEndpoint,
	createAuthMiddleware,
	freshSessionMiddleware,
} from 'better-auth/api';
import { signJWT } from 'better-auth/plugins';
import { z } from 'zod';
import type { PrismaClient } from '../../generated/prisma/client.ts';

// https://openid.net/specs/openid-risc-1_0-final.html#account-purged
const ACCOUNT_PURGED = 'https://schemas.openid.net/secevent/risc/event-type/account-purged';
// The adapter returns 100 rows if it isn't told otherwise.
const NO_LIMIT = 1_000_000;

type Adapter = GenericEndpointContext['context']['adapter'];

type PendingPurge = {
	id: string;
	clientId: string;
	subject: string;
	requestedAt: Date;
};

const getClientIds = async (adapter: Adapter, userId: string) => {
	const tokens = await adapter.findMany<{ clientId: string }>({
		model: 'oauthAccessToken',
		where: [{ field: 'userId', value: userId }],
		limit: NO_LIMIT,
	});
	return [...new Set(tokens.map(({ clientId }) => clientId))];
};

const requestPurge = (adapter: Adapter, clientId: string, userId: string) =>
	adapter.create({
		model: 'pendingPurge',
		data: { clientId, subject: userId, requestedAt: new Date() },
	});

const sendPurge = async (
	ctx: GenericEndpointContext,
	wikiURL: string,
	{ id, clientId, subject, requestedAt }: PendingPurge
) => {
	const { baseURL } = ctx.context;
	// Claims: https://www.rfc-editor.org/rfc/rfc8417#section-2.2
	const token = await signJWT(ctx, {
		options: ctx.context.getPlugin('jwt')?.options,
		header: { typ: 'secevent+jwt' },
		payload: {
			iss: baseURL,
			aud: clientId,
			jti: id,
			iat: Math.floor(Date.now() / 1000),
			toe: requestedAt.getTime() / 1000,
			sub_id: { format: 'iss_sub', iss: baseURL, sub: subject },
			events: { [ACCOUNT_PURGED]: {} },
		},
	});
	// https://www.rfc-editor.org/rfc/rfc8935#section-2.1
	return fetch(new URL('/security-events', wikiURL), {
		method: 'POST',
		headers: { 'Content-Type': 'application/secevent+jwt', Accept: 'application/json' },
		body: token,
		signal: AbortSignal.timeout(5000),
	});
};

const deliverToWiki = async (
	ctx: GenericEndpointContext,
	clientId: string,
	purges: PendingPurge[]
) => {
	const { adapter, logger } = ctx.context;
	const client = await adapter.findOne<{ uri: string }>({
		model: 'oauthClient',
		where: [{ field: 'clientId', value: clientId }],
	});
	if (!client) {
		return;
	}

	for (const purge of purges) {
		try {
			const res = await sendPurge(ctx, client.uri, purge);
			if (res.status === 202) {
				await adapter.deleteMany({
					model: 'pendingPurge',
					where: [{ field: 'id', value: purge.id }],
				});
			} else {
				logger.warn(`${client.uri} did not delete an account (${res.status}). Trying again later.`);
			}
		} catch (err) {
			logger.warn(`Could not reach ${client.uri} to delete an account. Trying again later.`, err);
			return;
		}
	}
};

const deliverPurges = async (ctx: GenericEndpointContext) => {
	const pending = await ctx.context.adapter.findMany<PendingPurge>({
		model: 'pendingPurge',
		sortBy: { field: 'requestedAt', direction: 'asc' },
		limit: NO_LIMIT,
	});
	const purgesByWiki = Map.groupBy(pending, ({ clientId }) => clientId);

	await Promise.all(
		[...purgesByWiki].map(([clientId, purges]) => deliverToWiki(ctx, clientId, purges))
	);
};

export const accountRemoval = (prisma: PrismaClient) =>
	({
		id: 'account-removal',
		schema: {
			pendingPurge: {
				fields: {
					clientId: {
						type: 'string',
						required: true,
						references: { model: 'oauthClient', field: 'clientId', onDelete: 'cascade' },
						index: true,
					},
					subject: { type: 'string', required: true },
					requestedAt: { type: 'date', required: true },
				},
			},
		},
		init: ({ adapter }) => ({
			options: {
				user: {
					deleteUser: {
						enabled: true,
						beforeDelete: async ({ id }) => {
							for (const clientId of await getClientIds(adapter, id)) {
								await requestPurge(adapter, clientId, id);
							}
						},
					},
				},
			},
		}),
		endpoints: {
			leaveWiki: createAuthEndpoint(
				'/leave-wiki',
				{
					method: 'POST',
					use: [freshSessionMiddleware],
					body: z.object({ clientId: z.string() }),
				},
				async (ctx) => {
					const { adapter, session } = ctx.context;
					const { clientId } = ctx.body;
					const userId = session.user.id;

					if (!(await getClientIds(adapter, userId)).includes(clientId)) {
						throw new APIError('NOT_FOUND', { message: 'You have no account on that wiki.' });
					}

					await requestPurge(adapter, clientId, userId);
					await adapter.deleteMany({
						model: 'oauthAccessToken',
						where: [
							{ field: 'userId', value: userId },
							{ field: 'clientId', value: clientId },
						],
					});
					await prisma.fileUse.updateMany({
						where: { uploaderId: userId, clientId },
						data: { uploaderId: null },
					});
					return ctx.json({ success: true });
				}
			),
			deliverPurges: createAuthEndpoint.serverOnly({ method: 'POST' }, deliverPurges),
		},
		hooks: {
			after: [
				{
					matcher: ({ path }) => path === '/leave-wiki' || path === '/delete-user',
					handler: createAuthMiddleware(async (ctx) => {
						ctx.context.runInBackground(deliverPurges(ctx));
						return Promise.resolve();
					}),
				},
			],
		},
	}) satisfies BetterAuthPlugin;
