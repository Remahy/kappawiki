import type { BetterAuthPlugin } from 'better-auth';

/** Add ban dates, and show who banned you. */
export const banRecord = () =>
	({
		id: 'ban-record',
		schema: {
			user: {
				fields: {
					bannedAt: { type: 'date', required: false, input: false },
					bannedById: {
						type: 'string',
						required: false,
						input: false,
						references: { model: 'user', field: 'id', onDelete: 'set null' },
					},
				},
			},
		},
		init: () => ({
			options: {
				databaseHooks: {
					user: {
						update: {
							before: ({ banned }: Record<string, unknown>, ctx) => {
								if (banned === undefined) {
									return Promise.resolve();
								}

								return Promise.resolve({
									data: {
										bannedAt: banned ? new Date() : null,
										bannedById: (banned && ctx?.context.session?.user.id) || null,
									},
								});
							},
						},
					},
				},
			},
		}),
	}) satisfies BetterAuthPlugin;
