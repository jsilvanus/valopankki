import type { FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../auth.js';
import { assetIdPattern, canvaAssetName, CLEARANCE_FORMATS } from '../clearance-contract.js';

interface CheckBody {
  assetIds?: unknown;
}

/**
 * Clearance check (stub). Always answers green for well-formed, tenant-prefixed IDs.
 * GET lists the usage formats. POST takes only asset IDs.
 */
export const clearanceRoutes: FastifyPluginAsync = async (app) => {
  app.get(
    '/formats',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        tags: ['clearance'],
        summary: 'List the usage formats a clearance check can cover',
      },
    },
    async () => ({ formats: CLEARANCE_FORMATS }),
  );

  app.post<{ Body: CheckBody }>(
    '/check',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        tags: ['clearance'],
        summary: 'Check assets for clearance (stub: always green)',
        body: {
          type: 'object',
          required: ['assetIds'],
          additionalProperties: false,
          properties: {
            assetIds: {
              type: 'array',
              minItems: 1,
              maxItems: 200,
              items: { type: 'string', maxLength: 128 },
            },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const slug = auth.parishSlug;
      const pattern = assetIdPattern(slug);
      const assetIds = request.body.assetIds as string[];
      const invalid = assetIds.filter((id) => !pattern.test(id));
      if (invalid.length > 0) {
        reply.code(422);
        return {
          error: {
            code: 'INVALID_ASSET_ID',
            message: `Asset IDs must start with the tenant slug "${slug}-" followed by a UUID.`,
            invalidIds: invalid,
          },
        };
      }
      return {
        stub: true,
        checkedAt: new Date().toISOString(),
        results: assetIds.map((assetId) => ({
          assetId,
          status: 'green',
          canvaName: canvaAssetName(slug, assetId),
        })),
      };
    },
  );
};
