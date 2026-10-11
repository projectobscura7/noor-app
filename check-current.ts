import { PrismaClient } from '@prisma/client';
import { verifyPassword } from './src/lib/password';

const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.findUnique({
    where: { email: 'patraajdari@gmail.com' },
    select: { email: true, emailVerified: true, passwordHash: true, name: true }
  });
  
  console.log('Current user state:');
  console.log('  Email:', user?.email);
  console.log('  Email verified:', user?.emailVerified);
  console.log('  Has password hash:', !!user?.passwordHash);
  
  // Test the exact password
  const testPassword = 'TestPass123';
  const result = verifyPassword(testPassword, user?.passwordHash || '');
  console.log(`\nverifyPassword("${testPassword}", hash):`, result);
  
  // Also check what the form might be sending
  console.log('\nPassword length:', testPassword.length);
  console.log('Password bytes:', Buffer.from(testPassword).toString('hex'));
}

main().finally(() => prisma.$disconnect());