import { PrismaClient } from '@prisma/client';
import { verifyPassword } from './src/lib/password';

const prisma = new PrismaClient();

async function main() {
  const user = await prisma.user.findUnique({
    where: { email: 'patraajdari@gmail.com' },
    select: { email: true, emailVerified: true, passwordHash: true, name: true }
  });
  
  console.log('User:', user?.email);
  console.log('Email verified:', user?.emailVerified);
  console.log('Has hash:', !!user?.passwordHash);
  
  // Test exact strings
  const passwords = ['TestPass123', 'TestPass123 ', ' TestPass123', 'testpass123'];
  
  for (const pwd of passwords) {
    const result = verifyPassword(pwd, user?.passwordHash || '');
    console.log(`verifyPassword("${pwd}"):`, result, 'length:', pwd.length);
  }
  
  // Check hash directly
  console.log('\nHash:', user?.passwordHash?.substring(0, 50));
}

main().finally(() => prisma.$disconnect());