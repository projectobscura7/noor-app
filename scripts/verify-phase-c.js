/**
 * Phase C verification — DB-level counts (docs/BACKEND-AUDIT.md §10, §11).
 * Loads .env manually (Prisma Client doesn't read it on its own) then reports
 * seeded row counts. Usage: node scripts/verify-phase-c.js
 */
const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*)$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, '');
    }
  }
}

const { PrismaClient } = require('@prisma/client');
const db = new PrismaClient();

(async () => {
  try {
    const [editions, translationEditions, tafsirEditions, verses, curated, ebooks, users] =
      await Promise.all([
        db.edition.count(),
        db.edition.count({ where: { kind: 'translation' } }),
        db.edition.count({ where: { kind: 'tafsir' } }),
        db.verseOfTheDay.count(),
        db.ebook.count({ where: { source: 'curated' } }),
        db.ebook.count(),
        db.user.count(),
      ]);

    console.log(
      JSON.stringify(
        { editions, translationEditions, tafsirEditions, verses, curated, ebooks, users },
        null,
        2
      )
    );
  } catch (error) {
    console.error('verify-phase-c failed:', error.message);
    process.exitCode = 1;
  } finally {
    await db.$disconnect();
  }
})();
