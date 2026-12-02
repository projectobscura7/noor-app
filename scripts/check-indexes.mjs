/**
 * Assert that indexes Prisma's schema language cannot express still exist.
 *
 * The partial/expression indexes in
 * `prisma/migrations/20261121090000_bookmark_collection_idempotency` are
 * hand-written: `prisma migrate dev` cannot see them and would propose a DROP
 * INDEX on the next schema change. Running this after `migrate deploy` in CI
 * turns that silent drift into a failed build.
 */
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const REQUIRED_INDEXES = [
  'Bookmark_user_ayah_collection_key',
  'Bookmark_anonymous_ayah_collection_key',
  'BookmarkCollection_user_name_key',
  'BookmarkCollection_anonymous_name_key',
  'Bookmark_collectionId_idx',
];

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error('DATABASE_URL is required for the index check.');
  process.exit(1);
}

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

try {
  const rows = await prisma.$queryRaw`
    SELECT indexname FROM pg_indexes WHERE schemaname = 'public'
  `;
  const present = new Set(rows.map((row) => row.indexname));
  const missing = REQUIRED_INDEXES.filter((name) => !present.has(name));

  if (missing.length > 0) {
    console.error(`Missing required indexes: ${missing.join(', ')}`);
    process.exitCode = 1;
  } else {
    console.log(`✅ ${REQUIRED_INDEXES.length} required indexes present`);
  }
} catch (error) {
  console.error('Index check failed:', error instanceof Error ? error.message : error);
  process.exitCode = 1;
} finally {
  await prisma.$disconnect().catch(() => {});
}
