/**
 * PostgreSQL Migration Helpers
 *
 * Run these when you have a PostgreSQL URL (Neon, Supabase, etc.):
 * 1. Set DATABASE_URL in .env to your PostgreSQL connection string
 * 2. Run: npx prisma migrate deploy
 * 3. Run: npx prisma db seed (if you add a seed script)
 */

import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

// Prisma 7 requires a driver adapter at runtime.
const prisma = new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DATABASE_URL || 'postgresql://invalid:invalid@127.0.0.1:1/noor',
  }),
});

/**
 * Verify PostgreSQL connection
 */
export async function verifyPostgresConnection(): Promise<boolean> {
  try {
    await prisma.$connect();
    await prisma.$queryRaw`SELECT 1`;
    console.log('[migration] PostgreSQL connection successful');
    return true;
  } catch (error) {
    console.error('[migration] PostgreSQL connection failed:', error);
    return false;
  }
}

/**
 * Check if database needs migration
 */
export async function checkMigrationStatus(): Promise<{ needsMigration: boolean; pendingMigrations: number }> {
  try {
    // This would check the _prisma_migrations table
    const migrations = await prisma.$queryRaw`
      SELECT COUNT(*) as count FROM "_prisma_migrations" WHERE finished_at IS NULL
    `;
    const pending = Number((migrations as any[])[0]?.count || 0);
    return { needsMigration: pending > 0, pendingMigrations: pending };
  } catch {
    return { needsMigration: false, pendingMigrations: 0 };
  }
}

/**
 * Run pending migrations
 */
export async function runMigrations(): Promise<boolean> {
  try {
    // In production, use: npx prisma migrate deploy
    // This is a programmatic alternative for CI/CD
    const { execSync } = require('child_process');
    execSync('npx prisma migrate deploy', { stdio: 'inherit' });
    console.log('[migration] Migrations deployed successfully');
    return true;
  } catch (error) {
    console.error('[migration] Migration failed:', error);
    return false;
  }
}

/**
 * Generate Prisma client after migration
 */
export async function generateClient(): Promise<boolean> {
  try {
    const { execSync } = require('child_process');
    execSync('npx prisma generate', { stdio: 'inherit' });
    console.log('[migration] Prisma client generated');
    return true;
  } catch (error) {
    console.error('[migration] Client generation failed:', error);
    return false;
  }
}

/**
 * Seed database with initial data
 */
export async function seedDatabase(): Promise<void> {
  try {
    // Import seed functions
    const { ensureCuratedEbooks, ensureEditions, ensureVersePool, ensurePrayerMethods, ensureReciters, ensureTajweedRules, ensureIslamicEvents } = await import('./seed-helpers');
    
    console.log('[seed] Starting database seeding...');
    
    await ensureCuratedEbooks();
    console.log('[seed] Curated ebooks seeded');
    
    await ensureEditions();
    console.log('[seed] Editions seeded');
    
    await ensureVersePool();
    console.log('[seed] Verse pool seeded');
    
    await ensurePrayerMethods();
    console.log('[seed] Prayer methods seeded');
    
    await ensureReciters();
    console.log('[seed] Reciters seeded');
    
    await ensureTajweedRules();
    console.log('[seed] Tajweed rules seeded');
    
    await ensureIslamicEvents();
    console.log('[seed] Islamic events seeded');
    
    console.log('[seed] Database seeding completed');
  } catch (error) {
    console.error('[seed] Seeding failed:', error);
  }
}

/**
 * Full migration pipeline
 */
export async function runFullMigration(): Promise<boolean> {
  console.log('[migration] Starting full migration pipeline...');
  
  // 1. Verify connection
  const connected = await verifyPostgresConnection();
  if (!connected) {
    console.error('[migration] Cannot connect to PostgreSQL');
    return false;
  }
  
  // 2. Check migration status
  const status = await checkMigrationStatus();
  if (status.needsMigration) {
    console.log(`[migration] ${status.pendingMigrations} pending migrations found`);
  }
  
  // 3. Generate Prisma client
  await generateClient();
  
  // 4. Run migrations
  const migrated = await runMigrations();
  if (!migrated) {
    return false;
  }
  
  // 5. Regenerate client after migration
  await generateClient();
  
  // 6. Seed database
  await seedDatabase();
  
  console.log('[migration] Full migration pipeline completed successfully');
  return true;
}

// CLI runner
if (require.main === module) {
  runFullMigration()
    .then(success => process.exit(success ? 0 : 1))
    .catch(err => {
      console.error('[migration] Fatal error:', err);
      process.exit(1);
    });
}