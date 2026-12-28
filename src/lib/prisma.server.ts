import { PrismaPg } from '@prisma/adapter-pg';
import { DATABASE_URL } from '$app/env/private';
import { PrismaClient } from '../generated/prisma/client.ts';

// https://www.prisma.io/docs/orm/overview/databases/postgresql#using-driver-adapters
const adapter = new PrismaPg({ connectionString: DATABASE_URL });

export default new PrismaClient({ adapter });
