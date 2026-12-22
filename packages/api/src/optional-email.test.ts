import { afterAll, describe, expect, it } from 'vitest';
import Fastify, { type FastifyInstance } from 'fastify';
import cookie from '@fastify/cookie';
import { buildApp } from './app.js';
import { prisma } from './db.js';
import { registerAuthRoutes, webSignInRefusal } from './routes/auth.js';
import type { OIDCService } from './services/oidcService.js';

const groups = 'parish/riihimaki/valopankki-all-viewer';
const SUB_PREFIX = 'optional-email-route-';

afterAll(async () => {
  await prisma.oIDCSession.deleteMany({ where: { userSub: { startsWith: SUB_PREFIX } } });
  await prisma.user.deleteMany({ where: { sub: { startsWith: SUB_PREFIX } } });
});

describe('web sign-in claim check', () => {
  it('refuses an agent account and admits a person or an account without a type', () => {
    expect(webSignInRefusal({ sub: 'x', accountType: 'agent' })).toEqual({
      status: 403,
      error: 'access_denied',
      error_description: 'This account type cannot sign in to Valopankki',
    });
    expect(webSignInRefusal({ sub: 'x', accountType: 'person' })).toBeNull();
    expect(webSignInRefusal({ sub: 'x', accountType: null })).toBeNull();
  });
});

describe('web sign-in callback without an email address', () => {
  function fakeOidc(idToken: string): OIDCService {
    return {
      generatePKCEChallenge: () => ({ codeVerifier: 'verifier', codeChallenge: 'challenge' }),
      generateState: () => 'state-1',
      buildAuthorizationUrl: () => 'https://tunnus.example.test/auth',
      exchangeCode: async () => ({ idToken, expiresIn: 3600 }),
    } as unknown as OIDCService;
  }

  async function callback(idToken: string) {
    const app: FastifyInstance = Fastify();
    await app.register(cookie);
    await registerAuthRoutes(app, {
      oidcService: fakeOidc(idToken),
      publicUrl: 'http://localhost',
    });
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/callback?code=abc&state=state-1',
      headers: { cookie: 'oauth_state=state-1; oauth_code_verifier=verifier' },
    });
    await app.close();
    return res;
  }

  it('signs in with only a sub and stores NULL for the session email', async () => {
    const sub = `${SUB_PREFIX}web`;
    const res = await callback(`mock:${sub}:-:Anna Virtanen:${groups}`);

    expect(res.statusCode).toBe(302);
    const session = await prisma.oIDCSession.findUnique({ where: { userSub: sub } });
    expect(session).not.toBeNull();
    expect(session?.userEmail).toBeNull();
    expect(session?.userName).toBe('Anna Virtanen');
  });

  it('keeps the address for a sign-in that has one', async () => {
    const sub = `${SUB_PREFIX}web-with-email`;
    const res = await callback(`mock:${sub}:anna@example.fi:Anna:${groups}`);

    expect(res.statusCode).toBe(302);
    const session = await prisma.oIDCSession.findUnique({ where: { userSub: sub } });
    expect(session?.userEmail).toBe('anna@example.fi');
  });
});

describe('MCP bearer sign-in without an email address', () => {
  it('keeps two people without an address as two users, and finds the same user again', async () => {
    const app = await buildApp();
    const subA = `${SUB_PREFIX}mcp-a`;
    const subB = `${SUB_PREFIX}mcp-b`;
    const call = (token: string) =>
      app.inject({
        method: 'POST',
        url: '/mcp',
        headers: {
          authorization: `Bearer ${token}`,
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        payload: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
      });

    try {
      const first = await call(`mock:${subA}:-:Anna:${groups}`);
      const other = await call(`mock:${subB}:-:Bertta:${groups}`);
      const again = await call(`mock:${subA}:-:Anna:${groups}`);
      expect(first.statusCode).toBe(200);
      expect(other.statusCode).toBe(200);
      expect(again.statusCode).toBe(200);

      const rows = await prisma.user.findMany({
        where: { sub: { in: [subA, subB] } },
        orderBy: { sub: 'asc' },
      });
      expect(rows).toHaveLength(2);
      expect(rows.every((r) => r.email === null)).toBe(true);
      expect(new Set(rows.map((r) => r.id)).size).toBe(2);
    } finally {
      await app.close();
    }
  });
});
