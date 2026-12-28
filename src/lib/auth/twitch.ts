import { APIError } from 'better-auth/api';
import type { GenericOAuthConfig } from 'better-auth/plugins';

const YEAR_IN_MS = 31_556_952_000;
const MIN_ACCOUNT_AGE_IN_MS = YEAR_IN_MS * 2;

type TwitchUser = {
	id: string;
	login: string;
	profile_image_url: string;
	created_at: string;
};

export type TwitchOptions = {
	clientId: string;
	clientSecret: string;
	errorURL: string;
	isWhitelisted: (twitchId: string) => Promise<boolean>;
};

const isTooNew = ({ created_at }: TwitchUser) =>
	Date.now() - new Date(created_at).getTime() < MIN_ACCOUNT_AGE_IN_MS;

export const twitch = ({ clientId, clientSecret, errorURL, isWhitelisted }: TwitchOptions) =>
	({
		providerId: 'twitch',
		clientId,
		clientSecret,
		// https://dev.twitch.tv/docs/authentication/getting-tokens-oauth/#authorization-code-grant-flow
		authorizationUrl: 'https://id.twitch.tv/oauth2/authorize?scope=',
		tokenUrl: 'https://id.twitch.tv/oauth2/token',
		overrideUserInfo: true,
		async getUserInfo({ accessToken }) {
			// https://dev.twitch.tv/docs/api/reference/users#get-users
			const res = await fetch('https://api.twitch.tv/helix/users', {
				headers: { Authorization: `Bearer ${accessToken}`, 'Client-Id': clientId },
			});
			const { data } = (await res.json()) as { data?: TwitchUser[] };
			const user = data?.[0];

			if (!user) {
				return null;
			}

			if (isTooNew(user) && !(await isWhitelisted(user.id))) {
				throw new APIError('FOUND', undefined, { location: `${errorURL}?error=account_too_new` });
			}

			return {
				id: user.id,
				name: user.login,
				image: user.profile_image_url,
				// Better Auth needs an email for each user, and we don't ask Twitch for one.
				email: `twitch-${user.id}@users.kappa.invalid`,
				emailVerified: false,
			};
		},
	}) satisfies GenericOAuthConfig;
