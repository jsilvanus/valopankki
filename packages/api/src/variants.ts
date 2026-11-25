import sharp from 'sharp';
import { withTenant } from './db.js';
import { getObjectBuffer, putObject, buildVariantKey } from './storage.js';

export interface VariantDefinition {
  type: 'thumb_320' | 'preview_1080p' | 'landscape_16_9' | 'portrait_9_16' | 'square_1_1';
  width: number;
  height?: number;
  fit: 'inside' | 'cover';
  format: 'webp' | 'png';
}

export const CANONICAL_VARIANTS: readonly VariantDefinition[] = [
  { type: 'thumb_320', width: 320, fit: 'inside', format: 'webp' },
  { type: 'preview_1080p', width: 1920, height: 1080, fit: 'inside', format: 'webp' },
  { type: 'landscape_16_9', width: 1920, height: 1080, fit: 'cover', format: 'webp' },
  { type: 'portrait_9_16', width: 1080, height: 1920, fit: 'cover', format: 'webp' },
  { type: 'square_1_1', width: 1080, height: 1080, fit: 'cover', format: 'webp' },
];

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

export interface ProcessedAssetResult {
  width: number | null;
  height: number | null;
  aspectRatio: number | null;
  dominantColors: string[];
  variantsCount: number;
}

/**
 * Processes an uploaded asset buffer:
 * 1. Analyzes dimensions and extracts dominant colors
 * 2. Generates canonical variants (thumbnail, preview, 16:9, 9:16, 1:1)
 * 3. Uploads variants to S3
 * 4. Records AssetVariant rows and updates Asset metadata in database (under tenant RLS)
 */
export async function processAssetVariants(
  orgId: string,
  assetId: string,
): Promise<ProcessedAssetResult> {
  return await withTenant(orgId, async (tx) => {
    const asset = await tx.asset.findUnique({
      where: { id: assetId },
    });

    if (!asset) {
      throw new Error(`Asset not found: ${assetId}`);
    }

    // Download original from S3
    const { buffer } = await getObjectBuffer(asset.s3OriginalKey);

    const isSvg = asset.format === 'svg' || asset.mimeType.includes('svg');
    const image = isSvg ? sharp(buffer, { density: 300 }) : sharp(buffer);
    const metadata = await image.metadata();

    const origWidth = metadata.width || null;
    const origHeight = metadata.height || null;
    const aspectRatio =
      origWidth && origHeight ? Math.round((origWidth / origHeight) * 100) / 100 : null;

    // Dominant color extraction
    const dominantColors: string[] = [];
    try {
      const stats = await image.stats();
      if (stats.dominant) {
        dominantColors.push(rgbToHex(stats.dominant.r, stats.dominant.g, stats.dominant.b));
      }
    } catch {
      // Color extraction non-critical for certain graphics
    }

    // Generate variants
    let variantsCreated = 0;

    for (const v of CANONICAL_VARIANTS) {
      try {
        let pipeline = isSvg ? sharp(buffer, { density: 300 }) : sharp(buffer);

        if (v.fit === 'inside') {
          pipeline = pipeline.resize({
            width: v.width,
            height: v.height,
            fit: 'inside',
            withoutEnlargement: true,
          });
        } else {
          pipeline = pipeline.resize({
            width: v.width,
            height: v.height,
            fit: 'cover',
            position: 'centre',
          });
        }

        const outBuffer = await pipeline.webp({ quality: 85 }).toBuffer();
        const outMeta = await sharp(outBuffer).metadata();

        const variantKey = buildVariantKey(orgId, assetId, v.type, 'webp');
        await putObject(variantKey, outBuffer, 'image/webp');

        await tx.assetVariant.upsert({
          where: {
            assetId_variantType: {
              assetId,
              variantType: v.type,
            },
          },
          create: {
            assetId,
            variantType: v.type,
            s3Key: variantKey,
            format: 'webp',
            width: outMeta.width || v.width,
            height:
              outMeta.height ||
              v.height ||
              (outMeta.width ? Math.round(outMeta.width / (aspectRatio || 1)) : 320),
            fileSizeBytes: BigInt(outBuffer.length),
          },
          update: {
            s3Key: variantKey,
            format: 'webp',
            width: outMeta.width || v.width,
            height: outMeta.height || v.height || 320,
            fileSizeBytes: BigInt(outBuffer.length),
          },
        });

        variantsCreated++;
      } catch {
        // Continue generating other variants if one fails (e.g. invalid aspect)
      }
    }

    // Update asset with extracted dimensions and colors
    await tx.asset.update({
      where: { id: assetId },
      data: {
        width: origWidth,
        height: origHeight,
        aspectRatio,
        dominantColors,
      },
    });

    return {
      width: origWidth,
      height: origHeight,
      aspectRatio,
      dominantColors,
      variantsCount: variantsCreated,
    };
  });
}
