import 'dotenv/config';
import { defineConfig } from 'prisma/config';

// Prisma 7: the datasource URL moved out of schema.prisma into this config.
// `prisma generate` (postinstall, CI build) must work without a database, so
// the datasource is only declared when DATABASE_URL is present.
const url = process.env.DATABASE_URL;

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: {
    path: 'prisma/migrations',
    seed: 'tsx src/lib/postgres-migration.ts',
  },
  ...(url ? { datasource: { url } } : {}),
});
