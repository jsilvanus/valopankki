import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { prisma } from './db.js';

const editor =
  'Bearer mock:sub-canva-collections:editor@riihimaenseurakunta.fi:Canva Editor:parish/riihimaki/valopankki-all-editor';
const otherParishEditor =
  'Bearer mock:sub-canva-other:editor@example.org:Other Editor:parish/otherparish/valopankki-all-editor';

const viewer =
  'Bearer mock:sub-canva-viewer:viewer@riihimaenseurakunta.fi:Canva Viewer:parish/riihimaki/valopankki-all-viewer';
const otherEditor =
  'Bearer mock:sub-canva-other-editor:other@riihimaenseurakunta.fi:Other Editor:parish/riihimaki/valopankki-all-editor';

describe('POST /api/canva/v1/collections', () => {
  let app: FastifyInstance;
  const name = `Testikokoelma ${Date.now()}`;

  beforeAll(async () => {
    app = await buildApp();
  });

  afterAll(async () => {
    await prisma.collection.deleteMany({ where: { name: { startsWith: 'Testikokoelma ' } } });
    await app.close();
  });

  it('creates a collection by name in the caller parish', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/canva/v1/collections',
      headers: { authorization: editor },
      payload: { name },
    });
    expect(res.statusCode).toBe(201);
    const body = res.json();
    expect(body.name).toBe(name);
    expect(body.isPrivate).toBe(false);
    expect(body.ownerId).toBeTruthy();
    expect(body.id).toBeDefined();
  });

  it('returns 409 with the existing collection when the name is taken (case-insensitive)', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/canva/v1/collections',
      headers: { authorization: editor },
      payload: { name: name.toUpperCase() },
    });
    expect(res.statusCode).toBe(409);
    expect(res.json().code).toBe('COLLECTION_NAME_TAKEN');
    expect(res.json().collection.name).toBe(name);
  });

  it('rejects a blank name', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/canva/v1/collections',
      headers: { authorization: editor },
      payload: { name: '   ' },
    });
    expect(res.statusCode).toBe(400);
  });

  it('does not let an editor of another parish create one here', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/canva/v1/collections',
      headers: { authorization: otherParishEditor, 'x-parish-slug': 'riihimaki' },
      payload: { name: `Muu ${Date.now()}` },
    });
    expect(res.statusCode).toBe(403);
  });

  it('lets a viewer create a private collection that only the creator sees', async () => {
    const privateName = `Testikokoelma yksityinen ${Date.now()}`;
    const created = await app.inject({
      method: 'POST',
      url: '/api/canva/v1/collections',
      headers: { authorization: viewer },
      payload: { name: privateName, isPrivate: true },
    });
    expect(created.statusCode).toBe(201);
    expect(created.json().isPrivate).toBe(true);

    const mine = await app.inject({
      method: 'GET',
      url: '/api/canva/v1/collections',
      headers: { authorization: viewer },
    });
    expect(mine.json().collections.map((c: { name: string }) => c.name)).toContain(privateName);

    const theirs = await app.inject({
      method: 'GET',
      url: '/api/canva/v1/collections',
      headers: { authorization: otherEditor },
    });
    expect(theirs.json().collections.map((c: { name: string }) => c.name)).not.toContain(
      privateName,
    );
  });

  it('does not let a viewer create a shared collection', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/canva/v1/collections',
      headers: { authorization: viewer },
      payload: { name: `Testikokoelma jaettu ${Date.now()}` },
    });
    expect(res.statusCode).toBe(403);
  });
});
