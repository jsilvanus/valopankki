import { isAllowedParishSlug } from '../auth.js';
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { requireSuperuser } from '../auth.js';
import { withTenant } from '../db.js';
import { PLATFORM_TOOLS_OFF_MESSAGE, platformPrisma } from '../platformDb.js';
import type { PrismaClient } from '@prisma/client';

export const adminRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // All admin routes require superuser privilege
  app.addHook('preHandler', requireSuperuser());
  // The platform tools use the platform database login. Off when it is not configured.
  app.addHook('preHandler', async (_request, reply) => {
    if (!platformPrisma()) {
      return reply.status(503).send({
        statusCode: 503,
        error: 'Service Unavailable',
        message: PLATFORM_TOOLS_OFF_MESSAGE,
        code: 'PLATFORM_TOOLS_OFF',
      });
    }
  });
  const db = (): PrismaClient => platformPrisma() as PrismaClient;

  // GET /api/v1/admin/tenants — List all organizations and their statistics
  app.get(
    '/tenants',
    {
      schema: {
        description: 'Superuser: List all parish organizations and system stats',
        tags: ['Superuser / Tenant Control'],
      },
    },
    async () => {
      const orgs = await db().organization.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          _count: {
            select: {
              assets: true,
              members: true,
              usageLogs: true,
              notificationHooks: true,
            },
          },
          brandKits: {
            where: { active: true },
            take: 1,
            select: {
              id: true,
              name: true,
              primaryColors: true,
            },
          },
        },
      });

      // Calculate total storage bytes per organization
      const storageAggs = await db().asset.groupBy({
        by: ['orgId'],
        _sum: {
          fileSizeBytes: true,
        },
      });

      const storageMap = new Map<string, number>();
      for (const item of storageAggs) {
        storageMap.set(item.orgId, Number(item._sum.fileSizeBytes || 0));
      }

      return orgs.map((org) => ({
        id: org.id,
        name: org.name,
        slug: org.slug,
        createdAt: org.createdAt,
        updatedAt: org.updatedAt,
        assetCount: org._count.assets,
        memberCount: org._count.members,
        usageCount: org._count.usageLogs,
        webhookCount: org._count.notificationHooks,
        storageBytes: storageMap.get(org.id) || 0,
        brandKit: org.brandKits[0] || null,
      }));
    },
  );

  // POST /api/v1/admin/tenants — Create a new organization tenant
  app.post(
    '/tenants',
    {
      schema: {
        description: 'Superuser: Provision a new parish organization tenant',
        tags: ['Superuser / Tenant Control'],
      },
    },
    async (request, reply) => {
      const body = request.body as {
        name: string;
        slug: string;
        primaryColors?: string[];
      };

      if (!body.name || !body.slug) {
        return reply.status(400).send({
          statusCode: 400,
          error: 'Bad Request',
          message: 'name and slug are required fields',
        });
      }

      const cleanSlug = body.slug
        .toLowerCase()
        .trim()
        .replace(/[^a-z0-9_-]/g, '-');
      if (!isAllowedParishSlug(cleanSlug)) {
        return reply.status(400).send({
          statusCode: 400,
          error: 'Bad Request',
          message: `The slug '${cleanSlug}' is reserved; choose another`,
          code: 'INVALID_SLUG',
        });
      }

      const existing = await db().organization.findUnique({
        where: { slug: cleanSlug },
      });

      if (existing) {
        return reply.status(409).send({
          statusCode: 409,
          error: 'Conflict',
          message: `Organization with slug '${cleanSlug}' already exists`,
        });
      }

      // Create organization and initialize default BrandKit
      const org = await db().organization.create({
        data: {
          name: body.name.trim(),
          slug: cleanSlug,
        },
      });

      // Initialize default brand kit under tenant context
      await withTenant(
        org.id,
        async (tx) => {
          await tx.brandKit.create({
            data: {
              orgId: org.id,
              name: `${org.name} Pääbrändi`,
              primaryColors: body.primaryColors || ['#0D2C54', '#F4B41A', '#F8F9FA'],
              fonts: [
                { name: 'Cinzel', role: 'heading' },
                { name: 'Inter', role: 'body' },
              ],
              guidelines:
                'Käytä virallisia seurakuntavärejä ja suojattuja logoja kaikessa viestinnässä.',
            },
          });
        },
        db(),
      );

      return reply.status(201).send(org);
    },
  );

  // GET /api/v1/admin/tenants/:slug — Get single organization details
  app.get(
    '/tenants/:slug',
    {
      schema: {
        description: 'Superuser: Get organization details by slug',
        tags: ['Superuser / Tenant Control'],
      },
    },
    async (request, reply) => {
      const { slug } = request.params as { slug: string };
      const org = await db().organization.findUnique({
        where: { slug: slug.toLowerCase() },
        include: {
          _count: {
            select: {
              assets: true,
              members: true,
              usageLogs: true,
              notificationHooks: true,
            },
          },
          brandKits: true,
          notificationHooks: true,
        },
      });

      if (!org) {
        return reply.status(404).send({
          statusCode: 404,
          error: 'Not Found',
          message: `Organization '${slug}' not found`,
        });
      }

      const storageAgg = await db().asset.aggregate({
        where: { orgId: org.id },
        _sum: { fileSizeBytes: true },
      });

      return {
        ...org,
        storageBytes: Number(storageAgg._sum.fileSizeBytes || 0),
      };
    },
  );

  // PUT /api/v1/admin/tenants/:slug — Update organization
  app.put(
    '/tenants/:slug',
    {
      schema: {
        description: 'Superuser: Update organization name or slug',
        tags: ['Superuser / Tenant Control'],
      },
    },
    async (request, reply) => {
      const { slug } = request.params as { slug: string };
      const body = request.body as { name?: string; slug?: string };

      const existing = await db().organization.findUnique({
        where: { slug: slug.toLowerCase() },
      });

      if (!existing) {
        return reply.status(404).send({
          statusCode: 404,
          error: 'Not Found',
          message: `Organization '${slug}' not found`,
        });
      }

      // The same slug rule as the sign-in path, so a renamed parish can always be reached.
      const newSlug = body.slug ? body.slug.toLowerCase().trim() : existing.slug;
      if (!isAllowedParishSlug(newSlug)) {
        return reply.status(400).send({
          statusCode: 400,
          error: 'Bad Request',
          message:
            'Slug may contain only lower-case letters, digits, "_" and "-" (1 to 100 characters)',
          code: 'INVALID_SLUG',
        });
      }

      const updated = await db().organization.update({
        where: { id: existing.id },
        data: {
          name: body.name ?? existing.name,
          slug: newSlug,
        },
      });

      return updated;
    },
  );

  // DELETE /api/v1/admin/tenants/:slug — Delete organization
  app.delete(
    '/tenants/:slug',
    {
      schema: {
        description: 'Superuser: Delete an organization and its resources',
        tags: ['Superuser / Tenant Control'],
      },
    },
    async (request, reply) => {
      const { slug } = request.params as { slug: string };

      const existing = await db().organization.findUnique({
        where: { slug: slug.toLowerCase() },
      });

      if (!existing) {
        return reply.status(404).send({
          statusCode: 404,
          error: 'Not Found',
          message: `Organization '${slug}' not found`,
        });
      }

      await db().organization.delete({
        where: { id: existing.id },
      });

      return { success: true, deletedSlug: slug };
    },
  );

  // GET /api/v1/admin/stats — Overall platform statistics
  app.get(
    '/stats',
    {
      schema: {
        description: 'Superuser: Platform-wide summary statistics',
        tags: ['Superuser / Tenant Control'],
      },
    },
    async () => {
      const [orgsCount, assetsCount, usagesCount, deliveriesCount, storageAgg] = await Promise.all([
        db().organization.count(),
        db().asset.count(),
        db().assetUsageLog.count(),
        db().notificationDelivery.count(),
        db().asset.aggregate({ _sum: { fileSizeBytes: true } }),
      ]);

      return {
        totalTenants: orgsCount,
        totalAssets: assetsCount,
        totalUsages: usagesCount,
        totalWebhookDeliveries: deliveriesCount,
        totalStorageBytes: Number(storageAgg._sum.fileSizeBytes || 0),
      };
    },
  );
};
