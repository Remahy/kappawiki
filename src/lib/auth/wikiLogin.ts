import type { OAuthOptions, Scope } from '@better-auth/oauth-provider';

const DAY_IN_SECONDS = 60 * 60 * 24;

export const TWITCH_ID_CLAIM = 'https://kappa.wiki/twitch_id';

type Options = {
	isLocal: boolean;
	getTwitchId: (userId: string) => Promise<string | undefined>;
};

export const getWikiLoginOptions = ({ isLocal, getTwitchId }: Options): OAuthOptions<Scope[]> => ({
	loginPage: '/login',
	// Never shown, because every wiki is registered with `skip_consent`.
	consentPage: '/',
	scopes: ['openid', 'profile'],
	// Wikis ask if a login is still good with this token, so it lasts as long as their sessions.
	accessTokenExpiresIn: 30 * DAY_IN_SECONDS,
	// Only for trying out a wiki on your own computer, see `scripts/registerLocalWiki.ts`.
	allowInsecureRedirectUri: ({ hostname }) => isLocal && hostname === 'localhost',
	clientPrivileges: ({ user }) => user?.role === 'admin',
	// Without this, wikis belong to an admin and disappear with their account.
	clientReference: () => 'kappa.wiki',
	customIdTokenClaims: async ({ user }) => ({
		name: user.name,
		picture: user.image,
		[TWITCH_ID_CLAIM]: await getTwitchId(user.id),
	}),
});
