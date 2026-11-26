import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { prisma } from './db.js';
import { dispatchNotification } from './notifications/dispatcher.js';
import { sendTunnusEmail, sendTunnusSms, sendTunnusPush } from './notifications/tunnusRelay.js';

describe('Tunnus Relayed Notifications, Mail & SMS', () => {
  let app: FastifyInstance;
  let orgId: string;
  let testHookId: string;
  const originalFetch = globalThis.fetch;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();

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
    globalThis.fetch = originalFetch;
    if (testHookId) {
      await prisma.notificationHook.delete({ where: { id: testHookId } }).catch(() => {});
    }
    await app.close();
  });

  it('allows tenant editor/admin to register and list a notification hook', async () => {
    const createRes = await app.inject({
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

    expect(createRes.statusCode).toBe(201);
    const hook = createRes.json();
    testHookId = hook.id;

    const listRes = await app.inject({
      method: 'GET',
      url: '/api/v1/notifications/hooks',
      headers: {
        authorization: 'Bearer mock:editor:riihimaki:parish/riihimaki/valopankki-all-editor',
      },
    });
    expect(listRes.statusCode).toBe(200);
    expect(listRes.json().some((h: { id: string }) => h.id === testHookId)).toBe(true);
  });

  it('forwards domain events to Tunnus webhook bus (/api/events)', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const results = await dispatchNotification(orgId, 'asset.created', {
      asset: {
        id: 'test-asset-notification-1',
        title: 'Koekirkko 2026',
        format: 'svg',
        kind: 'logo',
      },
      context: { userId: 'test-user-1' },
    });

    expect(results).toHaveLength(1);
    expect(results[0]?.name).toBe('Tunnus Event Bus');
    expect(results[0]?.success).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toMatch(/\/api\/events$/);
    expect(init.method).toBe('POST');
    const body = JSON.parse(init.body as string);
    expect(body.event).toBe('asset.created');
    expect(body.parishSlug).toBe('riihimaki');
  });

  it('triggers a test notification via POST /api/v1/notifications/hooks/:id/test', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ ok: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    ) as unknown as typeof fetch;

    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/notifications/hooks/${testHookId}/test`,
      headers: {
        authorization: 'Bearer mock:admin:riihimaki:parish/riihimaki/valopankki-all-admin',
      },
      payload: { event: 'asset.used' },
    });

    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.dispatched).toBe(true);
    expect(body.event).toBe('asset.used');
    expect(body.result.success).toBe(true);
  });

  it('sends email, SMS, and Web Push via Tunnus relay endpoints', async () => {
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ queued: true }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    );

    const emailRes = await sendTunnusEmail(
      {
        to: 'kuvaaja@example.fi',
        subject: 'Valopankki suostumus',
        text: 'Vahvista suostumus.',
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(emailRes.success).toBe(true);
    expect(fetchMock.mock.calls[0]?.[0] as string).toMatch(/\/api\/mail$/);

    const smsRes = await sendTunnusSms(
      { to: '+358401234567', message: 'Koodisi on 123456' },
      fetchMock as unknown as typeof fetch,
    );
    expect(smsRes.success).toBe(true);
    expect(fetchMock.mock.calls[1]?.[0] as string).toMatch(/\/api\/sms$/);

    const pushRes = await sendTunnusPush(
      {
        userId: 'user-uuid-1',
        notification: { title: 'Uusi kuva arvioitavana', body: 'Tarkista jono.' },
      },
      fetchMock as unknown as typeof fetch,
    );
    expect(pushRes.success).toBe(true);
    expect(fetchMock.mock.calls[2]?.[0] as string).toMatch(/\/api\/push\/send$/);
  });
});
