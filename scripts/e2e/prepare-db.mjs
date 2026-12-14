/**
 * Prepare the isolated E2E database: apply migrations, then upsert the seeded
 * verified user and clear that user's rows so every run starts from a known
 * state. Runs before the standalone server starts.
 *
 * Safety: refuses a non-local database so this can never wipe a staging or
 * production schema. CI's service container and the local Docker instance are
 * both localhost.
 */
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);

const EMAIL = process.env.E2E_USER_EMAIL || 'e2e@noor.test';
// Dedicated account for the 2FA spec so an interrupted enrollment can never
// lock the shared user out of the rest of the suite.
const TWO_FACTOR_EMAIL = process.env.E2E_2FA_USER_EMAIL || 'e2e-2fa@noor.test';
const PASSWORD = process.env.E2E_USER_PASSWORD || 'NoorE2E!2026';
const NAME = process.env.E2E_USER_NAME || 'E2E User';

const databaseUrl = process.env.E2E_DATABASE_URL || process.env.DATABASE_URL;
if (!databaseUrl) {
  console.error('[e2e-seed] DATABASE_URL/E2E_DATABASE_URL is not set');
  process.exit(1);
}

let host;
try {
  host = new URL(databaseUrl).hostname;
} catch {
  console.error('[e2e-seed] DATABASE_URL is not a valid URL');
  process.exit(1);
}
if (!['localhost', '127.0.0.1', '::1'].includes(host)) {
  console.error(`[e2e-seed] refusing to seed a non-local database host: ${host}`);
  process.exit(1);
}

