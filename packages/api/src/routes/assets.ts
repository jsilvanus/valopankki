import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../auth.js';
import { withTenant } from '../db.js';
import {
  detectAssetFormat,
  buildOriginalKey,
  putObject,
  getObjectBuffer,
  getPresignedDownloadUrl,
  deleteObject,
} from '../storage.js';
import { processAssetVariants } from '../variants.js';
import { dispatchNotification } from '../notifications/dispatcher.js';
import { sweepExpiredPersonalAssets } from '../services/personalRetention.js';

/**
 * The address the page loads a photo's 320px thumbnail from. It goes through this API, with the
 * same access rules as the asset itself, so it works wherever the page is served and needs no
 * storage address. Null when the asset has no thumbnail (SVG, or none yet).
 */
function previewPathFor(assetId: string, variants: { variantType: string }[]): string | null {
  return variants.some((v) => v.variantType === 'thumb_320')
    ? `/api/v1/assets/${assetId}/preview`
    : null;
}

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
            isPersonal: { type: 'boolean' },
            personalGroupId: { type: 'string' },
            includeDeleted: { type: 'boolean' },
            status: { type: 'string' },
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
        isPersonal?: boolean | string;
        personalGroupId?: string;
        includeDeleted?: boolean | string;
        status?: string;
        collectionId?: string;
        page?: number;
        limit?: number;
      };

      const page = Math.max(1, Number(q.page) || 1);
      const limit = Math.min(100, Math.max(1, Number(q.limit) || 24));
      const skip = (page - 1) * limit;
      const wantPersonal = q.isPersonal === true || q.isPersonal === 'true';

      if (wantPersonal) {
        await sweepExpiredPersonalAssets(auth.orgId, auth.userId);
      }

      return await withTenant(auth.orgId, async (tx) => {
        const wantDeleted = q.includeDeleted === true || q.includeDeleted === 'true';
        const statusFilter =
          wantPersonal && q.status === 'pending_deletion'
            ? 'pending_deletion'
            : wantPersonal && wantDeleted
              ? { in: ['published', 'pending_deletion'] }
              : 'published';

        const where: Record<string, unknown> = {
          orgId: auth.orgId,
          status: statusFilter,
          isPersonal: wantPersonal,
        };

        if (wantPersonal) {
          where.uploaderId = auth.userId;
          if (q.personalGroupId) {
            where.personalGroupId = q.personalGroupId;
          }
        }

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
          items: await Promise.all(
            items.map(async (a) => ({
              ...a,
              fileSizeBytes: a.fileSizeBytes.toString(),
              previewUrl: previewPathFor(a.id, a.variants),
              variants: a.variants.map((v) => ({
                ...v,
                fileSizeBytes: v.fileSizeBytes.toString(),
              })),
            })),
          ),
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

  // Upload endpoint. Uploader rights may upload files anywhere they are allowed. Users and viewers
  // may only take a camera photo, which the server files in their own folder (see below).
  app.post(
    '/upload',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description:
          'Upload a new media asset (SVG, PNG, JPEG, WebP) with automated variant generation',
        tags: ['Assets'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      // Read every part before deciding anything, so a field that arrives after the file (for
      // example captureSource) still counts.
      const fields: Record<string, { value: string }> = {};
      let upload: { filename: string; mimetype: string; buffer: Buffer } | null = null;
      for await (const part of request.parts()) {
        if (part.type === 'file') {
          upload = {
            filename: part.filename,
            mimetype: part.mimetype,
            buffer: await part.toBuffer(),
          };
        } else {
          fields[part.fieldname] = { value: String(part.value) };
        }
      }

      if (!upload) {
        return reply.status(400).send({ error: 'No file uploaded', code: 'FILE_REQUIRED' });
      }

      const buffer = upload.buffer;
      const fileName = upload.filename || 'asset.bin';
      const { format, mimeType } = detectAssetFormat(fileName, upload.mimetype);

      // Extract custom fields from fields
      const title = fields.title?.value || fileName.replace(/\.[^/.]+$/, '');
      const kind = fields.kind?.value || (format === 'svg' ? 'logo' : 'graphic');
      const isBrandAsset = fields.isBrandAsset?.value === 'true';
      // A photo taken with the camera always goes to the person's own folder, whatever folder the
      // page has open. The server decides this, not the page.
      const fromCamera = fields.captureSource?.value === 'camera';
      // Users and viewers may also upload ordinary files, but only into their own personal folder,
      // with the same size and type limits as everyone else. Other folders need uploader rights.
      const canUploadAnywhere = auth.canAccess('all', 'uploader');
      const restricted = !fromCamera && !canUploadAnywhere;
      const requestedGroupId = fromCamera ? null : fields.personalGroupId?.value?.trim() || null;
      if (restricted && requestedGroupId) {
        const ownGroup = await withTenant(auth.orgId, (tx) =>
          tx.personalGroup.findFirst({ where: { id: requestedGroupId, userId: auth.userId } }),
        );
        if (!ownGroup) {
          return reply.status(403).send({
            statusCode: 403,
            error: 'Forbidden',
            message:
              "Restricted: 'user' and 'viewer' rights may only upload into their own personal folder.",
            code: 'INSUFFICIENT_RIGHTS',
          });
        }
      }
      const isPersonal = fromCamera || restricted || fields.isPersonal?.value === 'true';
      const photographer = fields.photographer?.value?.trim() || (isPersonal ? auth.name : null);
      const retentionHoursRaw = fields.retentionHours?.value
        ? Number(fields.retentionHours.value)
        : null;
      const tags = fields.tags?.value
        ? fields.tags.value.split(',').map((t) => t.trim().toLowerCase())
        : [];

      const createdAsset = await withTenant(auth.orgId, async (tx) => {
        let validGroupId: string | null = null;
        let groupRetentionHours: number | null | undefined;
        if (fromCamera || (restricted && !requestedGroupId)) {
          // The first own folder, or a new one the first time a photo is taken.
          const own =
            (await tx.personalGroup.findFirst({
              where: { userId: auth.userId },
              orderBy: { createdAt: 'asc' },
            })) ??
            (await tx.personalGroup.create({
              data: { userId: auth.userId, name: 'Oma kansio', retentionHours: 72 },
            }));
          validGroupId = own.id;
          groupRetentionHours = own.retentionHours;
        } else if (isPersonal && requestedGroupId) {
          const group = await tx.personalGroup.findFirst({
            where: { id: requestedGroupId, userId: auth.userId },
          });
          if (group) {
            validGroupId = group.id;
            groupRetentionHours = group.retentionHours;
          }
        }

        const effectiveRetentionHours =
          retentionHoursRaw && Number.isFinite(retentionHoursRaw) && retentionHoursRaw > 0
            ? Math.floor(retentionHoursRaw)
            : isPersonal
              ? groupRetentionHours === undefined
                ? 72
                : groupRetentionHours
              : null;

        let sequenceNumber: string | null = null;
        if (isPersonal) {
          const personalCount = await tx.asset.count({
            where: { orgId: auth.orgId, uploaderId: auth.userId, isPersonal: true },
          });
          sequenceNumber = String(personalCount + 1).padStart(3, '0');
        }

        // 1. Create asset record
        const asset = await tx.asset.create({
          data: {
            orgId: auth.orgId,
            uploaderId: auth.userId,
            personalGroupId: validGroupId,
            title,
            format,
            kind,
            mimeType,
            fileName,
            fileSizeBytes: BigInt(buffer.length),
            s3OriginalKey: '', // will be set below
            isBrandAsset: isPersonal ? false : isBrandAsset,
            namesPerson: fields.namesPerson?.value === 'true',
            isPersonal,
            photographer,
            sequenceNumber,
            retentionHours: effectiveRetentionHours,
            tags,
            status: 'published',
          },
        });

        const originalKey = buildOriginalKey(auth.orgId, asset.id, fileName);

        // 2. Upload master to S3
        await putObject(originalKey, buffer, mimeType);

        // 3. Update key in DB
        return await tx.asset.update({
          where: { id: asset.id },
          data: { s3OriginalKey: originalKey },
        });
      });

      // 4. Generate variants after outer transaction commits so worker/withTenant sees the asset
      // The original is saved already. If a thumbnail cannot be made, the photo still counts as
      // saved; the response then has no preview, and the error is logged without any user data.
      const variantResult = await processAssetVariants(auth.orgId, createdAsset.id).catch(
        (err: unknown) => {
          request.log.error(
            {
              errorName: err instanceof Error ? err.name : 'UnknownError',
              assetId: createdAsset.id,
            },
            'Thumbnail generation failed after the upload was saved',
          );
          return null;
        },
      );

      const updated = await withTenant(auth.orgId, async (tx) => {
        return await tx.asset.findUnique({
          where: { id: createdAsset.id },
          include: { variants: true },
        });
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
        previewUrl: previewPathFor(updated?.id ?? '', updated?.variants ?? []),
        variants: (updated?.variants || []).map((v) => ({
          ...v,
          fileSizeBytes: v.fileSizeBytes.toString(),
        })),
        variantResult,
      };
    },
  );

  // GET the 320px thumbnail bytes of an asset the caller may see
  app.get(
    '/:id/preview',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description: 'The 320px thumbnail of an asset the caller may see',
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

      const thumb = await withTenant(auth.orgId, async (tx) => {
        const asset = await tx.asset.findUnique({
          where: { id },
          include: { variants: true },
        });
        if (!asset || (asset.isPersonal && asset.uploaderId !== auth.userId)) return null;
        return asset.variants.find((v) => v.variantType === 'thumb_320') ?? null;
      });

      if (!thumb) {
        return reply.status(404).send({ error: 'Preview not found', code: 'NOT_FOUND' });
      }

      const stored = await getObjectBuffer(thumb.s3Key);
      reply.header('Cache-Control', 'private, max-age=300');
      reply.type(stored.contentType || `image/${thumb.format}`);
      return reply.send(stored.buffer);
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

        if (!asset || (asset.isPersonal && asset.uploaderId !== auth.userId)) {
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

        if (!asset || (asset.isPersonal && asset.uploaderId !== auth.userId)) {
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
        const channel = q.channel || 'mcp_download';
        const canvaDesignTitle = q.purpose || `Download started (${variantType})`;

        const log = await tx.assetUsageLog.create({
          data: {
            orgId: auth.orgId,
            assetId: asset.id,
            userId: auth.userId,
            channel,
            canvaDesignId: asset.canvaDesignId || null,
            canvaDesignTitle,
            clientIp: request.ip,
            userAgent: request.headers['user-agent'] || null,
          },
        });

        // Propagate usage to embedded source assets
        if (asset.sourceAssetIds && asset.sourceAssetIds.length > 0) {
          const validSources = await tx.asset.findMany({
            where: { id: { in: asset.sourceAssetIds }, orgId: auth.orgId },
            select: { id: true },
          });
          if (validSources.length > 0) {
            await tx.assetUsageLog.createMany({
              data: validSources.map((src) => ({
                orgId: auth.orgId,
                assetId: src.id,
                userId: auth.userId,
                channel,
                canvaDesignId: asset.canvaDesignId || null,
                canvaDesignTitle,
                clientIp: request.ip,
                userAgent: request.headers['user-agent'] || null,
              })),
            });
          }
        }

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
        namesPerson?: boolean;
        kind?: string;
        creatorEmail?: string;
      };

      const normalizedTags =
        body.tags !== undefined
          ? Array.from(
              new Set(
                body.tags
                  .filter((t): t is string => typeof t === 'string')
                  .map((t) => t.trim().toLowerCase())
                  .filter(Boolean),
              ),
            )
          : undefined;

      return await withTenant(auth.orgId, async (tx) => {
        const asset = await tx.asset.findUnique({
          where: { id },
          include: { variants: true },
        });

        if (!asset || (asset.isPersonal && asset.uploaderId !== auth.userId)) {
          return reply.status(404).send({ error: 'Asset not found', code: 'NOT_FOUND' });
        }

        const updated = await tx.asset.update({
          where: { id },
          data: {
            title: body.title ?? asset.title,
            description: body.description !== undefined ? body.description : asset.description,
            tags: normalizedTags ?? asset.tags,
            status: body.status ?? asset.status,
            isBrandAsset: body.isBrandAsset !== undefined ? body.isBrandAsset : asset.isBrandAsset,
            namesPerson:
              typeof body.namesPerson === 'boolean' ? body.namesPerson : asset.namesPerson,
            kind: body.kind ?? asset.kind,
            creatorEmail:
              body.creatorEmail !== undefined
                ? body.creatorEmail?.trim() || null
                : asset.creatorEmail,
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

  // POST /api/v1/assets/:id/publish — Promote personal capture to shared library
  app.post(
    '/:id/publish',
    {
      preHandler: [requireAuth('all', 'uploader')],
      schema: {
        description: 'Publish a personal capture to the shared parish media library',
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

        if (!asset || (asset.isPersonal && asset.uploaderId !== auth.userId)) {
          return reply.status(404).send({ error: 'Asset not found', code: 'NOT_FOUND' });
        }

        const updated = await tx.asset.update({
          where: { id },
          data: {
            isPersonal: false,
            personalGroupId: null,
            photographer: asset.photographer || auth.name,
            retentionHours: null,
          },
          include: { variants: true },
        });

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
            channel: 'omat_publish',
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

  // POST /api/v1/assets/:id/restore — Restore a soft-deleted personal capture
  app.post(
    '/:id/restore',
    {
      preHandler: [requireAuth('all', 'uploader')],
      schema: {
        description: 'Restore a soft-deleted personal asset back to published status',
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

        if (!asset || !asset.isPersonal || asset.uploaderId !== auth.userId) {
          return reply.status(404).send({ error: 'Asset not found', code: 'NOT_FOUND' });
        }

        const updated = await tx.asset.update({
          where: { id },
          data: {
            status: 'published',
            deletedAt: null,
            retentionHours: null,
          },
          include: { variants: true },
        });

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
      preHandler: [requireAuth('all', 'uploader')],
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

        if (asset.isPersonal) {
          if (asset.uploaderId !== auth.userId && !auth.canAccess('all', 'admin')) {
            return reply.status(403).send({ error: 'Forbidden', code: 'FORBIDDEN' });
          }
        } else if (!auth.canAccess('all', 'editor')) {
          return reply.status(403).send({ error: 'Forbidden', code: 'FORBIDDEN' });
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
