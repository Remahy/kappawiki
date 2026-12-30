import { vi } from 'vitest';
import type { RequestHandler } from '@sveltejs/kit';
import type { StoredFile } from './storage.ts';

export const MIB = 1024 ** 2;

export const PNG = Buffer.from(
	'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
	'base64'
);
export const START = Buffer.concat([PNG, Buffer.alloc(16 * 1024 - PNG.length)]);
export const HASH = 'a'.repeat(64);

type FileRow = {
	hash: string;
	createdAt: Date;
	storedAt: Date | null;
	refusal?: string | null;
	unusedSince?: Date | null;
} & Record<string, unknown>;
type UseRow = {
	hash: string;
	clientId: string;
	isNSFW: boolean;
	listedAt?: Date;
} & Record<string, unknown>;
type BlockRow = { hash: string; reason: string; createdAt: Date; deletedAt: Date | null };
type ByHash = { where: { hash: string; uses?: object } };
type ByWiki = { where: { hash: string; clientId?: string; file?: object } };
type ByAge = { where: { clientId: string; listedAt: { lt: Date }; file: object } };
type ByUses = { where: { uses: { some: object } | { none: object } } };
type ByUse = { where: { hash_clientId: { hash: string; clientId: string } } };

const createTestStorage = () => ({
	getUpload: vi.fn(({ hash }: { hash: string }) =>
		Promise.resolve({ url: `https://storage.example/${hash}`, headers: {} })
	),
	read: vi.fn((_hash: string): Promise<StoredFile | null> => Promise.resolve(null)),
	delete: vi.fn((_hash: string) => Promise.resolve()),
	clearCache: vi.fn((_hash: string) => Promise.resolve()),
});

const remove = <T>(rows: T[], isRemoved: (row: T) => boolean) => {
	const kept = rows.filter((row) => !isRemoved(row));
	const count = rows.length - kept.length;
	rows.splice(0, rows.length, ...kept);

	return { count };
};

const getInfo = ({ contentType, width, height, detection }: FileRow) => ({
	contentType,
	width,
	height,
	detection,
});

