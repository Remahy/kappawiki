import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client.ts';
import { createAuth } from '../src/lib/auth/createAuth.ts';

const getEnv = (name: string) => {
	const value = process.env[name];
	if (!value) {
		throw new Error(`${name} is not set.`);
	}
	return value;
};

export const prisma = new PrismaClient({
	adapter: new PrismaPg({ connectionString: getEnv('DATABASE_URL') }),
});

export const auth = createAuth({
	origin: getEnv('ORIGIN'),
	secret: getEnv('BETTER_AUTH_SECRET'),
	twitchClientId: getEnv('TWITCH_CLIENT_ID'),
	twitchClientSecret: getEnv('TWITCH_CLIENT_SECRET'),
	prisma,
});
