import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL || 'admin@krikbuzz.com';
  const adminPassword = process.env.ADMIN_PASSWORD || 'krikbuzz-admin-dev';

  // Upsert admin user
  const passwordHash = await bcrypt.hash(adminPassword, 12);
  await prisma.user.upsert({
    where: { email: adminEmail },
    update: {},
    create: {
      email: adminEmail,
      passwordHash,
      name: 'Admin',
      role: 'admin',
    },
  });
  console.log(`Admin user ensured: ${adminEmail}`);

  // Upsert demo match
  await prisma.match.upsert({
    where: { id: 'demo' },
    update: {},
    create: {
      id: 'demo',
      name: 'India vs Australia',
      status: 'LIVE',
      teamA: 'India',
      teamB: 'Australia',
      currentInnings: 1,
      currentOver: 0,
      currentScore: 0,
      currentWickets: 0,
      legalBallsCount: 0,
    },
  });
  console.log('Demo match ensured: demo');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
