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

type FileRow = { hash: string; createdAt: Date; storedAt: Date | null } & Record<string, unknown>;
type UseRow = { hash: string; clientId: string; isNSFW: boolean } & Record<string, unknown>;
type ByHash = { where: { hash: string } };
type ByWiki = { where: { hash: string; clientId?: string } };
type ByUse = { where: { hash_clientId: { hash: string; clientId: string } } };

const createTestStorage = () => ({
	getUpload: vi.fn(({ hash }: { hash: string }) =>
		Promise.resolve({ url: `https://storage.example/${hash}`, headers: {} })
	),
	read: vi.fn((_hash: string): Promise<StoredFile | null> => Promise.resolve(null)),
	delete: vi.fn((_hash: string) => Promise.resolve()),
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
	const users = [{ id: 'viewer' }];

	const findFile = (hash: string) => files.find((file) => file.hash === hash) ?? null;
	const findUse = ({ where: { hash_clientId } }: ByUse) =>
		uses.find(
			({ hash, clientId }) => hash === hash_clientId.hash && clientId === hash_clientId.clientId
		) ?? null;

	const prisma = {
		user: {
			findUnique: ({ where }: { where: { id: string } }) =>
				Promise.resolve(users.find(({ id }) => id === where.id) ?? null),
		},
		file: {
			findFirst: ({ where, select }: ByHash & { select: { uses?: object } }) => {
				const file = findFile(where.hash);
				return Promise.resolve(
					file?.storedAt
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
			findMany: ({ where }: { where: { createdAt: { lt: Date } } }) =>
				Promise.resolve(
					files.filter(({ storedAt, createdAt }) => !storedAt && createdAt < where.createdAt.lt)
				),
			upsert: ({ where, create, update }: ByHash & { create: FileRow; update: object }) => {
				const file = findFile(where.hash);
				if (file) {
					Object.assign(file, update);
				} else {
					files.push({ ...create, createdAt: new Date(), storedAt: null });
				}
				return Promise.resolve();
			},
			update: ({ where, data }: ByHash & { data: object }) => {
				const file = findFile(where.hash) as FileRow;
				Object.assign(file, data);
				return Promise.resolve(getInfo(file));
			},
			deleteMany: ({ where }: ByHash) =>
				Promise.resolve(remove(files, ({ hash, storedAt }) => hash === where.hash && !storedAt)),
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
				return Promise.resolve({ file: { storedAt: file.storedAt, ...getInfo(file) } });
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
			deleteMany: ({ where }: ByWiki) =>
				Promise.resolve(
					remove(
						uses,
						({ hash, clientId }) =>
							hash === where.hash && (!where.clientId || clientId === where.clientId)
					)
				),
		},
		$transaction: (run: Promise<unknown>[] | ((tx: unknown) => Promise<unknown>)) =>
			Array.isArray(run) ? Promise.all(run) : run(prisma),
	};

	return { prisma, files, uses };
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