/** Same format as src/lib/password.ts: scrypt$<saltHex>$<hashHex>. */
async function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = await scryptAsync(password, salt, 64, { N: 16384, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

console.log(`[e2e-seed] applying migrations to ${host}/${new URL(databaseUrl).pathname.slice(1)}`);
execFileSync(
  process.execPath,
  ['node_modules/prisma/build/index.js', 'migrate', 'deploy'],
  {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: databaseUrl },
  }
);

const require = createRequire(import.meta.url);
const { PrismaClient } = require('@prisma/client');
const { PrismaPg } = require('@prisma/adapter-pg');

const db = new PrismaClient({
  adapter: new PrismaPg({ connectionString: databaseUrl }),
});

try {
  const passwordHash = await hashPassword(PASSWORD);
  const user = await db.user.upsert({
    where: { email: EMAIL },
    create: {
      email: EMAIL,
      name: NAME,
      passwordHash,
      emailVerified: new Date(),
    },
    update: {
      name: NAME,
      passwordHash,
      emailVerified: new Date(),
      provider: null,
      providerAccountId: null,
      image: null,
      preferences: null,
      twoFactorEnabled: false,
      twoFactorSecret: null,
    },
  });
  const twoFactorUser = await db.user.upsert({
    where: { email: TWO_FACTOR_EMAIL },
    create: {
      email: TWO_FACTOR_EMAIL,
      name: 'E2E Two-Factor User',
      passwordHash,
      emailVerified: new Date(),
    },
    update: {
      name: 'E2E Two-Factor User',
      passwordHash,
      emailVerified: new Date(),
      provider: null,
      providerAccountId: null,
      image: null,
      preferences: null,
      twoFactorEnabled: false,
      twoFactorSecret: null,
    },
  });
  const userIds = [user.id, twoFactorUser.id];

  // Reset per-user state so bookmark/sync assertions start clean. Never delete
  // the User row itself: scheduled scripts and the session JWT stay stable.
  await db.$transaction([
    db.bookmark.deleteMany({ where: { userId: { in: userIds } } }),
    db.bookmarkCollection.deleteMany({ where: { userId: { in: userIds } } }),
    db.readingProgress.deleteMany({ where: { userId: { in: userIds } } }),
    db.lastRead.deleteMany({ where: { userId: { in: userIds } } }),
    db.prayerLog.deleteMany({ where: { userId: { in: userIds } } }),
    db.dhikrSession.deleteMany({ where: { userId: { in: userIds } } }),
    db.dhikrFavorite.deleteMany({ where: { userId: { in: userIds } } }),
    db.dhikrProgress.deleteMany({ where: { userId: { in: userIds } } }),
    // Dhikr is admin-managed now; clear admin-created rows and install the two
    // fixtures the public/admin specs edit (one audio/ar, one text/en, so the
    // type and language filters are observable). This is E2E-only data.
    db.dhikrContent.deleteMany({ where: { seedKey: null } }),
    db.dhikrContent.create({
      data: {
        id: 'e2e-dhikr-subhanallah',
        type: 'audio',
        title: 'SubhanAllah',
        language: 'ar',
        arabic: 'سُبْحَانَ اللَّهِ',
        transliteration: 'SubhanAllah',
        translation: 'Glory be to Allah',
        source: 'E2E fixture',
        mediaUrl: '/audio/dhikr/subhanallah.mp3',
        mimeType: 'audio/mpeg',
        searchText: 'subhanallah سبحان الله glory be to allah e2e fixture',
        published: true,
        sortOrder: 0,
      },
    }),
    db.dhikrContent.create({
      data: {
        id: 'e2e-dhikr-test-dua',
        type: 'text',
        title: 'Test Dua',
        language: 'en',
        arabic: 'دُعَاء',
        transliteration: 'Dua',
        translation: 'Test supplication',
        source: 'E2E fixture',
        body: 'This is a test dua used by the end-to-end filter specs.',
        searchText: 'test dua دعاء supplication e2e fixture',
        featured: true,
        featuredOrder: 0,
        published: true,
        sortOrder: 1,
      },
    }),
    // E2E-created collections are global; keep the categories seeded by the
    // migrations (stable `seed-cat-*` ids) and clear everything the specs made.
    db.dhikrCollection.deleteMany({
      where: { NOT: { id: { startsWith: 'seed-cat-' } } },
    }),
    // The library is DB-only now. Install 26 deterministic books so search,
    // facets, sorting and pagination are all observable. E2E-only data.
    db.ebook.deleteMany({}),
    ...Array.from({ length: 26 }, (_, index) => {
      const n = index + 1;
      const title = `E2E Book ${String(n).padStart(2, '0')}`;
      return db.ebook.create({
        data: {
          id: `e2e-book-${String(n).padStart(2, '0')}`,
          title,
          author: 'E2E Author',
          description: `E2E library fixture ${n}`,
          content: n === 2 ? null : `<p>E2E content for book ${n}.</p>`,
          category: n <= 10 ? 'E2E Hadith' : n <= 18 ? 'E2E Seerah' : 'E2E Fiqh',
          language: n <= 13 ? 'en' : n <= 21 ? 'Azeri' : 'ka',
          pages: n * 10,
          fileName:
            n === 2
              ? '1785496156383_tovhid_ve_eqide_mecmuesi.pdf'
              : `e2e-book-${n}.html`,
          fileUrl:
            n === 2
              ? '/books/1785496156383_tovhid_ve_eqide_mecmuesi.pdf'
              : '',
          fileSize: n === 2 ? 3197059 : 0,
          mimeType: n === 2 ? 'application/pdf' : 'text/html',
          featured: n === 1 || n === 5 || n === 9,
          downloads: 27 - n,
          source: 'user',
          createdAt: new Date(Date.now() - (27 - n) * 86_400_000),
        },
      });
    }),
    db.userSession.deleteMany({ where: { userId: { in: userIds } } }),
    db.emailVerificationToken.deleteMany({ where: { userId: { in: userIds } } }),
    db.passwordResetToken.deleteMany({ where: { userId: { in: userIds } } }),
  ]);

  console.log(`[e2e-seed] ready: ${EMAIL}, ${TWO_FACTOR_EMAIL} (verified, password reset)`);
} finally {
  await db.$disconnect();
}
