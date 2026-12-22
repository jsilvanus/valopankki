import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { assertAuthConfig, testTokensAllowed } from './auth.js';
import { prisma } from './db.js';

// Rows created by this file carry this prefix in their subject, so cleanup can find them.
const SUB_PREFIX = `web-session-test-${Date.now()}`;

const VIEWER = 'parish/riihimaki/valopankki-all-viewer';
const UPLOADER = 'parish/riihimaki/valopankki-all-uploader';
const SUPERUSER = 'valopankki-superuser';

let subCounter = 0;

async function createSession(options: { groups: string[]; expiresInMs?: number }) {
  subCounter += 1;
  const sub = `${SUB_PREFIX}-${subCounter}`;
  const sessionToken = randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '');
  await prisma.oIDCSession.create({
    data: {
      userSub: sub,
      userEmail: `${sub}@riihimaenseurakunta.fi`,
      userName: 'Istuntotesti',
      userGroups: options.groups,
      accessToken: 'test-access-token',
      sessionToken,
      tokenExpiresAt: new Date(Date.now() + (options.expiresInMs ?? 60 * 60 * 1000)),
    },
  });
  return sessionToken;
}

const cookieFor = (token: string) => `session_token=${token}`;
const mockBearer = (groups: string) =>
  `Bearer mock:${SUB_PREFIX}-bearer:bearer@riihimaenseurakunta.fi:Kaksi:${groups}`;

describe('Test sign-ins are refused outside development and test', () => {
  it('allows mock tokens only with the flag set and NODE_ENV development or test', () => {
    expect(
      testTokensAllowed({ AUTH_TEST_TOKENS: 'true', NODE_ENV: 'production' } as NodeJS.ProcessEnv),
    ).toBe(false);
    expect(testTokensAllowed({ AUTH_TEST_TOKENS: 'true' } as NodeJS.ProcessEnv)).toBe(false);
    expect(
      testTokensAllowed({ AUTH_TEST_TOKENS: 'true', NODE_ENV: 'staging' } as NodeJS.ProcessEnv),
    ).toBe(false);
    expect(testTokensAllowed({ NODE_ENV: 'development' } as NodeJS.ProcessEnv)).toBe(false);
    expect(
      testTokensAllowed({ AUTH_TEST_TOKENS: 'true', NODE_ENV: 'development' } as NodeJS.ProcessEnv),
    ).toBe(true);
    expect(
      testTokensAllowed({ AUTH_TEST_TOKENS: 'true', NODE_ENV: 'test' } as NodeJS.ProcessEnv),
    ).toBe(true);
  });

  it('refuses start-up when mock tokens are enabled outside development and test', () => {
    expect(() =>
      assertAuthConfig({ AUTH_TEST_TOKENS: 'true', NODE_ENV: 'production' } as NodeJS.ProcessEnv),
    ).toThrow(/AUTH_TEST_TOKENS/);
    expect(() =>
      assertAuthConfig({ AUTH_TEST_TOKENS: 'true', NODE_ENV: 'test' } as NodeJS.ProcessEnv),
    ).not.toThrow();
    expect(() => assertAuthConfig({ NODE_ENV: 'production' } as NodeJS.ProcessEnv)).not.toThrow();
  });

  describe('with the flag off', () => {
    let app: FastifyInstance | undefined;

    beforeAll(() => {
      vi.stubEnv('AUTH_TEST_TOKENS', 'false');
    });

    afterEach(async () => {
      await app?.close();
      app = undefined;
    });

    afterAll(() => {
      vi.unstubAllEnvs();
    });

    it('answers 401 to a mock token on a protected endpoint', async () => {
      app = await buildApp();
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/assets',
        headers: { authorization: mockBearer(SUPERUSER), 'x-parish-slug': 'riihimaki' },
      });
      expect(res.statusCode).toBe(401);
      expect(res.json().code).toBe('AUTH_FAILED');
    });

    it('answers 401 to a mock token on /mcp', async () => {
      app = await buildApp();
      const res = await app.inject({
        method: 'POST',
        url: '/mcp',
        headers: {
          authorization: mockBearer(SUPERUSER),
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        payload: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
      });
      expect(res.statusCode).toBe(401);
    });
  });

  describe('with the flag set in production', () => {
    let app: FastifyInstance | undefined;

    beforeAll(() => {
      vi.stubEnv('AUTH_TEST_TOKENS', 'true');
      vi.stubEnv('NODE_ENV', 'production');
    });

    afterEach(async () => {
      await app?.close();
      app = undefined;
    });

    afterAll(() => {
      vi.unstubAllEnvs();
    });

    it('still answers 401 to a mock token', async () => {
      app = await buildApp();
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/assets',
        headers: { authorization: mockBearer(SUPERUSER), 'x-parish-slug': 'riihimaki' },
      });
      expect(res.statusCode).toBe(401);
    });
  });
});

