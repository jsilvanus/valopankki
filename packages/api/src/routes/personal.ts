import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../auth.js';
import { prisma } from '../db.js';
import { sweepExpiredPersonalAssets } from '../services/personalRetention.js';

export const personalRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // GET /api/v1/personal/groups — List current user's personal capture groups
  app.get(
    '/groups',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description: "List the authenticated user's personal capture groups",
        tags: ['Personal'],
      },
    },
    async (request) => {
      const auth = request.auth!;
      await sweepExpiredPersonalAssets(auth.orgId, auth.userId);
      const groups = await prisma.personalGroup.findMany({
        where: { userId: auth.userId },
        orderBy: { createdAt: 'asc' },
        include: {
          _count: {
            select: {
              assets: {
                where: { isPersonal: true, status: 'published' },
              },
            },
          },
        },
      });

      return {
        items: groups.map((g) => ({
          id: g.id,
          name: g.name,
          description: g.description ?? undefined,
          retentionHours: g.retentionHours,
          itemCount: g._count.assets,
          createdAt: g.createdAt.toISOString(),
        })),
      };
    },
  );

  // POST /api/v1/personal/groups — Create a personal capture group
  app.post(
    '/groups',
    {
      preHandler: [requireAuth('all', 'uploader')],
      schema: {
        description: 'Create a new personal capture group for the authenticated user',
        tags: ['Personal'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const body = (request.body || {}) as {
        name?: string;
        description?: string;
        retentionHours?: number | null;
      };

      const name = body.name?.trim();
      if (!name) {
        return reply.status(400).send({ error: 'Group name is required', code: 'NAME_REQUIRED' });
      }

      const retentionHours =
        body.retentionHours === null
          ? null
          : typeof body.retentionHours === 'number' && body.retentionHours > 0
            ? Math.min(8760, Math.floor(body.retentionHours))
            : 72;

      const created = await prisma.personalGroup.create({
        data: {
          userId: auth.userId,
          name,
          description: body.description?.trim() || null,
          retentionHours,
        },
      });

      return reply.status(201).send({
        id: created.id,
        name: created.name,
        description: created.description ?? undefined,
        retentionHours: created.retentionHours,
        itemCount: 0,
        createdAt: created.createdAt.toISOString(),
      });
    },
  );

  // PATCH /api/v1/personal/groups/:id — Update a personal group owned by the user
  app.patch(
    '/groups/:id',
    {
      preHandler: [requireAuth('all', 'uploader')],
      schema: {
        description: 'Update a personal capture group owned by the authenticated user',
        tags: ['Personal'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };
      const body = (request.body || {}) as {
        name?: string;
        description?: string;
        retentionHours?: number | null;
      };

      const existing = await prisma.personalGroup.findFirst({
        where: { id, userId: auth.userId },
      });

      if (!existing) {
        return reply.status(404).send({ error: 'Personal group not found', code: 'NOT_FOUND' });
      }

      const updated = await prisma.personalGroup.update({
        where: { id },
        data: {
          name: body.name?.trim() || existing.name,
          description:
            body.description !== undefined
              ? body.description?.trim() || null
              : existing.description,
          retentionHours:
            body.retentionHours === null
              ? null
              : typeof body.retentionHours === 'number' && body.retentionHours > 0
                ? Math.min(8760, Math.floor(body.retentionHours))
                : existing.retentionHours,
        },
        include: {
          _count: {
            select: {
              assets: {
                where: { isPersonal: true, status: { not: 'pending_deletion' } },
              },
            },
          },
        },
      });

      return {
        id: updated.id,
        name: updated.name,
        description: updated.description ?? undefined,
        retentionHours: updated.retentionHours,
        itemCount: updated._count.assets,
        createdAt: updated.createdAt.toISOString(),
      };
    },
  );

  // DELETE /api/v1/personal/groups/:id — Delete a personal group owned by the user
  app.delete(
    '/groups/:id',
    {
      preHandler: [requireAuth('all', 'uploader')],
      schema: {
        description: 'Delete a personal capture group owned by the authenticated user',
        tags: ['Personal'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };

      const existing = await prisma.personalGroup.findFirst({
        where: { id, userId: auth.userId },
      });

      if (!existing) {
        return reply.status(404).send({ error: 'Personal group not found', code: 'NOT_FOUND' });
      }

      await prisma.personalGroup.delete({ where: { id } });
      return { success: true, deletedId: id };
    },
  );
};
