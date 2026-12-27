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

export const variables = defineEnvVars({
	ORIGIN: { schema, description: 'Public address of this site.' },
	DATABASE_URL: { schema, description: 'Connection string of the Postgres database.' },
	BETTER_AUTH_SECRET: { schema, description: 'Signs the login cookies.' },
	TWITCH_CLIENT_ID: { schema, description: 'From https://dev.twitch.tv/console.' },
	TWITCH_CLIENT_SECRET: { schema, description: 'From https://dev.twitch.tv/console.' },
});
