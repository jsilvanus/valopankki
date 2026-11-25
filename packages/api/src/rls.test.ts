import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { PrismaClient } from '@prisma/client';
import { withTenant } from './db.js';

describe('PostgreSQL Row-Level Security (RLS) Tenant Isolation', () => {
  // Admin client (bypasses RLS to create test fixtures)
  const adminPrisma = new PrismaClient({
    datasources: { db: { url: 'postgresql://valopankki:valopankki@localhost:5433/valopankki' } },
  });

  // Application client (NOSUPERUSER, NOBYPASSRLS - production equivalent)
  const appPrisma = new PrismaClient({
    datasources: {
      db: { url: 'postgresql://valopankki_app:valopankki_app@localhost:5433/valopankki' },
    },
  });

  let orgAId: string;
  let orgBId: string;

  beforeAll(async () => {
    // Clean up test data
    const orgA = await adminPrisma.organization.create({
      data: {
        name: 'Riihimäen seurakunta Test',
        slug: `riihimaki-test-${Date.now()}`,
      },
    });
    orgAId = orgA.id;

    const orgB = await adminPrisma.organization.create({
      data: {
        name: 'Helsingin seurakunta Test',
        slug: `helsinki-test-${Date.now()}`,
      },
    });
    orgBId = orgB.id;
  });

  afterAll(async () => {
    if (orgAId) await adminPrisma.organization.delete({ where: { id: orgAId } }).catch(() => {});
    if (orgBId) await adminPrisma.organization.delete({ where: { id: orgBId } }).catch(() => {});
    await appPrisma.$disconnect();
    await adminPrisma.$disconnect();
  });

  it('allows tenant A to insert and read its own assets', async () => {
    const assetA = await withTenant(
      orgAId,
      async (tx) => {
        return await tx.asset.create({
          data: {
            orgId: orgAId,
            title: 'Riihimäki Logo SVG',
            format: 'svg',
            kind: 'logo',
            mimeType: 'image/svg+xml',
            s3OriginalKey: `${orgAId}/assets/logo.svg`,
            fileName: 'logo.svg',
            fileSizeBytes: BigInt(1024),
            isBrandAsset: true,
            status: 'published',
          },
        });
      },
      appPrisma,
    );

    expect(assetA.id).toBeDefined();

    // Read back in Org A context
    const assetsInA = await withTenant(
      orgAId,
      async (tx) => {
        return await tx.asset.findMany();
      },
      appPrisma,
    );

    expect(assetsInA.some((a) => a.id === assetA.id)).toBe(true);
  });

  it('prevents tenant B from reading tenant A assets (cross-tenant read isolation)', async () => {
    const assetsInB = await withTenant(
      orgBId,
      async (tx) => {
        return await tx.asset.findMany();
      },
      appPrisma,
    );

    expect(assetsInB.length).toBe(0);
  });

  it('fails closed when reading without any tenant context set', async () => {
    const assetsUncontexted = await appPrisma.asset.findMany();
    expect(assetsUncontexted.length).toBe(0);
  });

  it('prevents tenant B from inserting an asset into tenant A (cross-tenant write isolation)', async () => {
    await expect(
      withTenant(
        orgBId,
        async (tx) => {
          return await tx.asset.create({
            data: {
              orgId: orgAId, // Attempting to insert into Org A while operating under Org B context
              title: 'Malicious Cross-Tenant Asset',
              format: 'png',
              kind: 'graphic',
              mimeType: 'image/png',
              s3OriginalKey: `${orgAId}/assets/malicious.png`,
              fileName: 'malicious.png',
              fileSizeBytes: BigInt(2048),
            },
          });
        },
        appPrisma,
      ),
    ).rejects.toThrow();
  });
});
