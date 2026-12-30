import type { Fleet } from 'fffleet';
import { withTenant } from './db.js';
import { getObjectBuffer, putObject, buildVariantKey, getStorageConfig } from './storage.js';
import {
  createImageFleet,
  loadSharp,
  resolveWorkBackend,
  type WorkBackend,
} from './imageBackend.js';
import {
  CANONICAL_VARIANTS,
  runFleetImageJob,
  type ProducedAssets,
  type ProducedVariant,
} from './variantPlan.js';

export { CANONICAL_VARIANTS, type VariantDefinition } from './variantPlan.js';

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

export interface VariantProcessingOptions {
  /** Defaults to WORK_BACKEND (local when unset). */
  backend?: WorkBackend;
  /** Defaults to a client built from FFFLEET_* when the backend is fleet. */
  fleet?: Pick<Fleet, 'submit'>;
}

let defaultFleet: Fleet | null = null;

function fleetFor(options: VariantProcessingOptions): Pick<Fleet, 'submit'> {
  if (options.fleet) return options.fleet;
  defaultFleet ??= createImageFleet();
  return defaultFleet;
}

/**
 * Processes an uploaded asset: dimensions, dominant colour and the canonical variants.
 * The image work runs locally (sharp) or on the fffleet fleet, depending on WORK_BACKEND.
 * Either way the results are written as AssetVariant rows and Asset metadata under tenant RLS.
 * The image work runs outside the database transaction, so a slow job does not hold a connection.
 */
export async function processAssetVariants(
  orgId: string,
  assetId: string,
  options: VariantProcessingOptions = {},
): Promise<ProcessedAssetResult> {
  const backend = options.backend ?? resolveWorkBackend();

  const asset = await withTenant(orgId, async (tx) => {
    return await tx.asset.findUnique({ where: { id: assetId } });
  });
  if (!asset) {
    throw new Error(`Asset not found: ${assetId}`);
  }

  if (asset.format === 'wegra') {
    return {
      width: null,
      height: null,
      aspectRatio: null,
      dominantColors: [],
      variantsCount: 0,
    };
  }

  const bucket = getStorageConfig().bucket;
  const variantKeys: Record<string, string> = Object.fromEntries(
    CANONICAL_VARIANTS.map((v) => [v.type, buildVariantKey(orgId, assetId, v.type, 'webp')]),
  );
  const isSvg = asset.format === 'svg' || asset.mimeType.includes('svg');

  const produced =
    backend === 'fleet'
      ? await runFleetImageJob(fleetFor(options), {
          bucket,
          originalKey: asset.s3OriginalKey,
          variantKeys,
        })
      : await processLocally({ originalKey: asset.s3OriginalKey, isSvg, variantKeys });

  return await withTenant(orgId, async (tx) => {
    for (const v of produced.variants) {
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
          s3Key: v.s3Key,
          format: 'webp',
          width: v.width,
          height: v.height,
          fileSizeBytes: BigInt(v.bytes),
        },
        update: {
          s3Key: v.s3Key,
          format: 'webp',
          width: v.width,
          height: v.height,
          fileSizeBytes: BigInt(v.bytes),
        },
      });
    }

    await tx.asset.update({
      where: { id: assetId },
      data: {
        width: produced.width,
        height: produced.height,
        aspectRatio: produced.aspectRatio,
        dominantColors: produced.dominantColors,
      },
    });

    return {
      width: produced.width,
      height: produced.height,
      aspectRatio: produced.aspectRatio,
      dominantColors: produced.dominantColors,
      variantsCount: produced.variants.length,
    };
  });
}

interface LocalInput {
  originalKey: string;
  isSvg: boolean;
  variantKeys: Record<string, string>;
}

/** The original in-process path: sharp reads the original from S3 and writes each variant back. */
async function processLocally(input: LocalInput): Promise<ProducedAssets> {
  const sharp = await loadSharp();
  const { buffer } = await getObjectBuffer(input.originalKey);
  const sourceOptions = input.isSvg ? { density: 300 } : undefined;

  const image = sharp(buffer, sourceOptions);
  const metadata = await image.metadata();

  const width = metadata.width || null;
  const height = metadata.height || null;
  const aspectRatio = width && height ? Math.round((width / height) * 100) / 100 : null;

  // Dominant colour extraction is non-critical for some graphics
  const dominantColors: string[] = [];
  try {
    const stats = await image.stats();
    if (stats.dominant) {
      dominantColors.push(rgbToHex(stats.dominant.r, stats.dominant.g, stats.dominant.b));
    }
  } catch {
    // ignored
  }

  const variants: ProducedVariant[] = [];
  for (const v of CANONICAL_VARIANTS) {
    try {
      const pipeline = sharp(buffer, sourceOptions).resize({
        width: v.width,
        height: v.height,
        fit: v.fit,
        position: 'centre',
        withoutEnlargement: v.fit === 'inside',
      });
      const outBuffer = await pipeline.webp({ quality: 85 }).toBuffer();
      const outMeta = await sharp(outBuffer).metadata();

      const s3Key = input.variantKeys[v.type] ?? '';
      await putObject(s3Key, outBuffer, 'image/webp');

      variants.push({
        type: v.type,
        s3Key,
        width: outMeta.width || v.width,
        height: outMeta.height || v.height || v.width,
        bytes: outBuffer.length,
      });
    } catch {
      // Continue with the other variants if one fails (e.g. invalid aspect)
    }
  }

  return { width, height, aspectRatio, dominantColors, variants };
}
