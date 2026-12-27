import 'dotenv/config';
import { defineConfig } from 'prisma/config';

export default defineConfig({
	schema: 'prisma/schema.prisma',
	migrations: {
		path: 'prisma/migrations',
	},
	datasource: {
		// `prisma generate` also runs where there is no database.
		url: process.env.DATABASE_URL ?? '',
	},
});
