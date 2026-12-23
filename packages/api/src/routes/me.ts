import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { requireAuthenticated, type RightsLevel } from '../auth.js';
import { withTenant } from '../db.js';

const LEVEL_RANK: Record<RightsLevel, number> = {
  viewer: 1,
  user: 2,
  uploader: 3,
  editor: 4,
  admin: 5,
};

export const meRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // GET /api/v1/me — The signed-in person in the active parish, as the server sees them.
  app.get(
    '/',
    {
      preHandler: [requireAuthenticated()],
      schema: {
        description: 'The authenticated person and their highest right in the active parish',
        tags: ['Me'],
      },
    },
    async (request) => {
      const auth = request.auth!;
      // No organization for this parish means no tenant to read: show the slug instead.
      const org = auth.orgId
        ? await withTenant(auth.orgId, (tx) =>
            tx.organization.findUnique({ where: { id: auth.orgId }, select: { name: true } }),
          )
        : null;

      // Highest right that applies to this parish. A right with no parish applies everywhere.
      let best: RightsLevel | null = null;
      for (const right of auth.rights) {
        if (right.parish !== null && right.parish.toLowerCase() !== auth.parishSlug) continue;
        if (best === null || LEVEL_RANK[right.level] > LEVEL_RANK[best]) best = right.level;
      }
      const role: RightsLevel = auth.isSuperuser ? 'admin' : (best ?? 'viewer');

      return {
        id: auth.userId,
        name: auth.name,
        email: auth.email,
        role,
        isSuperAdmin: auth.isSuperuser,
        parishSlug: auth.parishSlug,
        parishName: org?.name ?? auth.parishSlug,
      };
    },
  );
};
