import { describe, it, expect, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { findOrganizationForParish } from './auth.js';
import { withTenant } from './db.js';

// Application client (NOSUPERUSER, NOBYPASSRLS - production equivalent). The MCP connector and the
// notification dispatcher must find organizations through it.
const adminPrisma = new PrismaClient({
  datasources: { db: { url: 'postgresql://valopankki:valopankki@localhost:5433/valopankki' } },
});
const appPrisma = new PrismaClient({
  datasources: {
    db: { url: 'postgresql://valopankki_app:valopankki_app@localhost:5433/valopankki' },
  },
});

const stamp = Date.now();
const slug = `mcp-tenant-${stamp}`;

afterAll(async () => {
  await adminPrisma.organization.deleteMany({ where: { slug: { startsWith: 'mcp-tenant-' } } });
  await appPrisma.$disconnect();
  await adminPrisma.$disconnect();
});

describe('Organization lookup for the MCP connector under RLS', () => {
  it('finds an existing parish and returns the same one, as the application role', async () => {
    await adminPrisma.organization.create({ data: { name: 'Lookup', slug } });
    const first = await findOrganizationForParish(slug, appPrisma);
    expect(first?.slug).toBe(slug);

    const second = await findOrganizationForParish(slug, appPrisma);
    expect(second?.id).toBe(first?.id);
  });

  it('refuses a slug that does not match the parish pattern, and creates nothing', async () => {
    const bad = `Bad Slug ${stamp}`;
    expect(await findOrganizationForParish(bad, appPrisma)).toBeNull();
    expect(await adminPrisma.organization.findUnique({ where: { slug: bad } })).toBeNull();
  });
});

describe('Organization lookup for the notification dispatcher under RLS', () => {
  it('finds the organization by id under its own tenant context', async () => {
    const org = await adminPrisma.organization.create({
      data: { name: 'Dispatch', slug: `mcp-tenant-disp-${stamp}` },
    });
    const found = await withTenant(
      org.id,
      (tx) => tx.organization.findUnique({ where: { id: org.id } }),
      appPrisma,
    );
    expect(found?.slug).toBe(`mcp-tenant-disp-${stamp}`);
  });

  it('without a tenant context the application role sees no organization', async () => {
    const org = await adminPrisma.organization.create({
      data: { name: 'NoCtx', slug: `mcp-tenant-noctx-${stamp}` },
    });
    const bare = await appPrisma.organization.findUnique({ where: { id: org.id } });
    expect(bare).toBeNull();
  });
});
