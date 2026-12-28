import { describe, it, expect, beforeAll, afterAll, afterEach } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { platformPrisma } from './platformDb.js';

const adminAuth =
  'Bearer mock:sub-platform-admin:admin@riihimaenseurakunta.fi:Platform:platform/valopankki-admin';
const savedUrl = process.env.PLATFORM_DATABASE_URL;

describe('Platform tools switch', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    if (savedUrl === undefined) delete process.env.PLATFORM_DATABASE_URL;
    else process.env.PLATFORM_DATABASE_URL = savedUrl;
    await app.close();
  });

  afterEach(() => {
    if (savedUrl === undefined) delete process.env.PLATFORM_DATABASE_URL;
    else process.env.PLATFORM_DATABASE_URL = savedUrl;
  });

  it('is off when PLATFORM_DATABASE_URL is not set: 503 with a clear message', async () => {
    delete process.env.PLATFORM_DATABASE_URL;
    expect(platformPrisma()).toBeNull();
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/tenants',
      headers: { authorization: adminAuth },
    });
    expect(res.statusCode).toBe(503);
    expect(res.json().code).toBe('PLATFORM_TOOLS_OFF');
    expect(res.json().message).toContain('PLATFORM_DATABASE_URL');
  });

  it('is on when PLATFORM_DATABASE_URL is set', () => {
    process.env.PLATFORM_DATABASE_URL =
      'postgresql://valopankki:valopankki@localhost:5433/valopankki';
    expect(platformPrisma()).not.toBeNull();
  });

  it('keeps superuser checks ahead of the switch: a viewer gets 403, not 503', async () => {
    delete process.env.PLATFORM_DATABASE_URL;
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/tenants',
      headers: {
        authorization:
          'Bearer mock:sub-plain:plain@riihimaenseurakunta.fi:Plain:parish/riihimaki/valopankki-all-viewer',
      },
    });
    expect(res.statusCode).toBe(403);
  });
});
