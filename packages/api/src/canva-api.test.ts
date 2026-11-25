import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { prisma, withTenant } from './db.js';
import { ensureBucket, putObject } from './storage.js';

describe('Dedicated Canva API (/api/canva/v1) & OpenAPI Specification', () => {
  let app: FastifyInstance;
  let orgId: string;
  let assetId: string;

  const authHeader = {
    authorization:
      'Bearer mock:sub-canva-1:designer@riihimaenseurakunta.fi:Canva Designer:parish/riihimaki/valopankki-all-admin',
  };

  beforeAll(async () => {
    await ensureBucket();
    app = await buildApp();

    // Ensure test organization
    const org = await prisma.organization.upsert({
      where: { slug: 'riihimaki' },
      create: { name: 'Riihimäen seurakunta', slug: 'riihimaki' },
      update: {},
    });
    orgId = org.id;

    // Create a sample brand asset in S3 & DB
    const key = `${orgId}/assets/sample-cross/original.svg`;
    const svgData =
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="#F4B41A"/></svg>';
    await putObject(key, svgData, 'image/svg+xml');

    const asset = await withTenant(orgId, async (tx) => {
      return await tx.asset.create({
        data: {
          orgId,
          title: 'Kultainen Kirkkoristi',
          format: 'svg',
          kind: 'symbol',
          mimeType: 'image/svg+xml',
          s3OriginalKey: key,
          fileName: 'cross.svg',
          fileSizeBytes: BigInt(svgData.length),
          isBrandAsset: true,
          tags: ['risti', 'kirkkovuosi', 'vektori'],
          status: 'published',
        },
      });
    });
    assetId = asset.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('serves OpenAPI 3.0 specification at /docs/json', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/docs/json',
    });

    expect(res.statusCode).toBe(200);
    const spec = res.json();
    expect(spec.openapi || spec.swagger).toBeDefined();
    expect(spec.info.title).toContain('Valopankki');
    expect(spec.paths['/api/canva/v1/assets']).toBeDefined();
    expect(spec.paths['/api/canva/v1/brand-kit']).toBeDefined();
  });

  it('GET /api/canva/v1/brand-kit returns parish brand identity and logos', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/canva/v1/brand-kit',
      headers: authHeader,
    });

    expect(res.statusCode).toBe(200);
    const data = res.json();
    expect(data.parishSlug).toBe('riihimaki');
    expect(data.colors.length).toBeGreaterThan(0);
    expect(data.colors.some((c: { hex: string }) => c.hex === '#0D2C54')).toBe(true);
    expect(data.logos.length).toBeGreaterThan(0);
  });

  it('GET /api/canva/v1/assets lists assets with tags and dimensions for Canva', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/canva/v1/assets?search=risti',
      headers: authHeader,
    });

    expect(res.statusCode).toBe(200);
    const data = res.json();
    expect(data.items.length).toBeGreaterThan(0);
    expect(data.items[0].title).toBe('Kultainen Kirkkoristi');
    expect(data.items[0].thumbnailUrl).toContain('/api/canva/v1/assets/');
    expect(data.items[0].useUrl).toContain('/api/canva/v1/assets/');
  });

  it('POST /api/canva/v1/assets/:id/use logs Canva usage and returns downloadUrl', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/canva/v1/assets/${assetId}/use`,
      headers: authHeader,
      payload: {
        canvaDesignId: 'DESIGN-TEST-123',
        canvaDesignTitle: 'Pääsiäisen Messu Juliste',
        channel: 'canva',
      },
    });

    expect(res.statusCode).toBe(200);
    const data = res.json();
    expect(data.usageId).toBeDefined();
    expect(data.asset.id).toBe(assetId);
    expect(data.asset.downloadUrl).toContain('original.svg');

    // Verify usage recorded in database
    const usageList = await app.inject({
      method: 'GET',
      url: `/api/v1/usage-logs?assetId=${assetId}`,
      headers: authHeader,
    });

    expect(usageList.statusCode).toBe(200);
    const usageData = usageList.json();
    expect(
      usageData.logs.some((l: { canvaDesignId: string }) => l.canvaDesignId === 'DESIGN-TEST-123'),
    ).toBe(true);
  });
});
