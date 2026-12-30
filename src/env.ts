import { building } from '$app/env';
import { defineEnvVars } from '@sveltejs/kit/env';

// The image is built without the secrets. The real values are read when the app starts.
const BUILD_VALUE = 'http://localhost/only-used-while-building';

const schema = (value?: string) => {
	if (building) {
		return BUILD_VALUE;
	}
	if (!value) {
		throw new Error('Value is missing.');
	}
	return value;
};

const optional = (value?: string) => value || undefined;

export const variables = defineEnvVars({
	ORIGIN: { schema, description: 'Public address of this site.' },
	SITE_NAME: { schema, public: true, description: 'Name of this site.' },
	DATABASE_URL: { schema, description: 'Connection string of the Postgres database.' },
	BETTER_AUTH_SECRET: { schema, description: 'Signs the login cookies.' },
	TWITCH_CLIENT_ID: { schema, description: 'From https://dev.twitch.tv/console.' },
	TWITCH_CLIENT_SECRET: { schema, description: 'From https://dev.twitch.tv/console.' },
	CLOUDFLARE_R2_ENDPOINT: {
		schema: optional,
		description: 'Address of the file storage. Without it there are no files.',
	},
	CLOUDFLARE_R2_ACCESS_KEY_ID: { schema: optional, description: 'Key for the file storage.' },
	CLOUDFLARE_R2_SECRET_ACCESS_KEY: {
		schema: optional,
		description: 'Secret for the file storage.',
	},
	CLOUDFLARE_R2_BUCKET_NAME: { schema: optional, description: 'Bucket in the file storage.' },
	CLOUDFLARE_API_TOKEN: {
		schema: optional,
		description: 'Clears deleted files from the cache. Only needs the Cache Purge permission.',
	},
	CLOUDFLARE_ZONE_ID: { schema: optional, description: 'Zone of STATIC_DOMAIN.' },
	STATIC_DOMAIN: {
		schema: optional,
		public: true,
		description: 'Public address of the files. Without it there are no pages about them.',
	},
	CLOUDFLARE_IMAGES: {
		schema: (value?: string) => value !== 'false',
		public: true,
		description: 'Whether Cloudflare makes the thumbnails. Set to false for a local S3 mock.',
	},
});