/** Only what the files API uses. */
const createTestPrisma = () => {
	const files: FileRow[] = [];
	const uses: UseRow[] = [];
	const clients: { clientId: string; name: string }[] = [];
	const lists: { clientId: string; finishedAt: Date }[] = [];
	const users = [{ id: 'viewer' }];
	const blocked: BlockRow[] = [];

	const findFile = (hash: string) => files.find((file) => file.hash === hash) ?? null;
	const findUse = ({ where: { hash_clientId } }: ByUse) =>
		uses.find(
			({ hash, clientId }) => hash === hash_clientId.hash && clientId === hash_clientId.clientId
		) ?? null;

	const isUsed = ({ hash }: FileRow) => uses.some((use) => use.hash === hash);

	const prisma = {
		oauthClient: {
			findMany: () =>
				Promise.resolve(
					clients.filter(
						({ clientId }) =>
							uses.some((use) => use.clientId === clientId) &&
							!lists.some((list) => list.clientId === clientId)
					)
				),
		},
		user: {
			findUnique: ({ where }: { where: { id: string } }) =>
				Promise.resolve(users.find(({ id }) => id === where.id) ?? null),
			findMany: ({ where }: { where: { id: { in: string[] } } }) =>
				Promise.resolve(users.filter(({ id }) => where.id.in.includes(id))),
		},
		file: {
			findFirst: ({ where, select }: ByHash & { select: { uses?: object } }) => {
				const file = findFile(where.hash);
				return Promise.resolve(
					file?.storedAt && !file.refusal
						? {
								...getInfo(file),
								...(select.uses && {
									size: file.size,
									uses: uses.filter(({ hash }) => hash === where.hash).slice(0, 1),
								}),
							}
						: null
				);
			},
			findMany: ({
				where,
			}: {
				where:
					{ createdAt: { lt: Date } } | { hash: { in: string[] } } | { unusedSince: { lte: Date } };
			}) =>
				Promise.resolve(
					files.filter((file) => {
						if ('hash' in where) {
							return where.hash.in.includes(file.hash) && file.storedAt && !file.refusal;
						}
						if ('unusedSince' in where) {
							const { unusedSince } = file;
							return unusedSince && unusedSince <= where.unusedSince.lte && !isUsed(file);
						}
						return !file.storedAt && file.createdAt < where.createdAt.lt;
					})
				),
			updateMany: ({ where, data }: ByUses & { data: object }) => {
				files
					.filter((file) =>
						'some' in where.uses
							? file.unusedSince && isUsed(file)
							: !file.unusedSince && file.storedAt && !isUsed(file)
					)
					.forEach((file) => Object.assign(file, data));
				return Promise.resolve();
			},
			upsert: ({
				where,
				create,
				update,
			}: ByHash & { create: Partial<FileRow> & { hash: string }; update: object }) => {
				const file = findFile(where.hash);
				if (file) {
					Object.assign(file, update);
				} else {
					files.push({ createdAt: new Date(), storedAt: null, ...create });
				}
				return Promise.resolve();
			},
			update: ({ where, data }: ByHash & { data: object }) => {
				const file = findFile(where.hash) as FileRow;
				Object.assign(file, data);
				return Promise.resolve(getInfo(file));
			},
			deleteMany: ({ where }: ByHash) =>
				Promise.resolve(
					remove(
						files,
						(file) =>
							file.hash === where.hash &&
							(where.uses ? !isUsed(file) : !('storedAt' in where) || !file.storedAt)
					)
				),
		},
		fileUse: {
			findFirst: ({ where }: ByHash) =>
				Promise.resolve(uses.find(({ hash, isNSFW }) => hash === where.hash && isNSFW) ?? null),
			findUnique: (args: ByUse) => {
				const use = findUse(args);
				if (!use) {
					return Promise.resolve(null);
				}
				const file = findFile(use.hash) as FileRow;
				const { storedAt, refusal } = file;
				return Promise.resolve({ file: { storedAt, refusal, ...getInfo(file) } });
			},
			upsert: ({ create, update, ...args }: ByUse & { create: UseRow; update: object }) => {
				const use = findUse(args);
				if (use) {
					Object.assign(use, update);
				} else {
					uses.push(create);
				}
				return Promise.resolve();
			},
			updateManyAndReturn: ({ where, data }: ByWiki & { data: Partial<UseRow> }) => {
				const found = uses.filter(
					({ hash, clientId }) => hash === where.hash && clientId === where.clientId
				);
				found.forEach((use) => Object.assign(use, data));
				return Promise.resolve(found.map(({ name, isNSFW }) => ({ name, isNSFW })));
			},
			count: ({ where }: { where: { clientId: string; listedAt: { gte: Date } } }) =>
				Promise.resolve(
					uses.filter(
						({ clientId, listedAt }) =>
							clientId === where.clientId && listedAt && listedAt >= where.listedAt.gte
					).length
				),
			deleteMany: ({ where }: ByWiki | ByAge) =>
				Promise.resolve(
					remove(uses, ({ hash, clientId, listedAt }) => {
						if ('hash' in where) {
							return (
								hash === where.hash &&
								(!where.clientId || clientId === where.clientId) &&
								!(where.file && findFile(hash)?.storedAt)
							);
						}
						const { lt } = where.listedAt;
						const storedAt = findFile(hash)?.storedAt;
						return Boolean(
							clientId === where.clientId && listedAt && listedAt < lt && storedAt && storedAt < lt
						);
					})
				),
		},
		fileList: {
			upsert: ({ create }: { create: { clientId: string; finishedAt: Date } }) => {
				remove(lists, ({ clientId }) => clientId === create.clientId);
				lists.push(create);
				return Promise.resolve();
			},
		},
		blockedFile: {
			findUnique: ({ where }: ByHash) =>
				Promise.resolve(blocked.find(({ hash }) => hash === where.hash) ?? null),
			findMany: ({ where }: { where: { hash: { in: string[] } } | { createdAt: { lt: Date } } }) =>
				Promise.resolve(
					blocked
						.filter(({ hash, createdAt, deletedAt }) =>
							'hash' in where
								? where.hash.in.includes(hash)
								: !deletedAt && createdAt < where.createdAt.lt
						)
						.map(({ hash, reason }) => ({ hash, reason }))
				),
			upsert: ({ create }: { create: BlockRow }) => {
				remove(blocked, ({ hash }) => hash === create.hash);
				blocked.push(create);
				return Promise.resolve();
			},
			updateMany: ({ where, data }: ByHash & { data: object }) => {
				blocked
					.filter(({ hash }) => hash === where.hash)
					.forEach((file) => Object.assign(file, data));
				return Promise.resolve();
			},
		},
		$transaction: (run: Promise<unknown>[] | ((tx: unknown) => Promise<unknown>)) =>
			Array.isArray(run) ? Promise.all(run) : run(prisma),
	};

	return { prisma, blocked, files, uses, lists, clients };
};

/** Import this in `vi.mock`, so that the test and the code use the same one. */
export const testFiles = { ...createTestPrisma(), storage: createTestStorage() };

/** What a wiki gets back. */
export const send = async (handler: RequestHandler, body: object, credentials: string | null) => {
	const request = new Request('https://kappa.wiki/api/files', {
		method: 'POST',
		headers: {
			'content-type': 'application/json',
			...(credentials && { authorization: `Basic ${btoa(credentials)}` }),
		},
		body: JSON.stringify(body),
	});

	try {
		const res = await handler({ request } as Parameters<RequestHandler>[0]);
		return { status: res.status, ...((await res.json()) as object) };
	} catch (err) {
		if (err instanceof Error) {
			throw err;
		}
		const { status, body } = err as { status: number; body: { message: string } };
		return { status, message: body.message };
	}
};
