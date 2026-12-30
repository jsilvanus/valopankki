import { describe, it, expect, beforeAll } from 'vitest';
import {
  ensureBucket,
  putObject,
  getObjectBuffer,
  deleteObject,
  getPresignedDownloadUrl,
  detectAssetFormat,
  buildOriginalKey,
  buildVariantKey,
} from './storage.js';

describe('S3 Storage & Multi-Format Asset Operations', () => {
  beforeAll(async () => {
    await ensureBucket();
  });

  it('detects asset formats correctly', () => {
    expect(detectAssetFormat('logo.svg')).toEqual({ format: 'svg', mimeType: 'image/svg+xml' });
    expect(detectAssetFormat('badge.png')).toEqual({ format: 'png', mimeType: 'image/png' });
    expect(detectAssetFormat('church.jpeg')).toEqual({ format: 'jpeg', mimeType: 'image/jpeg' });
    expect(detectAssetFormat('church.jpg')).toEqual({ format: 'jpeg', mimeType: 'image/jpeg' });
    expect(detectAssetFormat('altar.webp')).toEqual({ format: 'webp', mimeType: 'image/webp' });
    expect(detectAssetFormat('poster.wegra', 'application/zip')).toEqual({
      format: 'wegra',
      mimeType: 'application/vnd.wegra+zip',
    });
  });

  it('builds canonical key paths namespaced by organization', () => {
    const orgId = '11111111-2222-3333-4444-555555555555';
    const assetId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';

    expect(buildOriginalKey(orgId, assetId, 'parish-logo.svg')).toBe(
      `${orgId}/assets/${assetId}/original.svg`,
    );

    expect(buildVariantKey(orgId, assetId, 'thumb_320', 'webp')).toBe(
      `${orgId}/assets/${assetId}/variants/thumb_320.webp`,
    );
  });

  it('uploads, fetches, generates presigned URL, and deletes S3 objects', async () => {
    const testKey = 'test-org/assets/test-1/original.svg';
    const svgContent =
      '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><circle cx="50" cy="50" r="40" fill="gold"/></svg>';

    // 1. Put
    await putObject(testKey, svgContent, 'image/svg+xml');

    // 2. Get
    const fetched = await getObjectBuffer(testKey);
    expect(fetched.buffer.toString('utf-8')).toBe(svgContent);

    // 3. Presigned URL
    const presigned = await getPresignedDownloadUrl(testKey);
    expect(presigned).toContain(testKey);
    expect(presigned).toContain('X-Amz-Signature');

    // 4. Delete
    await deleteObject(testKey);

    // 5. Verify deleted
    await expect(getObjectBuffer(testKey)).rejects.toThrow();
  });
});
