import type { Fleet, JobSnapshot, JobSpecInput, OutputResult } from 'fffleet';
import { ImageBackendError } from './imageBackend.js';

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

/** Upper bound for one fleet image job, including waiting for a burst worker to boot. */
export const FLEET_JOB_TIMEOUT_MS = 10 * 60 * 1000;

export interface ImageJobInput {
  bucket: string;
  originalKey: string;
  /** Variant type -> S3 key the variant is written to. */
  variantKeys: Record<string, string>;
}

export interface ProducedVariant {
  type: VariantDefinition['type'];
  s3Key: string;
  width: number;
  height: number;
  bytes: number;
}

/** What either backend hands back: enough to write AssetVariant rows and update the asset. */
export interface ProducedAssets {
  width: number | null;
  height: number | null;
  aspectRatio: number | null;
  dominantColors: string[];
  variants: ProducedVariant[];
}

export function s3Uri(bucket: string, key: string): string {
  return `s3://${bucket}/${key}`;
}

/** The fffleet `image` job for one asset: S3 in, one WebP per canonical variant out, metadata and colour inline. */
export function buildImageJobSpec(
  input: ImageJobInput,
  variants: readonly VariantDefinition[] = CANONICAL_VARIANTS,
): JobSpecInput {
  return {
    kind: 'batch',
    type: 'image',
    timeoutMs: FLEET_JOB_TIMEOUT_MS,
    inputs: [{ name: 'source', uri: s3Uri(input.bucket, input.originalKey) }],
    image: {
      input: 'source',
      density: 300,
      operations: variants.map((v) => ({
        name: v.type,
        resize: {
          width: v.width,
          height: v.height,
          fit: v.fit,
          withoutEnlargement: v.fit === 'inside',
        },
        format: 'webp',
        quality: 85,
      })),
      analysis: ['metadata', 'dominantColor'],
    },
    outputs: variants.map((v) => ({
      name: v.type,
      uri: s3Uri(input.bucket, input.variantKeys[v.type] ?? ''),
      contentType: 'image/webp',
    })),
  };
}

/** The executor adds width, height and size to each output; the SDK type does not list them. */
type ImageOutput = OutputResult & { width?: number; height?: number; size?: number };

interface AnalysisData {
  metadata?: { width?: number | null; height?: number | null };
  dominantColor?: { hex?: string };
}

/** Maps a finished image job to the asset's metadata and variants. Throws unless the job succeeded. */
export function readFleetResult(
  snapshot: JobSnapshot,
  input: ImageJobInput,
  variants: readonly VariantDefinition[] = CANONICAL_VARIANTS,
): ProducedAssets {
  if (snapshot.state !== 'succeeded') {
    const detail = snapshot.error ? `: ${snapshot.error.code} ${snapshot.error.message}` : '';
    throw new ImageBackendError(
      `image job ${snapshot.id} ended in state ${snapshot.state}${detail}`,
      'IMAGE_JOB_FAILED',
    );
  }

  const outputs = snapshot.outputs as ImageOutput[];
  const produced = variants.map((v): ProducedVariant => {
    const out = outputs.find((o) => o.name === v.type);
    if (!out) {
      throw new ImageBackendError(
        `image job ${snapshot.id} returned no output "${v.type}"`,
        'IMAGE_JOB_INCOMPLETE',
      );
    }
    return {
      type: v.type,
      s3Key: input.variantKeys[v.type] ?? '',
      width: out.width ?? v.width,
      height: out.height ?? v.height ?? v.width,
      bytes: out.size ?? out.bytes ?? 0,
    };
  });

  const analysis = outputs.find((o) => o.name === 'analysis')?.data as AnalysisData | undefined;
  const width = analysis?.metadata?.width ?? null;
  const height = analysis?.metadata?.height ?? null;
  const hex = analysis?.dominantColor?.hex;

  return {
    width,
    height,
    aspectRatio: width && height ? Math.round((width / height) * 100) / 100 : null,
    dominantColors: hex ? [hex.toUpperCase()] : [],
    variants: produced,
  };
}

/** Submits the image job, waits for it and maps the result. */
export async function runFleetImageJob(
  fleet: Pick<Fleet, 'submit'>,
  input: ImageJobInput,
  variants: readonly VariantDefinition[] = CANONICAL_VARIANTS,
): Promise<ProducedAssets> {
  const job = await fleet.submit(buildImageJobSpec(input, variants));
  const snapshot = await job.done;
  return readFleetResult(snapshot, input, variants);
}
