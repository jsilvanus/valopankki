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

function highestLevel(rights: { level: RightsLevel }[]): RightsLevel | null {
  let best: RightsLevel | null = null;
  for (const right of rights) {
    if (best === null || LEVEL_RANK[right.level] > LEVEL_RANK[best]) best = right.level;
  }
  return best;
}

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

      // The rights that apply to this parish. A right with no parish applies everywhere.
      const parishRights = auth.rights.filter(
        (right) => right.parish === null || right.parish.toLowerCase() === auth.parishSlug,
      );
      // `role` is the parish-wide level: only rights on all collections count. A right for one
      // collection must not make the person an admin everywhere.
      const parishWide = parishRights.filter((right) => right.collection.toLowerCase() === 'all');
      const role: RightsLevel = auth.isSuperuser ? 'admin' : (highestLevel(parishWide) ?? 'viewer');
      // The level per named collection, so a page can show edit controls only where they apply.
      const collectionRoles: Record<string, RightsLevel> = {};
      for (const right of parishRights) {
        const name = right.collection.toLowerCase();
        if (name === 'all') continue;
        const current = collectionRoles[name];
        if (!current || LEVEL_RANK[right.level] > LEVEL_RANK[current]) {
          collectionRoles[name] = right.level;
        }
      }

      return {
        id: auth.userId,
        name: auth.name,
        email: auth.email,
        role,
        collectionRoles,
        isSuperAdmin: auth.isSuperuser,
        parishSlug: auth.parishSlug,
        parishName: org?.name ?? auth.parishSlug,
      };
    },
  );
};
