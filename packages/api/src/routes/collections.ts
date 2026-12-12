import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../auth.js';
import { withTenant } from '../db.js';

export const collectionRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  const resourceSpaceUrl = process.env.RESOURCESPACE_URL?.trim();

  app.get(
    '/resources/status',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description: 'Report whether the church ResourceSpace integration is configured',
        tags: ['Collections'],
      },
    },
    async () => ({
      configured: Boolean(resourceSpaceUrl),
      provider: 'ResourceSpace',
    }),
  );

  app.post(
    '/resources/sync',
    {
      preHandler: [requireAuth('all', 'editor')],
      schema: {
        description: 'Check and fetch official church assets from the configured ResourceSpace',
        tags: ['Collections'],
      },
    },
    async (_request, reply) => {
      if (!resourceSpaceUrl) {
        return reply.status(503).send({
          error: 'ResourceSpace is not configured',
          code: 'RESOURCESPACE_NOT_CONFIGURED',
        });
      }

      const apiUser = process.env.RESOURCESPACE_API_USER?.trim();
      const apiKey = process.env.RESOURCESPACE_API_KEY?.trim();
      const endpoint = new URL('/api/search.php', resourceSpaceUrl);
      endpoint.searchParams.set('search', '');
      endpoint.searchParams.set('archive', '0');
      endpoint.searchParams.set('per_page', '100');
      endpoint.searchParams.set('get_data', 'true');
      if (apiUser) endpoint.searchParams.set('user', apiUser);
      if (apiKey) endpoint.searchParams.set('private_key', apiKey);

      try {
        const response = await fetch(endpoint, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(15_000),
        });
        if (!response.ok) {
          return reply.status(502).send({
            error: `ResourceSpace returned HTTP ${response.status}`,
            code: 'RESOURCESPACE_FETCH_FAILED',
          });
        }

        const payload: unknown = await response.json().catch(() => null);
        const count = Array.isArray(payload) ? payload.length : null;
        return {
          success: true,
          provider: 'ResourceSpace',
          resourceCount: count,
        };
      } catch (error) {
        return reply.status(502).send({
          error: error instanceof Error ? error.message : 'ResourceSpace fetch failed',
          code: 'RESOURCESPACE_FETCH_FAILED',
        });
      }
    },
  );

  // GET collections
  app.get(
    '/',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description: 'List collections and graphic bundles',
        tags: ['Collections'],
      },
    },
    async (request) => {
      const auth = request.auth!;
      return await withTenant(auth.orgId, async (tx) => {
        const collections = await tx.collection.findMany({
          where: { orgId: auth.orgId },
          include: {
            _count: { select: { assets: true } },
          },
        });

        return collections.map((c) => ({
          ...c,
          assetCount: c._count.assets,
        }));
      });
    },
  );

  // POST create collection
  app.post(
    '/',
    {
      preHandler: [requireAuth('all', 'editor')],
      schema: {
        description: 'Create a new collection or brand kit category',
        tags: ['Collections'],
        body: {
          type: 'object',
          required: ['name'],
          properties: {
            name: { type: 'string' },
            type: { type: 'string', default: 'curated' },
            description: { type: 'string' },
          },
        },
      },
    },
    async (request) => {
      const auth = request.auth!;
      const body = request.body as { name: string; type?: string; description?: string };

      return await withTenant(auth.orgId, async (tx) => {
        return await tx.collection.create({
          data: {
            orgId: auth.orgId,
            name: body.name,
            type: body.type || 'curated',
            description: body.description || null,
          },
        });
      });
    },
  );

  // POST add asset to collection
  app.post(
    '/:collectionId/assets/:assetId',
    {
      preHandler: [requireAuth('all', 'editor')],
      schema: {
        description: 'Add an asset to a collection',
        tags: ['Collections'],
        params: {
          type: 'object',
          required: ['collectionId', 'assetId'],
          properties: {
            collectionId: { type: 'string' },
            assetId: { type: 'string' },
          },
        },
      },
    },
    async (request) => {
      const auth = request.auth!;
      const { collectionId, assetId } = request.params as { collectionId: string; assetId: string };

      return await withTenant(auth.orgId, async (tx) => {
        return await tx.collectionAsset.upsert({
          where: {
            collectionId_assetId: {
              collectionId,
              assetId,
            },
          },
          create: {
            collectionId,
            assetId,
          },
          update: {},
        });
      });
    },
  );
};
