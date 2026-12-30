import {
	CLOUDFLARE_R2_ACCESS_KEY_ID,
	CLOUDFLARE_R2_BUCKET_NAME,
	CLOUDFLARE_R2_ENDPOINT,
	CLOUDFLARE_R2_SECRET_ACCESS_KEY,
} from '$app/env/private';
import { createStorage } from './storage.ts';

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
			})
		: null;
