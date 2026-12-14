import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';

describe('GET /api/v1/parishes/mine', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  const bearer = (groups: string) => `mock:sub-p1:p1@riihimaenseurakunta.fi:P One:${groups}`;

  it('requires a bearer token', async () => {
    app = await buildApp();
    const res = await app.inject({ method: 'GET', url: '/api/v1/parishes/mine' });
    expect(res.statusCode).toBe(401);
  });

  it('lists the parishes the user holds rights in, and nothing else', async () => {
    app = await buildApp();
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/parishes/mine',
      headers: {
        authorization: `Bearer ${bearer('parish/helsinki/valopankki-all-user,valopankki-general-admin')}`,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().parishes.map((p: { slug: string }) => p.slug)).toEqual(['helsinki']);
  });

  it('answers an empty list for a user with no rights', async () => {
    app = await buildApp();
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/parishes/mine',
      headers: { authorization: `Bearer ${bearer('none-of-ours')}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({ parishes: [] });
  });

  it('refuses a parish the user has no rights in', async () => {
    app = await buildApp();
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/canva/v1/does-not-matter',
      headers: {
        authorization: `Bearer ${bearer('parish/helsinki/valopankki-all-admin')}`,
        'x-parish-slug': 'riihimaki',
      },
    });
    expect(res.statusCode).not.toBe(200);
    expect(res.statusCode).not.toBe(500);
  });
});
