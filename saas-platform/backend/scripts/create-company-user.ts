import { PrismaClient, UserRole } from '@prisma/client';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'crypto';

const prisma = new PrismaClient();

function readArg(name: string, fallback?: string) {
  const prefix = `--${name}=`;
  const found = process.argv.find((item) => item.startsWith(prefix));
  return found ? found.slice(prefix.length) : fallback;
}

function slugify(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

function createLicenseKey() {
  const part = () => randomBytes(3).toString('hex').toUpperCase();
  return `VINCONS-${part()}-${part()}-${part()}-${part()}`;
}

function hashLicense(key: string) {
  return createHash('sha256').update(key).digest('hex');
}

async function main() {
  const companyName = readArg('company');
  const email = readArg('email');
  const fullName = readArg('name') || 'Company Owner';
  const password = readArg('password');
  const role = readArg('role', 'COMPANY_OWNER') as UserRole;
  const seatLimit = Number(readArg('seats', '5'));
  const days = Number(readArg('days', '365'));
  const slug = readArg('slug', companyName ? slugify(companyName) : undefined);

  if (!companyName || !email || !password || !slug) {
    throw new Error(
      'Usage: npm run admin:create-company-user -- --company="Vincons" --email="admin@example.com" --password="StrongPass123" --name="Admin" --seats=10 --days=365',
    );
  }

  const licenseKey = createLicenseKey();
  const expiresAt = days > 0 ? new Date(Date.now() + days * 24 * 60 * 60 * 1000) : null;

  const result = await prisma.$transaction(async (tx) => {
    const company = await tx.company.upsert({
      where: { slug },
      create: { name: companyName, slug },
      update: { name: companyName, isActive: true },
    });

    const passwordHash = await argon2.hash(password);

    const user = await tx.user.upsert({
      where: { email },
      create: {
        companyId: company.id,
        email,
        fullName,
        passwordHash,
        role,
      },
      update: {
        companyId: company.id,
        fullName,
        passwordHash,
        role,
        isActive: true,
      },
    });

    const license = await tx.licenseKey.create({
      data: {
        companyId: company.id,
        keyHash: hashLicense(licenseKey),
        keyPrefix: licenseKey.split('-').slice(0, 2).join('-'),
        seatLimit,
        expiresAt,
        issuedTo: companyName,
      },
    });

    return { company, user, license };
  });

  console.log(JSON.stringify({
    ok: true,
    companyId: result.company.id,
    company: result.company.name,
    userId: result.user.id,
    email: result.user.email,
    role: result.user.role,
    licenseKey,
    licenseId: result.license.id,
    expiresAt,
  }, null, 2));
}

main()
  .catch((error) => {
    console.error(error.message || error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
