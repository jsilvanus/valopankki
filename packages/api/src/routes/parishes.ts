import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { parishSlugsFromRights, requireAuthenticated } from '../auth.js';
import { prisma } from '../db.js';

/**
 * Parishes the caller may work in, from the parish-scoped rights in their Tunnus groups.
 * A parish is listed when a right names it at viewer level or above, in any collection.
 * Universal rights (no parish) add nothing here. Superusers see every parish.
 */
export const parishRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  app.get(
    '/mine',
    {
      preHandler: [requireAuthenticated()],
      schema: {
        description:
          'Parishes the caller has rights in (slug and name). Use the slug as the X-Parish-Slug header.',
        tags: ['Parishes'],
      },
    },
    async (request) => {
      const auth = request.auth!;
      const slugs = auth.isSuperuser
        ? (await prisma.organization.findMany({ select: { slug: true } })).map((o) => o.slug)
        : parishSlugsFromRights(auth.rights);

      if (slugs.length === 0) return { parishes: [] };

      const orgs = await prisma.organization.findMany({
        where: { slug: { in: slugs } },
        select: { slug: true, name: true },
        orderBy: { slug: 'asc' },
      });
      const names = new Map(orgs.map((o) => [o.slug, o.name]));
      return {
        parishes: [...new Set(slugs)].sort().map((slug) => ({
          slug,
          name: names.get(slug) ?? slug,
        })),
      };
    },
  );
};
