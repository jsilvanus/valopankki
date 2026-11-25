import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../auth.js';
import { withTenant } from '../db.js';
import { dispatchNotification, type NotificationEvent } from '../notifications/dispatcher.js';

export const notificationRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // Notification hooks management requires editor or admin rights
  app.addHook('preHandler', requireAuth('brand', 'editor'));

  // GET /api/v1/notifications/hooks — List notification hooks for tenant
  app.get(
    '/hooks',
    {
      schema: {
        description: 'List active notification webhook hooks for the current tenant',
        tags: ['Notification Hooks'],
      },
    },
    async (request) => {
      const auth = request.auth!;
      return await withTenant(auth.orgId, async (tx) => {
        return await tx.notificationHook.findMany({
          where: { orgId: auth.orgId },
          orderBy: { createdAt: 'desc' },
          include: {
            _count: {
              select: { deliveries: true },
            },
          },
        });
      });
    },
  );

  // POST /api/v1/notifications/hooks — Create a notification hook
  app.post(
    '/hooks',
    {
      schema: {
        description: 'Register a new webhook notification hook for asset events',
        tags: ['Notification Hooks'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const body = request.body as {
        name: string;
        url: string;
        events?: string[];
        secret?: string;
      };

      if (!body.name || !body.url) {
        return reply.status(400).send({
          statusCode: 400,
          error: 'Bad Request',
          message: 'name and url are required fields',
        });
      }

      // Validate URL
      try {
        new URL(body.url);
      } catch {
        return reply.status(400).send({
          statusCode: 400,
          error: 'Bad Request',
          message: 'Invalid webhook URL',
        });
      }

      const validEvents: NotificationEvent[] = [
        'asset.created',
        'asset.updated',
        'asset.deleted',
        'asset.used',
      ];

      const events =
        Array.isArray(body.events) && body.events.length > 0
          ? body.events.filter((e) => validEvents.includes(e as NotificationEvent) || e === '*')
          : validEvents;

      const hook = await withTenant(auth.orgId, async (tx) => {
        return await tx.notificationHook.create({
          data: {
            orgId: auth.orgId,
            name: body.name.trim(),
            url: body.url.trim(),
            events,
            secret: body.secret?.trim() || null,
          },
        });
      });

      return reply.status(201).send(hook);
    },
  );

  // PUT /api/v1/notifications/hooks/:id — Update a notification hook
  app.put(
    '/hooks/:id',
    {
      schema: {
        description: 'Update webhook configuration or active status',
        tags: ['Notification Hooks'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };
      const body = request.body as {
        name?: string;
        url?: string;
        events?: string[];
        secret?: string;
        active?: boolean;
      };

      const updated = await withTenant(auth.orgId, async (tx) => {
        const existing = await tx.notificationHook.findFirst({
          where: { id, orgId: auth.orgId },
        });

        if (!existing) return null;

        return await tx.notificationHook.update({
          where: { id },
          data: {
            name: body.name ?? existing.name,
            url: body.url ?? existing.url,
            events: body.events ?? existing.events,
            secret:
              body.secret !== undefined
                ? body.secret
                  ? body.secret.trim()
                  : null
                : existing.secret,
            active: body.active !== undefined ? body.active : existing.active,
          },
        });
      });

      if (!updated) {
        return reply.status(404).send({
          statusCode: 404,
          error: 'Not Found',
          message: 'Notification hook not found',
        });
      }

      return updated;
    },
  );

  // DELETE /api/v1/notifications/hooks/:id — Delete a notification hook
  app.delete(
    '/hooks/:id',
    {
      schema: {
        description: 'Delete a webhook notification hook',
        tags: ['Notification Hooks'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };

      const deleted = await withTenant(auth.orgId, async (tx) => {
        const existing = await tx.notificationHook.findFirst({
          where: { id, orgId: auth.orgId },
        });

        if (!existing) return null;

        await tx.notificationHook.delete({ where: { id } });
        return true;
      });

      if (!deleted) {
        return reply.status(404).send({
          statusCode: 404,
          error: 'Not Found',
          message: 'Notification hook not found',
        });
      }

      return { success: true, deletedId: id };
    },
  );

  // POST /api/v1/notifications/hooks/:id/test — Trigger a test notification
  app.post(
    '/hooks/:id/test',
    {
      schema: {
        description: 'Send a test notification event to a specific webhook',
        tags: ['Notification Hooks'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };
      const body = (request.body as { event?: NotificationEvent }) || {};

      const testEvent = body.event || 'asset.used';

      const results = await dispatchNotification(auth.orgId, testEvent, {
        asset: {
          id: 'test-asset-001',
          title: 'Riihimäen seurakunnan koetiedosto',
          format: 'svg',
          kind: 'logo',
          fileName: 'test-logo.svg',
          fileSizeBytes: 2048,
          tags: ['testi', 'ilmoitus'],
        },
        context: {
          channel: 'test_notification',
          userId: auth.userId,
          clientIp: request.ip,
          canvaDesignTitle: 'Testijulkaisu / Koekäyttö',
        },
      });

      const hookResult = results.find((r) => r.hookId === id) || results[0];

      return reply.send({
        dispatched: true,
        event: testEvent,
        result: hookResult || { success: false, error: 'No matching active hook' },
      });
    },
  );

  // GET /api/v1/notifications/deliveries — List recent deliveries for tenant
  app.get(
    '/deliveries',
    {
      schema: {
        description: 'Get recent webhook delivery logs with status codes and payloads',
        tags: ['Notification Hooks'],
      },
    },
    async (request) => {
      const auth = request.auth!;
      return await withTenant(auth.orgId, async (tx) => {
        return await tx.notificationDelivery.findMany({
          where: { orgId: auth.orgId },
          orderBy: { createdAt: 'desc' },
          take: 50,
          include: {
            hook: {
              select: {
                id: true,
                name: true,
                url: true,
              },
            },
          },
        });
      });
    },
  );
};
