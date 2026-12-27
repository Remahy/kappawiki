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
	DATABASE_URL: { schema, description: 'Connection string of the Postgres database.' },
});
