import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../auth.js';
import { withTenant } from '../db.js';

export const usageRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // GET usage history (audit list)
  app.get(
    '/',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description: 'List asset usage history (Canva insertions, downloads, timestamps)',
        tags: ['Usage Logs'],
        querystring: {
          type: 'object',
          properties: {
            assetId: { type: 'string' },
            channel: { type: 'string' },
            limit: { type: 'integer', default: 50 },
          },
        },
      },
    },
    async (request) => {
      const auth = request.auth!;
      const q = request.query as { assetId?: string; channel?: string; limit?: number };
      const limit = Math.min(100, Math.max(1, Number(q.limit) || 50));

      return await withTenant(auth.orgId, async (tx) => {
        const where: Record<string, unknown> = { orgId: auth.orgId };
        if (q.assetId) where.assetId = q.assetId;
        if (q.channel) where.channel = q.channel;

        const logs = await tx.assetUsageLog.findMany({
          where,
          take: limit,
          orderBy: { timestamp: 'desc' },
          include: {
            asset: {
              select: {
                id: true,
                title: true,
                format: true,
                kind: true,
              },
            },
            user: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        });

        return {
          logs: logs.map((l) => ({
            id: l.id,
            assetId: l.assetId,
            assetTitle: l.asset?.title,
            assetFormat: l.asset?.format,
            channel: l.channel,
            canvaDesignId: l.canvaDesignId,
            canvaDesignTitle: l.canvaDesignTitle,
            userName: l.user?.name || 'Canva User',
            userEmail: l.user?.email,
            notified: l.notified,
            timestamp: l.timestamp.toISOString(),
          })),
        };
      });
    },
  );
};
