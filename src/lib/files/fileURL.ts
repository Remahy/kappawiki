import { CLOUDFLARE_IMAGES, STATIC_DOMAIN } from '$app/env/public';

export const getFileURL = (hash: string) => `${STATIC_DOMAIN}/${hash}`;

// https://developers.cloudflare.com/images/transform-images/transform-via-url/
export const getThumbnailURL = (hash: string) =>
	CLOUDFLARE_IMAGES ? `${STATIC_DOMAIN}/cdn-cgi/image/w=240,q=low/${hash}` : getFileURL(hash);
