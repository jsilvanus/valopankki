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

  it('POST /api/canva/v1/assets/check-usage validates consent, transitive source assets, and channels', async () => {
    const viewerHeader = {
      authorization:
        'Bearer mock:sub-canva-viewer:viewer@riihimaenseurakunta.fi:Canva Viewer:parish/riihimaki/valopankki-all-viewer',
    };

    const { withdrawnPhoto, intermediateGraphic, exportedDesign, printOnlyAsset, allChannelsAsset } =
      await withTenant(orgId, async (tx) => {
        const withdrawnPhoto = await tx.asset.create({
          data: {
            orgId,
            title: 'Withdrawn Source Photo',
            format: 'jpeg',
            kind: 'photo',
            mimeType: 'image/jpeg',
            s3OriginalKey: `${orgId}/assets/withdrawn-photo.jpg`,
            fileName: 'withdrawn-photo.jpg',
            fileSizeBytes: BigInt(100),
            status: 'withdrawn',
          },
        });

        const intermediateGraphic = await tx.asset.create({
          data: {
            orgId,
            title: 'Intermediate Graphic',
            format: 'png',
            kind: 'graphic',
            mimeType: 'image/png',
            s3OriginalKey: `${orgId}/assets/intermediate.png`,
            fileName: 'intermediate.png',
            fileSizeBytes: BigInt(100),
            status: 'published',
            sourceAssetIds: [withdrawnPhoto.id],
          },
        });

        const exportedDesign = await tx.asset.create({
          data: {
            orgId,
            title: 'Canva Export Using Intermediate',
            format: 'png',
            kind: 'graphic',
            mimeType: 'image/png',
            s3OriginalKey: `${orgId}/assets/exported.png`,
            fileName: 'exported.png',
            fileSizeBytes: BigInt(100),
            status: 'published',
            sourceAssetIds: [intermediateGraphic.id],
          },
        });

        const printOnlyAsset = await tx.asset.create({
          data: {
            orgId,
            title: 'Print Only Poster',
            format: 'png',
            kind: 'graphic',
            mimeType: 'image/png',
            s3OriginalKey: `${orgId}/assets/print-only.png`,
            fileName: 'print-only.png',
            fileSizeBytes: BigInt(100),
            status: 'published',
            usageChannels: ['Print', 'Newspaper'],
          },
        });

        const allChannelsAsset = await tx.asset.create({
          data: {
            orgId,
            title: 'All Channels Banner',
            format: 'png',
            kind: 'graphic',
            mimeType: 'image/png',
            s3OriginalKey: `${orgId}/assets/all-channels.png`,
            fileName: 'all-channels.png',
            fileSizeBytes: BigInt(100),
            status: 'published',
            usageChannels: ['All channels'],
          },
        });

        return {
          withdrawnPhoto,
          intermediateGraphic,
          exportedDesign,
          printOnlyAsset,
          allChannelsAsset,
        };
      });

    // 1. Mixed batch: OK + NOT_FOUND + direct CONSENT_WITHDRAWN + transitive DOWNSTREAM_CONSENT_WITHDRAWN
    const missingId = '00000000-0000-0000-0000-000000000000';
    const mixedRes = await app.inject({
      method: 'POST',
      url: '/api/canva/v1/assets/check-usage',
      headers: viewerHeader,
      payload: {
        assetIds: [assetId, missingId, withdrawnPhoto.id, exportedDesign.id],
        intendedUsage: 'web',
      },
    });

    expect(mixedRes.statusCode).toBe(200);
    const mixed = mixedRes.json();
    expect(mixed.allowed).toBe(false);
    expect(mixed.downstreamStop).toBe(true);
    expect(mixed.intendedUsage).toBe('web');
    expect(mixed.checkedAt).toBeDefined();
    expect(mixed.results).toHaveLength(4);

    expect(mixed.results[0]).toMatchObject({
      assetId,
      allowed: true,
      consentWithdrawn: false,
      code: 'OK',
    });
    expect(mixed.results[1]).toMatchObject({
      assetId: missingId,
      allowed: false,
      consentWithdrawn: false,
      code: 'NOT_FOUND',
    });
    expect(mixed.results[2]).toMatchObject({
      assetId: withdrawnPhoto.id,
      allowed: false,
      consentWithdrawn: true,
      code: 'CONSENT_WITHDRAWN',
    });
    expect(mixed.results[3]).toMatchObject({
      assetId: exportedDesign.id,
      allowed: false,
      consentWithdrawn: true,
      code: 'DOWNSTREAM_CONSENT_WITHDRAWN',
      blockedBySourceIds: [withdrawnPhoto.id],
    });

    // 2. Channel check: print_pdf allowed for Print/Newspaper, All channels allowed
    const printRes = await app.inject({
      method: 'POST',
      url: '/api/canva/v1/assets/check-usage',
      headers: viewerHeader,
      payload: {
        assetIds: [printOnlyAsset.id, allChannelsAsset.id],
        intendedUsage: 'print_pdf',
      },
    });
    expect(printRes.statusCode).toBe(200);
    const printData = printRes.json();
    expect(printData.allowed).toBe(true);
    expect(printData.downstreamStop).toBe(false);

    // 3. Channel check: some blocked for Print-only asset (downstreamStop stays false)
    const someRes = await app.inject({
      method: 'POST',
      url: '/api/canva/v1/assets/check-usage',
      headers: viewerHeader,
      payload: {
        assetIds: [printOnlyAsset.id, allChannelsAsset.id],
        exportTarget: 'some',
      },
    });
    expect(someRes.statusCode).toBe(200);
    const someData = someRes.json();
    expect(someData.allowed).toBe(false);
    expect(someData.downstreamStop).toBe(false);
    expect(someData.results[0]).toMatchObject({
      assetId: printOnlyAsset.id,
      allowed: false,
      consentWithdrawn: false,
      code: 'CHANNEL_NOT_ALLOWED',
    });
    expect(someData.results[1]).toMatchObject({
      assetId: allChannelsAsset.id,
      allowed: true,
      consentWithdrawn: false,
      code: 'OK',
    });

    // 4. Clean up test assets
    await withTenant(orgId, async (tx) => {
      await tx.asset.deleteMany({
        where: {
          id: {
            in: [
              exportedDesign.id,
              intermediateGraphic.id,
              withdrawnPhoto.id,
              printOnlyAsset.id,
              allChannelsAsset.id,
            ],
          },
        },
      });
    });
  });
});
