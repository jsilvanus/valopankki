import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../auth.js';
import { withTenant } from '../db.js';
import {
  detectAssetFormat,
  buildOriginalKey,
  putObject,
  getPresignedDownloadUrl,
  deleteObject,
} from '../storage.js';
import { processAssetVariants } from '../variants.js';
import { dispatchNotification } from '../notifications/dispatcher.js';

export const assetRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Public/viewer access for browsing
  app.get(
    '/',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description: 'Search and filter media library assets',
        tags: ['Assets'],
        querystring: {
          type: 'object',
          properties: {
            search: { type: 'string' },
            kind: { type: 'string' },
            format: { type: 'string' },
            isBrandAsset: { type: 'boolean' },
            collectionId: { type: 'string' },
            page: { type: 'integer', default: 1 },
            limit: { type: 'integer', default: 24 },
          },
        },
      },
    },
    async (request) => {
      const auth = request.auth!;
      const q = request.query as {
        search?: string;
        kind?: string;
        format?: string;
        isBrandAsset?: boolean | string;
        collectionId?: string;
        page?: number;
        limit?: number;
      };

      const page = Math.max(1, Number(q.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(q.limit) || 24));
      const skip = (page - 1) * limit;

      return await withTenant(auth.orgId, async (tx) => {
        const where: Record<string, unknown> = {
          orgId: auth.orgId,
          status: 'published',
        };

        if (q.search) {
          where.OR = [
            { title: { contains: q.search, mode: 'insensitive' } },
            { description: { contains: q.search, mode: 'insensitive' } },
            { tags: { has: q.search.toLowerCase() } },
          ];
        }

        if (q.kind) where.kind = q.kind;
        if (q.format) where.format = q.format;
        if (q.isBrandAsset === true || q.isBrandAsset === 'true') where.isBrandAsset = true;

        if (q.collectionId) {
          where.collections = {
            some: { collectionId: q.collectionId },
          };
        }

        const [items, totalItems] = await Promise.all([
          tx.asset.findMany({
            where,
            skip,
            take: limit,
            orderBy: { createdAt: 'desc' },
            include: { variants: true },
          }),
          tx.asset.count({ where }),
        ]);

        return {
          items: items.map((a) => ({
            ...a,
            fileSizeBytes: a.fileSizeBytes.toString(),
            variants: a.variants.map((v) => ({
              ...v,
              fileSizeBytes: v.fileSizeBytes.toString(),
            })),
          })),
          pagination: {
            page,
            limit,
            totalItems,
            totalPages: Math.ceil(totalItems / limit) || 1,
          },
        };
      });
    },
  );

  // Upload endpoint (requires uploader rights)
  app.post(
    '/upload',
    {
      preHandler: [requireAuth('all', 'uploader')],
      schema: {
        description:
          'Upload a new media asset (SVG, PNG, JPEG, WebP) with automated variant generation',
        tags: ['Assets'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const data = await request.file();

      if (!data) {
        return reply.status(400).send({ error: 'No file uploaded', code: 'FILE_REQUIRED' });
      }

      const buffer = await data.toBuffer();
      const fileName = data.filename || 'asset.bin';
      const { format, mimeType } = detectAssetFormat(fileName, data.mimetype);

      // Extract custom fields from fields
      const fields = data.fields as Record<string, { value: string }>;
      const title = fields.title?.value || fileName.replace(/\.[^/.]+$/, '');
      const kind = fields.kind?.value || (format === 'svg' ? 'logo' : 'graphic');
      const isBrandAsset = fields.isBrandAsset?.value === 'true';
      const tags = fields.tags?.value
        ? fields.tags.value.split(',').map((t) => t.trim().toLowerCase())
        : [];

      return await withTenant(auth.orgId, async (tx) => {
        // 1. Create asset record
        const asset = await tx.asset.create({
          data: {
            orgId: auth.orgId,
            uploaderId: auth.userId,
            title,
            format,
            kind,
            mimeType,
            fileName,
            fileSizeBytes: BigInt(buffer.length),
            s3OriginalKey: '', // will be set below
            isBrandAsset,
            tags,
            status: 'published',
          },
        });

        const originalKey = buildOriginalKey(auth.orgId, asset.id, fileName);

        // 2. Upload master to S3
        await putObject(originalKey, buffer, mimeType);

        // 3. Update key in DB
        await tx.asset.update({
          where: { id: asset.id },
          data: { s3OriginalKey: originalKey },
        });

        // 4. Generate variants (thumb_320, preview_1080p, aspect crops, dominant colors)
        const variantResult = await processAssetVariants(auth.orgId, asset.id);

        const updated = await tx.asset.findUnique({
          where: { id: asset.id },
          include: { variants: true },
        });

        if (updated) {
          dispatchNotification(auth.orgId, 'asset.created', {
            asset: {
              id: updated.id,
              title: updated.title,
              format: updated.format,
              kind: updated.kind,
              fileName: updated.fileName,
              fileSizeBytes: updated.fileSizeBytes.toString(),
              tags: updated.tags,
            },
            context: {
              userId: auth.userId,
            },
          }).catch(() => {});
        }

        return {
          ...updated,
          fileSizeBytes: updated?.fileSizeBytes.toString(),
          variants: (updated?.variants || []).map((v) => ({
            ...v,
            fileSizeBytes: v.fileSizeBytes.toString(),
          })),
          variantResult,
        };
      });
    },
  );

  // GET asset detail & download URLs
  app.get(
    '/:id',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description: 'Get asset detail and presigned download URLs for all sizes',
        tags: ['Assets'],
        params: {
          type: 'object',
          properties: { id: { type: 'string' } },
          required: ['id'],
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };

      return await withTenant(auth.orgId, async (tx) => {
        const asset = await tx.asset.findUnique({
          where: { id },
          include: { variants: true },
        });

        if (!asset) {
          return reply.status(404).send({ error: 'Asset not found', code: 'NOT_FOUND' });
        }

        const originalDownloadUrl = await getPresignedDownloadUrl(asset.s3OriginalKey, 1800);

        const variantUrls = await Promise.all(
          asset.variants.map(async (v) => ({
            type: v.variantType,
            format: v.format,
            width: v.width,
            height: v.height,
            url: await getPresignedDownloadUrl(v.s3Key, 1800),
          })),
        );

        return {
          ...asset,
          fileSizeBytes: asset.fileSizeBytes.toString(),
          originalDownloadUrl,
          variantUrls,
        };
      });
    },
  );

  // GET tracked download start: records usage log and redirects (302) to S3 presigned URL
  app.get(
    '/:id/download-start',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description:
          'Tracked asset download: records download_started event to AssetUsageLog and redirects to presigned S3 URL',
        tags: ['Assets'],
        params: {
          type: 'object',
          properties: { id: { type: 'string' } },
          required: ['id'],
        },
        querystring: {
          type: 'object',
          properties: {
            variant: { type: 'string', default: 'original' },
            channel: { type: 'string', default: 'mcp_download' },
            purpose: { type: 'string' },
            redirect: { type: 'boolean', default: true },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };
      const q = (request.query || {}) as {
        variant?: string;
        channel?: string;
        purpose?: string;
        redirect?: boolean | string;
      };

      const variantType = q.variant || 'original';
      const shouldRedirect = q.redirect !== false && q.redirect !== 'false';

      // Restrict viewer to smaller browsing versions (thumb_320)
      if (variantType !== 'thumb_320' && !auth.canAccess('all', 'user')) {
        return reply.status(403).send({
          statusCode: 403,
          error: 'Forbidden',
          message:
            "Restricted: 'viewer' rights are for browsing only and may only download smaller preview variants (thumb_320). Downloading original masters or production sizes requires 'user' rights or higher.",
          code: 'INSUFFICIENT_RIGHTS',
        });
      }

      return await withTenant(auth.orgId, async (tx) => {
        const asset = await tx.asset.findUnique({
          where: { id },
          include: { variants: true },
        });

        if (!asset) {
          return reply.status(404).send({ error: 'Asset not found', code: 'NOT_FOUND' });
        }

        let s3Key = asset.s3OriginalKey;
        if (variantType !== 'original') {
          const match = asset.variants.find((v) => v.variantType === variantType);
          if (match) {
            s3Key = match.s3Key;
          }
        }

        // Record download_started in AssetUsageLog
        const log = await tx.assetUsageLog.create({
          data: {
            orgId: auth.orgId,
            assetId: asset.id,
            userId: auth.userId,
            channel: q.channel || 'mcp_download',
            canvaDesignTitle: q.purpose || `Download started (${variantType})`,
            clientIp: request.ip,
            userAgent: request.headers['user-agent'] || null,
          },
        });

        const downloadUrl = await getPresignedDownloadUrl(s3Key, 3600);

        dispatchNotification(auth.orgId, 'asset.used', {
          asset: {
            id: asset.id,
            title: asset.title,
            format: asset.format,
            kind: asset.kind,
          },
          context: {
            channel: q.channel || 'web_download',
            userId: auth.userId,
            clientIp: request.ip,
            canvaDesignTitle: q.purpose || `Download started (${variantType})`,
          },
        }).catch(() => {});

        if (shouldRedirect) {
          return reply.redirect(downloadUrl, 302);
        }

        return {
          downloadUrl,
          usageLogId: log.id,
          variant: variantType,
          expiresInSeconds: 3600,
        };
      });
    },
  );

  // PATCH /:id — Update asset metadata
  app.patch(
    '/:id',
    {
      preHandler: [requireAuth('all', 'editor')],
      schema: {
        description: 'Update media asset metadata (title, description, tags, status, isBrandAsset)',
        tags: ['Assets'],
        params: {
          type: 'object',
          properties: { id: { type: 'string' } },
          required: ['id'],
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };
      const body = (request.body || {}) as {
        title?: string;
        description?: string;
        tags?: string[];
        status?: string;
        isBrandAsset?: boolean;
        kind?: string;
      };

      return await withTenant(auth.orgId, async (tx) => {
        const asset = await tx.asset.findUnique({
          where: { id },
          include: { variants: true },
        });

        if (!asset) {
          return reply.status(404).send({ error: 'Asset not found', code: 'NOT_FOUND' });
        }

        const updated = await tx.asset.update({
          where: { id },
          data: {
            title: body.title ?? asset.title,
            description: body.description !== undefined ? body.description : asset.description,
            tags: body.tags ?? asset.tags,
            status: body.status ?? asset.status,
            isBrandAsset: body.isBrandAsset !== undefined ? body.isBrandAsset : asset.isBrandAsset,
            kind: body.kind ?? asset.kind,
          },
          include: { variants: true },
        });

        dispatchNotification(auth.orgId, 'asset.updated', {
          asset: {
            id: updated.id,
            title: updated.title,
            format: updated.format,
            kind: updated.kind,
            fileName: updated.fileName,
            tags: updated.tags,
          },
          context: {
            userId: auth.userId,
            changes: body,
          },
        }).catch(() => {});

        return {
          ...updated,
          fileSizeBytes: updated.fileSizeBytes.toString(),
          variants: updated.variants.map((v) => ({
            ...v,
            fileSizeBytes: v.fileSizeBytes.toString(),
          })),
        };
      });
    },
  );

  // DELETE asset
  app.delete(
    '/:id',
    {
      preHandler: [requireAuth('all', 'editor')],
      schema: {
        description: 'Delete an asset and its rendered variants',
        tags: ['Assets'],
        params: {
          type: 'object',
          properties: { id: { type: 'string' } },
          required: ['id'],
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };

      return await withTenant(auth.orgId, async (tx) => {
        const asset = await tx.asset.findUnique({
          where: { id },
          include: { variants: true },
        });

        if (!asset) {
          return reply.status(404).send({ error: 'Asset not found', code: 'NOT_FOUND' });
        }

        // Delete variants from S3
        for (const v of asset.variants) {
          await deleteObject(v.s3Key).catch(() => {});
        }
        // Delete original from S3
        await deleteObject(asset.s3OriginalKey).catch(() => {});

        // Delete from database (cascades variants)
        await tx.asset.delete({ where: { id } });

        dispatchNotification(auth.orgId, 'asset.deleted', {
          asset: {
            id: asset.id,
            title: asset.title,
            format: asset.format,
            kind: asset.kind,
          },
          context: {
            userId: auth.userId,
          },
        }).catch(() => {});

        return { ok: true, deletedId: id };
      });
    },
  );
};
