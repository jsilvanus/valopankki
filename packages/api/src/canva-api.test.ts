import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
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

  it('GET /api/canva/v1/collections auto-creates an isolated private default collection per user', async () => {
    const user1Header = {
      authorization:
        'Bearer mock:sub-canva-col-u1:u1@riihimaenseurakunta.fi:User One:parish/riihimaki/valopankki-all-uploader',
    };
    const user2Header = {
      authorization:
        'Bearer mock:sub-canva-col-u2:u2@riihimaenseurakunta.fi:User Two:parish/riihimaki/valopankki-all-uploader',
    };

    const res1 = await app.inject({
      method: 'GET',
      url: '/api/canva/v1/collections',
      headers: user1Header,
    });
    expect(res1.statusCode).toBe(200);
    const body1 = res1.json();
    const defaults1 = body1.collections.filter((c: { isDefault?: boolean }) => c.isDefault === true);
    expect(defaults1).toHaveLength(1);
    expect(defaults1[0]).toMatchObject({
      isPrivate: true,
      isDefault: true,
      type: 'personal',
    });

    // Idempotent on subsequent requests
    const res1Again = await app.inject({
      method: 'GET',
      url: '/api/canva/v1/collections',
      headers: user1Header,
    });
    expect(res1Again.statusCode).toBe(200);
    const defaults1Again = res1Again
      .json()
      .collections.filter((c: { isDefault?: boolean }) => c.isDefault === true);
    expect(defaults1Again).toHaveLength(1);
    expect(defaults1Again[0].id).toBe(defaults1[0].id);

    // Second user gets their own private default collection and does not see user1's
    const res2 = await app.inject({
      method: 'GET',
      url: '/api/canva/v1/collections',
      headers: user2Header,
    });
    expect(res2.statusCode).toBe(200);
    const body2 = res2.json();
    const defaults2 = body2.collections.filter((c: { isDefault?: boolean }) => c.isDefault === true);
    expect(defaults2).toHaveLength(1);
    expect(defaults2[0].id).not.toBe(defaults1[0].id);
    expect(body2.collections.some((c: { id: string }) => c.id === defaults1[0].id)).toBe(false);

    // Clean up auto-created default collections
    await withTenant(orgId, async (tx) => {
      await tx.collection.deleteMany({
        where: { id: { in: [defaults1[0].id, defaults2[0].id] } },
      });
    });
  });

  it('POST /api/canva/v1/assets defaults to private collection and sets server-side export createdAt', async () => {
    const exporterHeader = {
      authorization:
        'Bearer mock:sub-canva-exporter:exporter@riihimaenseurakunta.fi:Canva Exporter:parish/riihimaki/valopankki-all-uploader',
    };

    const tinyPng = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      'base64',
    );
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      return new Response(tinyPng, {
        status: 200,
        headers: { 'content-type': 'image/png' },
      });
    });

    const createdAssetIds: string[] = [];
    let defaultColId: string | undefined;
    let sharedColId: string | undefined;

    try {
      const sharedCol = await withTenant(orgId, async (tx) => {
        return await tx.collection.create({
          data: {
            orgId,
            name: 'Shared Canva Test Collection',
            type: 'curated',
            isPrivate: false,
          },
        });
      });
      sharedColId = sharedCol.id;

      // 1. Omitted collectionId -> auto-created private default collection, server-side createdAt, OIDC creatorEmail, normalized tags
      const beforeExport = Date.now();
      const exportDefaultRes = await app.inject({
        method: 'POST',
        url: '/api/canva/v1/assets',
        headers: exporterHeader,
        payload: {
          title: 'Canva Private Default Export',
          description: 'Julisteen kuvaus',
          fileUrl: 'https://export.canva.test/design-1.png',
          canvaDesignId: 'CANVA-DEF-1',
          tags: ['  Joulu ', 'juliste', 'JOULU', ''],
          createdAt: '2000-01-01T00:00:00.000Z',
        },
      });
      const afterExport = Date.now();

      expect(exportDefaultRes.statusCode).toBe(201);
      const exportedDefault = exportDefaultRes.json();
      createdAssetIds.push(exportedDefault.id);
      defaultColId = exportedDefault.collectionId;

      expect(exportedDefault.collectionId).toBeTruthy();
      expect(exportedDefault.isPrivate).toBe(true);
      expect(exportedDefault.itemNumber).toBe(1);
      expect(exportedDefault.description).toBe('Julisteen kuvaus');
      expect(exportedDefault.creatorEmail).toBe('exporter@riihimaenseurakunta.fi');
      expect(exportedDefault.tags).toEqual(['joulu', 'juliste']);
      expect(exportedDefault.sizeBytes).toBe(tinyPng.length);
      expect(exportedDefault.status).toBe('published');
      expect(exportedDefault.consentWithdrawn).toBe(false);
      expect(exportedDefault.usageStatus).toBe('cleared');

      const createdAtMs = new Date(exportedDefault.createdAt).getTime();
      expect(createdAtMs).toBeGreaterThanOrEqual(beforeExport - 1000);
      expect(createdAtMs).toBeLessThanOrEqual(afterExport + 1000);

      // Verify GET /collections returns that same collection as isDefault: true
      const colsRes = await app.inject({
        method: 'GET',
        url: '/api/canva/v1/collections',
        headers: exporterHeader,
      });
      expect(colsRes.statusCode).toBe(200);
      const defaultCol = colsRes
        .json()
        .collections.find((c: { id: string }) => c.id === defaultColId);
      expect(defaultCol).toMatchObject({
        id: defaultColId,
        isPrivate: true,
        isDefault: true,
        type: 'personal',
        assetCount: 1,
      });

      // 2. Explicit collectionId pointing to private default collection with isPrivate: false -> still private, itemNumber #2, explicit creatorEmail
      const exportExplicitPrivateRes = await app.inject({
        method: 'POST',
        url: '/api/canva/v1/assets',
        headers: exporterHeader,
        payload: {
          title: 'Canva Explicit Private Export',
          fileUrl: 'https://export.canva.test/design-2.png',
          collectionId: defaultColId,
          isPrivate: false,
          creatorEmail: 'custom.creator@riihimaenseurakunta.fi',
          tags: ['Messu', 'messu '],
        },
      });
      expect(exportExplicitPrivateRes.statusCode).toBe(201);
      const exportedExplicitPrivate = exportExplicitPrivateRes.json();
      createdAssetIds.push(exportedExplicitPrivate.id);
      expect(exportedExplicitPrivate.collectionId).toBe(defaultColId);
      expect(exportedExplicitPrivate.isPrivate).toBe(true);
      expect(exportedExplicitPrivate.itemNumber).toBe(2);
      expect(exportedExplicitPrivate.creatorEmail).toBe('custom.creator@riihimaenseurakunta.fi');
      expect(exportedExplicitPrivate.tags).toEqual(['messu']);

      // Verify GET /api/canva/v1/assets?collectionId=... returns 1-based itemNumbers (#1, #2) and detail fields
      const listDefaultColRes = await app.inject({
        method: 'GET',
        url: `/api/canva/v1/assets?collectionId=${defaultColId}`,
        headers: exporterHeader,
      });
      expect(listDefaultColRes.statusCode).toBe(200);
      const listDefaultItems = listDefaultColRes.json().items;
      const firstListed = listDefaultItems.find((i: { id: string }) => i.id === exportedDefault.id);
      const secondListed = listDefaultItems.find(
        (i: { id: string }) => i.id === exportedExplicitPrivate.id,
      );
      expect(firstListed.itemNumber).toBe(1);
      expect(firstListed.creatorEmail).toBe('exporter@riihimaenseurakunta.fi');
      expect(firstListed.tags).toEqual(['joulu', 'juliste']);
      expect(secondListed.itemNumber).toBe(2);
      expect(secondListed.creatorEmail).toBe('custom.creator@riihimaenseurakunta.fi');

      // Verify GET /api/canva/v1/assets/:id returns full detail including itemNumber, creatorEmail, sizeBytes, usageStatus
      const detailRes = await app.inject({
        method: 'GET',
        url: `/api/canva/v1/assets/${exportedDefault.id}`,
        headers: exporterHeader,
      });
      expect(detailRes.statusCode).toBe(200);
      expect(detailRes.json()).toMatchObject({
        id: exportedDefault.id,
        title: 'Canva Private Default Export',
        description: 'Julisteen kuvaus',
        creatorEmail: 'exporter@riihimaenseurakunta.fi',
        tags: ['joulu', 'juliste'],
        format: 'png',
        sizeBytes: tinyPng.length,
        itemNumber: 1,
        status: 'published',
        consentWithdrawn: false,
        usageStatus: 'cleared',
      });

      // Verify GET /api/canva/v1/assets/tags returns normalized tags
      const tagsRes = await app.inject({
        method: 'GET',
        url: '/api/canva/v1/assets/tags',
        headers: exporterHeader,
      });
      expect(tagsRes.statusCode).toBe(200);
      expect(tagsRes.json().tags).toEqual(expect.arrayContaining(['joulu', 'juliste', 'messu']));

      // 3. Explicit shared collection -> isPrivate: false, itemNumber #1
      const exportSharedRes = await app.inject({
        method: 'POST',
        url: '/api/canva/v1/assets',
        headers: exporterHeader,
        payload: {
          title: 'Canva Shared Export',
          fileUrl: 'https://export.canva.test/design-3.png',
          collectionId: sharedColId,
        },
      });
      expect(exportSharedRes.statusCode).toBe(201);
      const exportedShared = exportSharedRes.json();
      createdAssetIds.push(exportedShared.id);
      expect(exportedShared.collectionId).toBe(sharedColId);
      expect(exportedShared.isPrivate).toBe(false);
      expect(exportedShared.itemNumber).toBe(1);
    } finally {
      fetchSpy.mockRestore();
      await withTenant(orgId, async (tx) => {
        if (createdAssetIds.length > 0) {
          await tx.asset.deleteMany({ where: { id: { in: createdAssetIds } } });
        }
        const colIds = [defaultColId, sharedColId].filter((id): id is string => Boolean(id));
        if (colIds.length > 0) {
          await tx.collection.deleteMany({ where: { id: { in: colIds } } });
        }
      });
    }
  });
});
