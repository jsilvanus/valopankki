import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../auth.js';
import { withTenant } from '../db.js';

export const collectionRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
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
