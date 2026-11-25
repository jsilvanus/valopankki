import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { prisma } from './db.js';

describe('Superuser & Tenant Control API', () => {
  let app: FastifyInstance;
  let testOrgSlug: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
    testOrgSlug = `superuser-test-${Date.now()}`;
  });

  afterAll(async () => {
    await prisma.organization.deleteMany({
      where: { slug: { startsWith: 'superuser-test' } },
    });
    await app.close();
  });

  it('rejects unauthenticated requests to /api/v1/admin/tenants with 401', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/tenants',
    });

    expect(res.statusCode).toBe(401);
  });

  it('rejects regular viewer/editor users without superuser privilege with 403', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/tenants',
      headers: {
        authorization: 'Bearer mock:regular-user:riihimaki:parish/riihimaki/valopankki-all-editor',
      },
    });

    expect(res.statusCode).toBe(403);
    const body = res.json();
    expect(body.code).toBe('SUPERUSER_REQUIRED');
  });

  it('allows superusers (valopankki-superuser) to list all organizations and stats', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/tenants',
      headers: {
        authorization:
          'Bearer mock:super-admin:admin@riihimaenseurakunta.fi:Super Admin:valopankki-superuser',
      },
    });

    expect(res.statusCode).toBe(200);
    const tenants = res.json();
    expect(Array.isArray(tenants)).toBe(true);
    expect(tenants.length).toBeGreaterThan(0);
    expect(tenants[0]).toHaveProperty('slug');
    expect(tenants[0]).toHaveProperty('assetCount');
  });

  it('allows superuser to provision a new parish organization tenant', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/admin/tenants',
      headers: {
        authorization:
          'Bearer mock:super-admin:admin@riihimaenseurakunta.fi:Super Admin:valopankki-superuser',
      },
      payload: {
        name: 'Hyvinkään testiseurakunta',
        slug: testOrgSlug,
        primaryColors: ['#1A365D', '#D69E2E', '#EDF2F7'],
      },
    });

    expect(res.statusCode).toBe(201);
    const org = res.json();
    expect(org.slug).toBe(testOrgSlug);
    expect(org.name).toBe('Hyvinkään testiseurakunta');

    // Verify BrandKit was initialized for new tenant
    const brandKit = await prisma.brandKit.findFirst({
      where: { orgId: org.id },
    });
    expect(brandKit).toBeDefined();
    expect(brandKit?.primaryColors).toEqual(['#1A365D', '#D69E2E', '#EDF2F7']);
  });

  it('returns platform-wide statistics for superuser', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/stats',
      headers: {
        authorization:
          'Bearer mock:super-admin:admin@riihimaenseurakunta.fi:Super Admin:valopankki-superuser',
      },
    });

    expect(res.statusCode).toBe(200);
    const stats = res.json();
    expect(stats).toHaveProperty('totalTenants');
    expect(stats).toHaveProperty('totalAssets');
    expect(stats).toHaveProperty('totalUsages');
    expect(stats.totalTenants).toBeGreaterThan(0);
  });
});
