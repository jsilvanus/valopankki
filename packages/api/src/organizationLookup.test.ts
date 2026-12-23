import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { withOrganizationSlug } from './db.js';

// Application client (NOSUPERUSER, NOBYPASSRLS - production equivalent), as in rls.test.ts.
describe('Organization lookup by parish slug under RLS', () => {
  const adminPrisma = new PrismaClient({
    datasources: { db: { url: 'postgresql://valopankki:valopankki@localhost:5433/valopankki' } },
  });
  const appPrisma = new PrismaClient({
    datasources: {
      db: { url: 'postgresql://valopankki_app:valopankki_app@localhost:5433/valopankki' },
    },
  });

  const stamp = Date.now();
  const slugA = `lookup-a-${stamp}`;
  const slugB = `lookup-b-${stamp}`;

  beforeAll(async () => {
    await adminPrisma.organization.create({ data: { name: 'A', slug: slugA } });
  });

  afterAll(async () => {
    await adminPrisma.organization.deleteMany({ where: { slug: { in: [slugA, slugB] } } });
    await appPrisma.$disconnect();
    await adminPrisma.$disconnect();
  });

  it('finds the organization named by the slug, and no other', async () => {
    const found = await withOrganizationSlug(
      slugA,
      (tx) => tx.organization.findUnique({ where: { slug: slugA } }),
      appPrisma,
    );
    expect(found?.slug).toBe(slugA);

    const others = await withOrganizationSlug(
      slugB,
      (tx) => tx.organization.findMany({ where: { slug: { startsWith: 'lookup-' } } }),
      appPrisma,
    );
    expect(others.map((o) => o.slug)).not.toContain(slugA);
  });

  it('creates a new organization only under the id it sets as tenant context', async () => {
    const id = randomUUID();
    const created = await withOrganizationSlug(
      slugB,
      async (tx) => {
        await tx.$executeRawUnsafe(`SELECT set_config('app.current_org_id', $1, true)`, id);
        return tx.organization.create({ data: { id, slug: slugB, name: 'B' } });
      },
      appPrisma,
    );
    expect(created.id).toBe(id);
  });

  it('refuses a row under a different tenant id', async () => {
    await expect(
      withOrganizationSlug(
        `lookup-c-${stamp}`,
        async (tx) => {
          await tx.$executeRawUnsafe(
            `SELECT set_config('app.current_org_id', $1, true)`,
            randomUUID(),
          );
          return tx.organization.create({
            data: { slug: `lookup-c-${stamp}`, name: 'C', id: randomUUID() },
          });
        },
        appPrisma,
      ),
    ).rejects.toThrow();
  });
});

describe('Tenant context does not outlive its transaction', () => {
  const appPrisma = new PrismaClient({
    datasources: {
      db: { url: 'postgresql://valopankki_app:valopankki_app@localhost:5433/valopankki' },
    },
  });
  afterAll(async () => {
    await appPrisma.$disconnect();
  });

  it('the slug context is gone for the next query on the same connection', async () => {
    const slug = `lookup-leak-${Date.now()}`;
    const admin = new PrismaClient({
      datasources: { db: { url: 'postgresql://valopankki:valopankki@localhost:5433/valopankki' } },
    });
    await admin.organization.create({ data: { name: 'L', slug } });
    try {
      const inside = await withOrganizationSlug(
        slug,
        (tx) => tx.organization.findUnique({ where: { slug } }),
        appPrisma,
      );
      expect(inside?.slug).toBe(slug);
      // Outside the transaction, with the pool free to reuse the same connection, nothing is visible.
      const outside = await appPrisma.organization.findMany({ where: { slug } });
      expect(outside).toEqual([]);
    } finally {
      await admin.organization.deleteMany({ where: { slug } });
      await admin.$disconnect();
    }
  });
});
