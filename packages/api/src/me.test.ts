import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';

describe('GET /api/v1/me', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns the signed-in name and the highest right in the parish', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: {
        authorization:
          'Bearer mock:sub-me-admin:me-admin@riihimaenseurakunta.fi:Juha Testi:parish/riihimaki/valopankki-all-admin',
      },
    });
    expect(res.statusCode).toBe(200);
    const me = res.json();
    expect(me.name).toBe('Juha Testi');
    expect(me.email).toBe('me-admin@riihimaenseurakunta.fi');
    expect(me.role).toBe('admin');
    expect(me.parishSlug).toBe('riihimaki');
    expect(me.parishName).toBeTruthy();
  });

  it('gives viewer and no superuser flag when the person has no rights in the parish', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: {
        authorization:
          'Bearer mock:sub-me-plain:me-plain@riihimaenseurakunta.fi:Anna Plain:parish/kuopio/valopankki-all-admin',
        'x-parish-slug': 'riihimaki',
      },
    });
    expect(res.statusCode).toBe(200);
    const me = res.json();
    expect(me.name).toBe('Anna Plain');
    expect(me.role).toBe('viewer');
    expect(me.isSuperAdmin).toBe(false);
  });

  it('refuses a request without a token', async () => {
    const res = await app.inject({ method: 'GET', url: '/api/v1/me' });
    expect(res.statusCode).toBe(401);
  });
});
