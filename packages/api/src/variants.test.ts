import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import sharp from 'sharp';
import { prisma, withTenant } from './db.js';
import { ensureBucket, putObject, buildOriginalKey } from './storage.js';
import { processAssetVariants } from './variants.js';

describe('Sharp Worker Multi-Variant Generator', () => {
  let orgId: string;
  let assetId: string;

  beforeAll(async () => {
    await ensureBucket();

    // Create test organization
    const org = await prisma.organization.create({
      data: {
        name: 'Variant Test Parish',
        slug: `variant-parish-${Date.now()}`,
      },
    });
    orgId = org.id;

    // Generate a valid 800x600 test PNG image
    const pngBuffer = await sharp({
      create: {
        width: 800,
        height: 600,
        channels: 4,
        background: { r: 13, g: 44, b: 84, alpha: 1 }, // Parish navy blue
      },
    })
      .png()
      .toBuffer();

    const originalKey = `${orgId}/assets/test-png/original.png`;
    await putObject(originalKey, pngBuffer, 'image/png');

    // Create asset in DB under tenant context
    const asset = await withTenant(orgId, async (tx) => {
      return await tx.asset.create({
        data: {
          orgId,
          title: 'Parish Banner Test',
          format: 'png',
          kind: 'graphic',
          mimeType: 'image/png',
          s3OriginalKey: originalKey,
          fileName: 'banner.png',
          fileSizeBytes: BigInt(pngBuffer.length),
          status: 'published',
        },
      });
    });
    assetId = asset.id;
  });

  afterAll(async () => {
    if (orgId) {
      await prisma.organization.delete({ where: { id: orgId } }).catch(() => {});
    }
  });

  it('extracts dimensions, dominant color, and generates canonical variants', async () => {
    const result = await processAssetVariants(orgId, assetId);

    expect(result.width).toBe(800);
    expect(result.height).toBe(600);
    expect(result.aspectRatio).toBe(1.33);
    expect(result.dominantColors.length).toBeGreaterThan(0);
    expect(result.dominantColors[0]).toMatch(/^#[0-9A-F]{6}$/);
    expect(result.variantsCount).toBeGreaterThanOrEqual(4);

    // Verify variants recorded in database
    const variants = await withTenant(orgId, async (tx) => {
      return await tx.assetVariant.findMany({ where: { assetId } });
    });

    const types = variants.map((v) => v.variantType);
    expect(types).toContain('thumb_320');
    expect(types).toContain('preview_1080p');
    expect(types).toContain('square_1_1');

    const thumb = variants.find((v) => v.variantType === 'thumb_320');
    expect(thumb?.width).toBeLessThanOrEqual(320);
    expect(thumb?.format).toBe('webp');
  });
});
