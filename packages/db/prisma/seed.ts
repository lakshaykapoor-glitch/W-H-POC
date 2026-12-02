/**
 * Development seed: one organisation and one local developer user.
 * Uses no W&H data. Refuses to run when NODE_ENV=production.
 */
import { existsSync } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { newId } from '../src/ids';

if (existsSync('.env')) process.loadEnvFile('.env');

const DEV_TENANT_ID = process.env.DEV_TENANT_ID ?? '00000000-0000-0000-0000-000000000001';
const DEV_USER_OID = process.env.DEV_USER_OID ?? '00000000-0000-0000-0000-000000000002';

async function main(): Promise<void> {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Refusing to seed development data in production.');
  }
  const prisma = new PrismaClient();
  try {
    const org = await prisma.organization.upsert({
      where: { entraTenantId: DEV_TENANT_ID },
      update: {},
      create: {
        id: newId('organization'),
        name: 'Local development organisation',
        entraTenantId: DEV_TENANT_ID,
        settings: { overridesAllowed: false, defaultLocale: 'en-GB' },
      },
    });
    await prisma.appUser.upsert({
      where: { entraObjectId: DEV_USER_OID },
      update: {},
      create: {
        id: newId('user'),
        organizationId: org.id,
        entraObjectId: DEV_USER_OID,
        email: 'dev.user@example.com',
        displayName: 'Local Developer',
        platformRoles: ['SalesRep', 'TemplateAdmin', 'SystemAdmin'],
        preferences: { locale: 'en-GB' },
      },
    });
    console.warn(`Seeded organisation ${org.id} for tenant ${DEV_TENANT_ID}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