describe('Browser session cookie authentication', () => {
  let app: FastifyInstance;

  beforeAll(async () => {
    app = await buildApp();
  });

  afterAll(async () => {
    await app.close();
    await prisma.oIDCSession.deleteMany({ where: { userSub: { startsWith: SUB_PREFIX } } });
    await prisma.user.deleteMany({ where: { sub: { startsWith: SUB_PREFIX } } });
  });

  it('gives the session its own rights: a viewer reads, but not admin endpoints', async () => {
    const token = await createSession({ groups: [VIEWER] });

    const read = await app.inject({
      method: 'GET',
      url: '/api/v1/assets',
      headers: { cookie: cookieFor(token), 'x-parish-slug': 'riihimaki' },
    });
    expect(read.statusCode).toBe(200);

    const admin = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/tenants',
      headers: { cookie: cookieFor(token) },
    });
    expect(admin.statusCode).toBe(403);
    expect(admin.json().code).toBe('SUPERUSER_REQUIRED');
  });

  it('lets a superuser session reach the admin endpoints', async () => {
    const token = await createSession({ groups: [SUPERUSER] });
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/admin/tenants',
      headers: { cookie: cookieFor(token) },
    });
    expect(res.statusCode).toBe(200);
  });

  it('refuses a viewer on an uploader endpoint', async () => {
    const token = await createSession({ groups: [VIEWER] });
    const res = await app.inject({
      method: 'POST',
      url: `/api/v1/assets/${randomUUID()}/publish`,
      headers: { cookie: cookieFor(token), 'x-parish-slug': 'riihimaki' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe('INSUFFICIENT_RIGHTS');
  });

  it('requires X-Parish-Slug on a state-changing request, and passes auth when it is sent', async () => {
    const token = await createSession({ groups: [UPLOADER] });
    const url = `/api/v1/assets/${randomUUID()}/publish`;

    const without = await app.inject({
      method: 'POST',
      url,
      headers: { cookie: cookieFor(token) },
    });
    expect(without.statusCode).toBe(403);
    expect(without.json().code).toBe('CSRF_HEADER_REQUIRED');

    const withHeader = await app.inject({
      method: 'POST',
      url,
      headers: { cookie: cookieFor(token), 'x-parish-slug': 'riihimaki' },
    });
    // Authenticated and authorised: the handler runs and finds no such asset.
    expect(withHeader.statusCode).toBe(404);
    expect(withHeader.json().code).toBe('NOT_FOUND');
  });

  it('does not let a right in one parish work under another parish header', async () => {
    const token = await createSession({ groups: [UPLOADER] });
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/assets',
      headers: { cookie: cookieFor(token), 'x-parish-slug': 'helsinki' },
    });
    expect(res.statusCode).toBe(403);
    expect(res.json().code).toBe('INSUFFICIENT_RIGHTS');
  });

  it('answers 401 for an expired session', async () => {
    const token = await createSession({ groups: [VIEWER], expiresInMs: -60 * 1000 });
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/assets',
      headers: { cookie: cookieFor(token), 'x-parish-slug': 'riihimaki' },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe('AUTH_REQUIRED');
  });

  it('answers 401 for an unknown session token', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/assets',
      headers: { cookie: cookieFor(randomUUID()), 'x-parish-slug': 'riihimaki' },
    });
    expect(res.statusCode).toBe(401);
    expect(res.json().code).toBe('AUTH_REQUIRED');
  });

  it('answers 401 and does not fall back to the cookie when the bearer is bad', async () => {
    const token = await createSession({ groups: [SUPERUSER] });
    vi.stubEnv('AUTH_TEST_TOKENS', 'false');
    try {
      const res = await app.inject({
        method: 'GET',
        url: '/api/v1/admin/tenants',
        headers: { authorization: mockBearer(VIEWER), cookie: cookieFor(token) },
      });
      expect(res.statusCode).toBe(401);
      expect(res.json().code).toBe('AUTH_FAILED');
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('reports the session from /api/auth/userinfo, and token_expired once it has lapsed', async () => {
    const live = await createSession({ groups: [VIEWER] });
    const ok = await app.inject({
      method: 'GET',
      url: '/api/auth/userinfo',
      headers: { cookie: cookieFor(live) },
    });
    expect(ok.statusCode).toBe(200);
    expect(ok.json().groups).toEqual([VIEWER]);

    const lapsed = await createSession({ groups: [VIEWER], expiresInMs: -60 * 1000 });
    const expired = await app.inject({
      method: 'GET',
      url: '/api/auth/userinfo',
      headers: { cookie: cookieFor(lapsed) },
    });
    expect(expired.statusCode).toBe(401);
    expect(expired.json().error).toBe('token_expired');
  });
});
