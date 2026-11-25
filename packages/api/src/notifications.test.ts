import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { prisma, withTenant } from './db.js';
import { dispatchNotification } from './notifications/dispatcher.js';

describe('Active Notification Hooks & Dispatcher', () => {
  let app: FastifyInstance;
  let orgId: string;
  let testHookId: string;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

    // Ensure test organization
    const org = await prisma.organization.findUnique({ where: { slug: 'riihimaki' } });
    if (org) {
      orgId = org.id;
    } else {
      const created = await prisma.organization.create({
        data: { name: 'Riihimäki Test', slug: 'riihimaki' },
      });
      orgId = created.id;
    }
  });

  afterAll(async () => {
    if (testHookId) {
      await prisma.notificationHook.delete({ where: { id: testHookId } }).catch(() => {});
    }
    await app.close();
  });

  it('allows tenant editor/admin to register a notification hook', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/notifications/hooks',
      headers: {
        authorization: 'Bearer mock:editor:riihimaki:parish/riihimaki/valopankki-all-editor',
      },
      payload: {
        name: 'Viestintätiimi Slack',
        url: 'https://httpbin.org/post',
        events: ['asset.created', 'asset.used'],
        secret: 'supersecret-test-hmac',
      },
    });

    expect(res.statusCode).toBe(201);
    const hook = res.json();
    expect(hook.name).toBe('Viestintätiimi Slack');
    expect(hook.url).toBe('https://httpbin.org/post');
    expect(hook.events).toEqual(['asset.created', 'asset.used']);
    testHookId = hook.id;
  });

  it('lists registered notification hooks for the tenant', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/notifications/hooks',
      headers: {
        authorization: 'Bearer mock:editor:riihimaki:parish/riihimaki/valopankki-all-editor',
      },
    });

    expect(res.statusCode).toBe(200);
    const hooks = res.json();
    expect(Array.isArray(hooks)).toBe(true);
    expect(hooks.some((h: { id: string }) => h.id === testHookId)).toBe(true);
  });

  it('dispatches active notifications on asset changes and logs delivery', async () => {
    const results = await dispatchNotification(orgId, 'asset.created', {
      asset: {
        id: 'test-asset-notification-1',
        title: 'Koekirkko 2026',
        format: 'svg',
        kind: 'logo',
      },
      context: {
        userId: 'test-user-1',
      },
    });

    expect(Array.isArray(results)).toBe(true);
    expect(results.length).toBeGreaterThan(0);
    const hookResult = results.find((r) => r.hookId === testHookId);
    expect(hookResult).toBeDefined();

    // Verify delivery was recorded in DB under tenant RLS
    const deliveries = await withTenant(orgId, async (tx) => {
      return await tx.notificationDelivery.findMany({
        where: { orgId, hookId: testHookId },
        orderBy: { createdAt: 'desc' },
      });
    });

    expect(deliveries.length).toBeGreaterThan(0);
    expect(deliveries[0]?.event).toBe('asset.created');
  });

  it('triggers a test notification via POST /api/v1/notifications/hooks/:id/test', async () => {
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/notifications/hooks/${testHookId}/test`,
      headers: {
        authorization: 'Bearer mock:admin:riihimaki:parish/riihimaki/valopankki-all-admin',
      },
      payload: {
        event: 'asset.used',
      },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.dispatched).toBe(true);
    expect(body.event).toBe('asset.used');
    expect(body.result.hookId).toBe(testHookId);
  });

  it('queries recent notification deliveries via GET /api/v1/notifications/deliveries', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/notifications/deliveries',
      headers: {
        authorization: 'Bearer mock:admin:riihimaki:parish/riihimaki/valopankki-all-admin',
      },
    });

    expect(res.statusCode).toBe(200);
    const deliveries = res.json();
    expect(Array.isArray(deliveries)).toBe(true);
    expect(deliveries.length).toBeGreaterThan(0);
  });
});
