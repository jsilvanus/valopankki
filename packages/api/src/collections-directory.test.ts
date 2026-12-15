import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { prisma } from './db.js';

const owner =
  'Bearer mock:sub-dir-owner:owner@riihimaenseurakunta.fi:Owner Editor:parish/riihimaki/valopankki-all-editor';
const otherEditor =
  'Bearer mock:sub-dir-other:other@riihimaenseurakunta.fi:Other Editor:parish/riihimaki/valopankki-all-editor';
const STAFF_SUB = 'sub-dir-staff-1';

const directoryEnv = {
  DIRECTORY_ENABLED: 'true',
  TUNNUS_DIRECTORY_CLIENT_ID: 'valopankki-directory',
  TUNNUS_DIRECTORY_CLIENT_SECRET: 'secret',
  DIRECTORY_STAFF_GROUP: 'parish/riihimaki/staff',
  TUNNUS_URL: 'https://tunnus.example.org',
};

function stubDirectory() {
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (url.includes('/groups/')) {
        return new Response(
          JSON.stringify({
            members: [{ sub: STAFF_SUB, name: 'Staff One', title: 'Kanttori' }],
          }),
          { status: 200 },
        );
      }
      if (url.includes(`/profiles/${STAFF_SUB}`)) {
        return new Response(
          JSON.stringify({ sub: STAFF_SUB, name: 'Staff One', email: 'staff@example.org' }),
          { status: 200 },
        );
      }
      return new Response('', { status: 404 });
    }),
  );
}

describe('Tunnus directory routes on /api/v1/collections', () => {
  let app: FastifyInstance;
  let collectionId: string;
  const saved: Record<string, string | undefined> = {};

  beforeAll(async () => {
    app = await buildApp();
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/collections',
      headers: { authorization: owner },
      payload: { name: `Testikokoelma omistaja ${Date.now()}` },
    });
    expect(created.statusCode).toBe(200);
    collectionId = created.json().id;
  });

  afterAll(async () => {
    await prisma.collection.deleteMany({
      where: { name: { startsWith: 'Testikokoelma omistaja' } },
    });
    await app.close();
  });

  beforeEach(() => {
    for (const key of Object.keys(directoryEnv)) saved[key] = process.env[key];
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    for (const key of Object.keys(directoryEnv)) {
      if (saved[key] === undefined) delete process.env[key];
      else process.env[key] = saved[key];
    }
  });

  it('answers 503 when the directory is not configured', async () => {
    delete process.env.DIRECTORY_ENABLED;
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/collections/members',
      headers: { authorization: owner },
    });
    expect(res.statusCode).toBe(503);
    expect(res.json().code).toBe('DIRECTORY_DISABLED');
  });

  it('lists staff and returns a profile card when configured', async () => {
    Object.assign(process.env, directoryEnv);
    stubDirectory();
    const members = await app.inject({
      method: 'GET',
      url: '/api/v1/collections/members',
      headers: { authorization: owner },
    });
    expect(members.statusCode).toBe(200);
    expect(members.json()[0]).toMatchObject({ sub: STAFF_SUB, name: 'Staff One' });

    const profile = await app.inject({
      method: 'GET',
      url: `/api/v1/collections/profiles/${STAFF_SUB}`,
      headers: { authorization: owner },
    });
    expect(profile.statusCode).toBe(200);
    expect(profile.json().name).toBe('Staff One');
  });

  it('lets the current owner change the owner to a staff member', async () => {
    Object.assign(process.env, directoryEnv);
    stubDirectory();
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/collections/${collectionId}/owner`,
      headers: { authorization: owner },
      payload: { sub: STAFF_SUB },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({ ownerSub: STAFF_SUB, ownerName: 'Staff One' });
  });

  it('refuses an owner change from someone who is neither owner nor admin', async () => {
    Object.assign(process.env, directoryEnv);
    stubDirectory();
    const res = await app.inject({
      method: 'PATCH',
      url: `/api/v1/collections/${collectionId}/owner`,
      headers: { authorization: otherEditor },
      payload: { sub: STAFF_SUB },
    });
    expect(res.statusCode).toBe(403);
  });
});
