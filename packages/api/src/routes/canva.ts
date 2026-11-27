import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../auth.js';
import { withTenant } from '../db.js';
import { getPresignedDownloadUrl, getObjectBuffer } from '../storage.js';
import { dispatchNotification } from '../notifications/dispatcher.js';

export const canvaRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // All canva routes require viewer auth
  app.addHook('preHandler', requireAuth('all', 'viewer'));

  // 1. GET /api/canva/v1/brand-kit
  app.get(
    '/brand-kit',
    {
      schema: {
        description: 'Get parish brand kit details, logos, and color codes for Canva',
        tags: ['Canva API'],
        response: {
          200: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              parishName: { type: 'string' },
              parishSlug: { type: 'string' },
              colors: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    hex: { type: 'string' },
                    role: { type: 'string' },
                  },
                },
              },
              fonts: { type: 'array', items: { type: 'object', additionalProperties: true } },
              logos: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    assetId: { type: 'string' },
                    title: { type: 'string' },
                    format: { type: 'string' },
                    mimeType: { type: 'string' },
                    thumbnailUrl: { type: 'string' },
                    useUrl: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
    },
    async (request) => {
      const auth = request.auth!;
      return await withTenant(auth.orgId, async (tx) => {
        let brandKit = await tx.brandKit.findFirst({
          where: { orgId: auth.orgId, active: true },
        });

        if (!brandKit) {
          brandKit = await tx.brandKit.create({
            data: {
              orgId: auth.orgId,
              name: `${auth.parishSlug} Pääbrändi`,
              primaryColors: ['#0D2C54', '#F4B41A', '#F8F9FA'],
              fonts: [
                { name: 'Otsikot', family: 'Lora', style: 'serif' },
                { name: 'Leipäteksti', family: 'Inter', style: 'sans-serif' },
              ],
            },
          });
        }

        // Fetch brand logos
        const logos = await tx.asset.findMany({
          where: {
            orgId: auth.orgId,
            isBrandAsset: true,
            status: 'published',
          },
          take: 10,
        });

        const baseUrl = `${request.protocol}://${request.hostname}`;

        return {
          id: brandKit.id,
          parishName: `${auth.parishSlug.charAt(0).toUpperCase() + auth.parishSlug.slice(1)}n seurakunta`,
          parishSlug: auth.parishSlug,
          colors: (brandKit.primaryColors || []).map((hex, i) => ({
            name: i === 0 ? 'Pääväri' : i === 1 ? 'Korosteväri' : 'Taustaväri',
            hex,
            role: i === 0 ? 'primary' : i === 1 ? 'secondary' : 'background',
          })),
          fonts: Array.isArray(brandKit.fonts) ? brandKit.fonts : [],
          logos: logos.map((l) => ({
            assetId: l.id,
            title: l.title,
            format: l.format,
            mimeType: l.mimeType,
            thumbnailUrl: `${baseUrl}/api/canva/v1/assets/${l.id}/thumbnail`,
            useUrl: `${baseUrl}/api/canva/v1/assets/${l.id}/use`,
          })),
        };
      });
    },
  );

  // 2. GET /api/canva/v1/collections
  app.get(
    '/collections',
    {
      schema: {
        description: 'List collections and graphic bundles for Canva',
        tags: ['Canva API'],
        querystring: {
          type: 'object',
          properties: {
            type: { type: 'string' },
          },
        },
      },
    },
    async (request) => {
      const auth = request.auth!;
      const query = request.query as { type?: string };

      return await withTenant(auth.orgId, async (tx) => {
        const where: Record<string, unknown> = { orgId: auth.orgId };
        if (query.type && query.type !== 'all') {
          where.type = query.type;
        }

        const collections = await tx.collection.findMany({
          where,
          include: {
            _count: { select: { assets: true } },
          },
        });

        const baseUrl = `${request.protocol}://${request.hostname}`;

        return {
          collections: collections.map((c) => ({
            id: c.id,
            name: c.name,
            type: c.type,
            assetCount: c._count.assets,
            coverThumbnailUrl: `${baseUrl}/api/canva/v1/collections/${c.id}/cover`,
          })),
        };
      });
    },
  );

  // 3. GET /api/canva/v1/assets
  app.get(
    '/assets',
    {
      schema: {
        description: 'Browse and search assets in Canva sidebar media grid',
        tags: ['Canva API'],
        querystring: {
          type: 'object',
          properties: {
            search: { type: 'string' },
            kind: { type: 'string' },
            format: { type: 'string' },
            collectionId: { type: 'string' },
            brandKitOnly: { type: 'boolean' },
            page: { type: 'integer', default: 1 },
            limit: { type: 'integer', default: 20 },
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
        collectionId?: string;
        brandKitOnly?: boolean | string;
        page?: number;
        limit?: number;
      };

      const page = Math.max(1, Number(q.page) || 1);
      const limit = Math.min(50, Math.max(1, Number(q.limit) || 20));
      const skip = (page - 1) * limit;

      return await withTenant(auth.orgId, async (tx) => {
        const where: Record<string, unknown> = {
          orgId: auth.orgId,
          status: 'published',
          isPersonal: false,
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
        if (q.brandKitOnly === true || q.brandKitOnly === 'true') where.isBrandAsset = true;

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
          }),
          tx.asset.count({ where }),
        ]);

        const baseUrl = `${request.protocol}://${request.hostname}`;

        return {
          items: items.map((a) => ({
            id: a.id,
            title: a.title,
            kind: a.kind,
            format: a.format,
            mimeType: a.mimeType,
            isBrandAsset: a.isBrandAsset,
            width: a.width,
            height: a.height,
            aspectRatio: a.aspectRatio,
            tags: a.tags,
            dominantColors: a.dominantColors,
            thumbnailUrl: `${baseUrl}/api/canva/v1/assets/${a.id}/thumbnail`,
            useUrl: `${baseUrl}/api/canva/v1/assets/${a.id}/use`,
            createdAt: a.createdAt.toISOString(),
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

  // 4. GET /api/canva/v1/assets/:id/thumbnail
  app.get(
    '/assets/:id/thumbnail',
    {
      schema: {
        description: 'Cached fast thumbnail for Canva media grid (320px)',
        tags: ['Canva API'],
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
        const variant = await tx.assetVariant.findFirst({
          where: { assetId: id, variantType: 'thumb_320' },
        });

        const key = variant?.s3Key || (await tx.asset.findUnique({ where: { id } }))?.s3OriginalKey;
        if (!key) {
          return reply.status(404).send({ error: 'Thumbnail not found', code: 'NOT_FOUND' });
        }

        const { buffer, contentType } = await getObjectBuffer(key);

        reply
          .header('Content-Type', contentType || 'image/webp')
          .header('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800')
          .send(buffer);
      });
    },
  );

  // 5. POST /api/canva/v1/assets/:id/use (Insert & Record Usage)
  app.post(
    '/assets/:id/use',
    {
      preHandler: [requireAuth('all', 'user')],
      schema: {
        description: 'Records asset usage in Canva and returns download URL for insertion',
        tags: ['Canva API'],
        params: {
          type: 'object',
          properties: { id: { type: 'string' } },
          required: ['id'],
        },
        body: {
          type: 'object',
          properties: {
            canvaDesignId: { type: 'string' },
            canvaDesignTitle: { type: 'string' },
            channel: { type: 'string', default: 'canva' },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };
      const body = (request.body || {}) as {
        canvaDesignId?: string;
        canvaDesignTitle?: string;
        channel?: string;
      };

      return await withTenant(auth.orgId, async (tx) => {
        const asset = await tx.asset.findUnique({
          where: { id },
        });

        if (!asset || asset.status === 'withdrawn') {
          return reply
            .status(404)
            .send({ error: 'Asset not found or withdrawn', code: 'ASSET_NOT_FOUND' });
        }

        // 1. Record immutable usage log
        const log = await tx.assetUsageLog.create({
          data: {
            orgId: auth.orgId,
            assetId: asset.id,
            userId: auth.userId,
            channel: body.channel || 'canva',
            canvaDesignId: body.canvaDesignId || null,
            canvaDesignTitle: body.canvaDesignTitle || null,
            clientIp: request.ip,
            userAgent: request.headers['user-agent'] || null,
          },
        });

        // 2. Generate presigned download URL for Canva to fetch original master
        const downloadUrl = await getPresignedDownloadUrl(asset.s3OriginalKey, 900);

        dispatchNotification(auth.orgId, 'asset.used', {
          asset: {
            id: asset.id,
            title: asset.title,
            format: asset.format,
            kind: asset.kind,
          },
          context: {
            channel: body.channel || 'canva',
            userId: auth.userId,
            clientIp: request.ip,
            ...(body.canvaDesignId ? { canvaDesignId: body.canvaDesignId } : {}),
            ...(body.canvaDesignTitle ? { canvaDesignTitle: body.canvaDesignTitle } : {}),
          },
        }).catch(() => {});

        return {
          usageId: log.id,
          asset: {
            id: asset.id,
            title: asset.title,
            format: asset.format,
            mimeType: asset.mimeType,
            width: asset.width,
            height: asset.height,
            downloadUrl,
          },
          recordedAt: log.timestamp.toISOString(),
        };
      });
    },
  );
};
