import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
  HeadBucketCommand,
  CreateBucketCommand,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface StorageConfig {
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

export function getStorageConfig(): StorageConfig {
  return {
    endpoint: process.env.S3_ENDPOINT || 'http://localhost:9005',
    region: process.env.S3_REGION || 'us-east-1',
    accessKeyId: process.env.S3_ACCESS_KEY_ID || 'valopankki',
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY || 'valopankki-local',
    bucket: process.env.S3_BUCKET || 'valopankki',
  };
}

export function createS3Client(config: StorageConfig = getStorageConfig()): S3Client {
  return new S3Client({
    endpoint: config.endpoint,
    region: config.region,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    forcePathStyle: true, // Required for VersityGW and MinIO
  });
}

export const s3 = createS3Client();

export async function ensureBucket(bucket = getStorageConfig().bucket, client = s3): Promise<void> {
  try {
    await client.send(new HeadBucketCommand({ Bucket: bucket }));
  } catch {
    try {
      await client.send(new CreateBucketCommand({ Bucket: bucket }));
    } catch {
      // Ignored if bucket already exists or was concurrently created
    }
  }
}

export async function putObject(
  key: string,
  body: Buffer | Uint8Array | string,
  contentType: string,
  bucket = getStorageConfig().bucket,
  client = s3,
): Promise<void> {
  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: typeof body === 'string' ? Buffer.from(body) : body,
      ContentType: contentType,
    }),
  );
}

export async function getObjectBuffer(
  key: string,
  bucket = getStorageConfig().bucket,
  client = s3,
): Promise<{ buffer: Buffer; contentType?: string | undefined }> {
  const response = await client.send(
    new GetObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );

  const bytes = await response.Body?.transformToByteArray();
  return {
    buffer: bytes ? Buffer.from(bytes) : Buffer.alloc(0),
    contentType: response.ContentType,
  };
}

export async function deleteObject(
  key: string,
  bucket = getStorageConfig().bucket,
  client = s3,
): Promise<void> {
  await client.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: key,
    }),
  );
}

export async function getPresignedDownloadUrl(
  key: string,
  expiresInSeconds = 900,
  bucket = getStorageConfig().bucket,
  client = s3,
): Promise<string> {
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: key,
  });
  return await getSignedUrl(client, command, { expiresIn: expiresInSeconds });
}

export function detectAssetFormat(
  fileName: string,
  mimeType?: string,
): { format: 'svg' | 'png' | 'jpeg' | 'webp' | 'wegra'; mimeType: string } {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';

  if (ext === 'wegra' || mimeType === 'application/vnd.wegra+zip') {
    return { format: 'wegra', mimeType: 'application/vnd.wegra+zip' };
  }
  if (ext === 'svg' || mimeType?.includes('svg')) {
    return { format: 'svg', mimeType: 'image/svg+xml' };
  }
  if (ext === 'png' || mimeType?.includes('png')) {
    return { format: 'png', mimeType: 'image/png' };
  }
  if (ext === 'webp' || mimeType?.includes('webp')) {
    return { format: 'webp', mimeType: 'image/webp' };
  }
  if (ext === 'jpg' || ext === 'jpeg' || mimeType?.includes('jpeg')) {
    return { format: 'jpeg', mimeType: 'image/jpeg' };
  }

  // Fallback defaults
  if (mimeType?.startsWith('image/')) {
    return { format: 'jpeg', mimeType };
  }

  return { format: 'png', mimeType: 'image/png' };
}

export function buildOriginalKey(orgId: string, assetId: string, fileName: string): string {
  const ext = fileName.split('.').pop()?.toLowerCase() || 'bin';
  return `${orgId}/assets/${assetId}/original.${ext}`;
}

export function buildVariantKey(
  orgId: string,
  assetId: string,
  variantType: string,
  ext: string,
): string {
  return `${orgId}/assets/${assetId}/variants/${variantType}.${ext}`;
}
