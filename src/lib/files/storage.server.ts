import {
	CLOUDFLARE_API_TOKEN,
	CLOUDFLARE_R2_ACCESS_KEY_ID,
	CLOUDFLARE_R2_BUCKET_NAME,
	CLOUDFLARE_R2_ENDPOINT,
	CLOUDFLARE_R2_SECRET_ACCESS_KEY,
	CLOUDFLARE_ZONE_ID,
} from '$app/env/private';
import { STATIC_DOMAIN } from '$app/env/public';
import prisma from '#lib/prisma.server.ts';
import { clearCache } from './clearCache.ts';
import { getFileURL } from './fileURL.ts';
import { createStorage } from './storage.ts';

const clearFile = async (hash: string) => {
	if (!STATIC_DOMAIN || !CLOUDFLARE_API_TOKEN || !CLOUDFLARE_ZONE_ID) {
		return;
	}

	const wikis = await prisma.oauthClient.findMany({ select: { uri: true } });

	await clearCache(
		{ apiToken: CLOUDFLARE_API_TOKEN, zoneId: CLOUDFLARE_ZONE_ID },
		getFileURL(hash),
		wikis.flatMap(({ uri }) => (uri ? new URL(uri).origin : []))
	);
};

/** Null if file storage isn't set up. */
export const storage =
	CLOUDFLARE_R2_ENDPOINT &&
	CLOUDFLARE_R2_ACCESS_KEY_ID &&
	CLOUDFLARE_R2_SECRET_ACCESS_KEY &&
	CLOUDFLARE_R2_BUCKET_NAME
		? createStorage({
				endpoint: CLOUDFLARE_R2_ENDPOINT,
				accessKeyId: CLOUDFLARE_R2_ACCESS_KEY_ID,
				secretAccessKey: CLOUDFLARE_R2_SECRET_ACCESS_KEY,
				bucket: CLOUDFLARE_R2_BUCKET_NAME,
				clearCache: clearFile,
			})
		: null;
