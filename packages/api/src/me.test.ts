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

describe('Parish created only for a person with rights there', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('answers an invented parish slug without creating an organization for it', async () => {
    const slug = `invented-${Date.now()}`;
    const { prisma } = await import('./db.js');
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: {
        authorization:
          'Bearer mock:sub-invent:invent@riihimaenseurakunta.fi:Anna Invent:parish/kuopio/valopankki-all-admin',
        'x-parish-slug': slug,
      },
    });
    // The person is known, but gets no parish organization and no rights in this one.
    expect(res.statusCode).toBe(200);
    expect(res.json().role).toBe('viewer');
    expect(res.json().parishName).toBe(slug);
    const created = await prisma.organization.findUnique({ where: { slug } });
    expect(created).toBeNull();
  });

  it('uses a parish the platform admin created, for a person with rights there', async () => {
    const slug = `foo_bar_${Date.now()}`;
    const { prisma } = await import('./db.js');
    const org = await prisma.organization.create({ data: { name: 'Foo bar', slug } });
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: {
        authorization: `Bearer mock:sub-underscore:u@riihimaenseurakunta.fi:Ulla Underscore:parish/${slug}/valopankki-all-admin`,
        'x-parish-slug': slug,
      },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().role).toBe('admin');
    const after = await prisma.organization.findUnique({ where: { slug } });
    expect(after?.id).toBe(org.id);
    await prisma.organization.delete({ where: { slug } });
  });
});

describe('GET /api/v1/me role is per parish, with levels per collection', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    await app.close();
  });

  it('a right for one collection does not make the person an admin everywhere', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: {
        authorization:
          'Bearer mock:sub-me-brand:me-brand@riihimaenseurakunta.fi:Brand Admin:parish/riihimaki/valopankki-brand-admin',
      },
    });
    expect(res.statusCode).toBe(200);
    const me = res.json();
    expect(me.role).toBe('viewer');
    expect(me.collectionRoles).toEqual({ brand: 'admin' });
  });

  it('a parish-wide admin right gives the admin role', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/me',
      headers: {
        authorization:
          'Bearer mock:sub-me-all:me-all@riihimaenseurakunta.fi:All Admin:parish/riihimaki/valopankki-all-admin',
      },
    });
    expect(res.json().role).toBe('admin');
  });
});
