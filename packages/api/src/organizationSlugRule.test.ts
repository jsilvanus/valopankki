import { describe, it, expect, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';

// Issue 26, point 4: the database refuses an organization slug that is not lower case.
const adminPrisma = new PrismaClient({
  datasources: { db: { url: 'postgresql://valopankki:valopankki@localhost:5433/valopankki' } },
});
const appPrisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://valopankki_app:valopankki_app@localhost:5433/valopankki' },
  },
});

afterAll(async () => {
  await adminPrisma.organization.deleteMany({ where: { slug: { startsWith: 'slugrule-' } } });
  await appPrisma.$disconnect();
  await adminPrisma.$disconnect();
});

describe('Organization slug is stored in lower case', () => {
  it('refuses an upper-case slug in the database', async () => {
    await expect(
      adminPrisma.organization.create({
        data: { id: randomUUID(), name: 'Upper', slug: 'slugrule-Upper' },
      }),
    ).rejects.toThrow();
  });

  it('accepts a lower-case slug', async () => {
    const org = await adminPrisma.organization.create({
      data: { name: 'Lower', slug: `slugrule-lower-${Date.now()}` },
    });
    expect(org.slug.startsWith('slugrule-lower-')).toBe(true);
  });
});
