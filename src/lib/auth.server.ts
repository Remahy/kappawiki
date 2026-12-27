import {
	BETTER_AUTH_SECRET,
	ORIGIN,
	TWITCH_CLIENT_ID,
	TWITCH_CLIENT_SECRET,
} from '$app/env/private';
import { createAuth } from './auth/createAuth.ts';
import prisma from './prisma.server.ts';

export const auth = createAuth({
	origin: ORIGIN,
	secret: BETTER_AUTH_SECRET,
	twitchClientId: TWITCH_CLIENT_ID,
	twitchClientSecret: TWITCH_CLIENT_SECRET,
	prisma,
});
