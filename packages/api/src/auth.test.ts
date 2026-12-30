import { describe, it, expect, afterAll, afterEach, beforeAll, beforeEach, vi } from 'vitest';
import Fastify from 'fastify';
import { SignJWT, exportJWK, generateKeyPair, type JWK } from 'jose';
import {
  parseValopankkiGroup,
  evaluateAccess,
  parishSlugsFromRights,
  requireAuth,
  resolveAllowedAudiences,
  verifyTunnusToken,
  isAgentAccount,
} from './auth.js';
import { prisma } from './db.js';
import { mcpTokenAudiences } from './mcp/http.js';

describe('Tunnus OIDC Authentication & Rights Management', () => {
  it('parses parish-scoped and global valopankki groups accurately', () => {
    const g1 = parseValopankkiGroup('parish/riihimaki/valopankki-brand-viewer');
    expect(g1).toEqual({
      parish: 'riihimaki',
      collection: 'brand',
      level: 'viewer',
    });

    const gUser = parseValopankkiGroup('parish/riihimaki/valopankki-all-user');
    expect(gUser).toEqual({
      parish: 'riihimaki',
      collection: 'all',
      level: 'user',
    });

    const g2 = parseValopankkiGroup('parish/helsinki/valopankki-all-admin');
    expect(g2).toEqual({
      parish: 'helsinki',
      collection: 'all',
      level: 'admin',
    });

    const g3 = parseValopankkiGroup('valopankki-general-uploader');
    expect(g3).toEqual({
      parish: null,
      collection: 'general',
      level: 'uploader',
    });

    const invalid = parseValopankkiGroup('other-unrelated-group');
    expect(invalid).toBeNull();
  });

  it('evaluates access hierarchy correctly', () => {
    const rights = [
      { parish: 'riihimaki', collection: 'brand', level: 'editor' as const },
      { parish: 'riihimaki', collection: 'photos', level: 'viewer' as const },
    ];

    // Editor on brand can view and upload to brand
    expect(evaluateAccess(rights, 'riihimaki', 'brand', 'viewer')).toBe(true);
    expect(evaluateAccess(rights, 'riihimaki', 'brand', 'uploader')).toBe(true);
    expect(evaluateAccess(rights, 'riihimaki', 'brand', 'editor')).toBe(true);
    // But is not admin
    expect(evaluateAccess(rights, 'riihimaki', 'brand', 'admin')).toBe(false);

    // Photos has viewer only
    expect(evaluateAccess(rights, 'riihimaki', 'photos', 'viewer')).toBe(true);
    expect(evaluateAccess(rights, 'riihimaki', 'photos', 'user')).toBe(false);
    expect(evaluateAccess(rights, 'riihimaki', 'photos', 'editor')).toBe(false);

    // User rank test
    const userRights = [{ parish: 'riihimaki', collection: 'graphics', level: 'user' as const }];
    expect(evaluateAccess(userRights, 'riihimaki', 'graphics', 'viewer')).toBe(true);
    expect(evaluateAccess(userRights, 'riihimaki', 'graphics', 'user')).toBe(true);
    expect(evaluateAccess(userRights, 'riihimaki', 'graphics', 'uploader')).toBe(false);

    // Parish mismatch fails
    expect(evaluateAccess(rights, 'tampere', 'brand', 'viewer')).toBe(false);
  });

  it('protects routes with requireAuth middleware', async () => {
    const app = Fastify();

    app.get('/protected', { preHandler: [requireAuth('brand', 'viewer')] }, async (req) => {
      return { ok: true, parish: req.auth?.parishSlug, user: req.auth?.email };
    });

    // 1. Missing header returns 401
    const resNoAuth = await app.inject({ method: 'GET', url: '/protected' });
    expect(resNoAuth.statusCode).toBe(401);

    // 2. Mock token with proper rights returns 200
    const validToken =
      'mock:sub-123:matti@riihimaenseurakunta.fi:Matti:parish/riihimaki/valopankki-brand-viewer';
    const resValid = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { authorization: `Bearer ${validToken}` },
    });
    expect(resValid.statusCode).toBe(200);
    expect(resValid.json().ok).toBe(true);
    expect(resValid.json().parish).toBe('riihimaki');

    // 3. Mock token with insufficient rights returns 403
    const restrictedToken =
      'mock:sub-456:liisa@riihimaenseurakunta.fi:Liisa:parish/riihimaki/valopankki-other-viewer';
    const resRestricted = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { authorization: `Bearer ${restrictedToken}` },
    });
    expect(resRestricted.statusCode).toBe(403);
  });
});

describe('Parish scoping helpers', () => {
  it('lists only parishes with viewer-or-above rights, leaving universal rights out', () => {
    const rights = [
      { parish: 'riihimaki', collection: 'brand', level: 'viewer' as const },
      { parish: 'helsinki', collection: 'all', level: 'editor' as const },
      { parish: null, collection: 'general', level: 'admin' as const },
      { parish: 'riihimaki', collection: 'photos', level: 'user' as const },
    ];
    expect(parishSlugsFromRights(rights)).toEqual(['helsinki', 'riihimaki']);
    expect(parishSlugsFromRights([])).toEqual([]);
  });

  it("matches any collection for the '*' target, within the parish", () => {
    const rights = [{ parish: 'riihimaki', collection: 'brand', level: 'viewer' as const }];
    expect(evaluateAccess(rights, 'riihimaki', '*', 'viewer')).toBe(true);
    expect(evaluateAccess(rights, 'tampere', '*', 'viewer')).toBe(false);
  });

  it('does not let an admin right in one parish open another parish', async () => {
    const app = Fastify();
    app.get('/protected', { preHandler: [requireAuth('all', 'viewer')] }, async () => ({
      ok: true,
    }));
    const token =
      'mock:sub-789:admin@riihimaenseurakunta.fi:Admin:parish/helsinki/valopankki-all-admin';
    const res = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { authorization: `Bearer ${token}`, 'x-parish-slug': 'riihimaki' },
    });
    expect(res.statusCode).toBe(403);
  });
});

describe('Accounts without an email address', () => {
  const noEmailSub = 'optional-email-auth-noemail';
  const groups = 'parish/riihimaki/valopankki-all-viewer';

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { sub: { startsWith: 'optional-email-auth-' } } });
  });

  it('reads the "-" mock marker as no email address, and keeps the default otherwise', async () => {
    const noEmail = await verifyTunnusToken(`mock:${noEmailSub}:-:Anna Virtanen:${groups}`);
    expect(noEmail).toEqual({
      sub: noEmailSub,
      email: null,
      name: 'Anna Virtanen',
      groups: [groups],
      accountType: null,
    });

    const defaulted = await verifyTunnusToken('mock:sub-default-email');
    expect(defaulted.email).toBe('sub-default-email@riihimaenseurakunta.fi');
  });

  it('stores NULL, not a made-up address, when a bearer request has no email', async () => {
    const app = Fastify();
    app.get('/protected', { preHandler: [requireAuth('all', 'viewer')] }, async (req) => ({
      email: req.auth?.email,
      userId: req.auth?.userId,
    }));
    const token = `mock:${noEmailSub}:-:Anna Virtanen:${groups}`;

    const first = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(first.statusCode).toBe(200);
    expect(first.json().email).toBeNull();

    // A second request finds the same row by sub; no duplicate account appears.
    const second = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(second.json().userId).toBe(first.json().userId);

    const rows = await prisma.user.findMany({ where: { sub: noEmailSub } });
    expect(rows).toHaveLength(1);
    expect(rows[0].email).toBeNull();
    await app.close();
  });

  it('keeps two people without an address as two different users', async () => {
    const a = await verifyTunnusToken(`mock:optional-email-auth-a:-:Anna:${groups}`);
    const b = await verifyTunnusToken(`mock:optional-email-auth-b:-:Bertta:${groups}`);
    const app = Fastify();
    app.get('/protected', { preHandler: [requireAuth('all', 'viewer')] }, async (req) => ({
      userId: req.auth?.userId,
    }));
    const ra = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { authorization: `Bearer mock:${a.sub}:-:Anna:${groups}` },
    });
    const rb = await app.inject({
      method: 'GET',
      url: '/protected',
      headers: { authorization: `Bearer mock:${b.sub}:-:Bertta:${groups}` },
    });
    expect(ra.json().userId).not.toBe(rb.json().userId);
    await app.close();
  });
});

describe('Identity provider token claims', () => {
  const issuer = 'https://tunnus.optional-email.test';
  const audience = 'valopankki-test';
  let privateKey: CryptoKey;
  let publicJwk: JWK;

  async function ensureKeys() {
    if (!publicJwk) {
      const pair = await generateKeyPair('RS256');
      privateKey = pair.privateKey;
      publicJwk = { ...(await exportJWK(pair.publicKey)), kid: 'test-key', alg: 'RS256' };
    }
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function stubIdentityProvider() {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (url === `${issuer}/.well-known/openid-configuration`) {
          return new Response(JSON.stringify({ issuer, jwks_uri: `${issuer}/jwks` }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (url === `${issuer}/jwks`) {
          return new Response(JSON.stringify({ keys: [publicJwk] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response('not found', { status: 404 });
      }),
    );
  }

  async function signToken(claims: Record<string, unknown>) {
    await ensureKeys();
    return new SignJWT({ groups: [], ...claims })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
  }

  it('accepts a token without email, and treats a blank email the same way', async () => {
    stubIdentityProvider();
    const absent = await signToken({ sub: 'optional-email-jwt-absent', name: 'Anna' });
    const blank = await signToken({ sub: 'optional-email-jwt-blank', email: '  ', name: 'Bertta' });

    const a = await verifyTunnusToken(absent, { issuer, audience });
    expect(a).toMatchObject({ sub: 'optional-email-jwt-absent', email: null, name: 'Anna' });

    const b = await verifyTunnusToken(blank, { issuer, audience });
    expect(b).toMatchObject({ email: null, name: 'Bertta' });
  });

  it('falls back to the name, then the email, for a display name', async () => {
    stubIdentityProvider();
    const noName = await signToken({ sub: 'optional-email-jwt-noname', email: 'x@example.fi' });
    const bare = await signToken({ sub: 'optional-email-jwt-bare' });

    expect((await verifyTunnusToken(noName, { issuer, audience })).name).toBe('x@example.fi');
    expect((await verifyTunnusToken(bare, { issuer, audience })).name).toBe('Käyttäjä');
  });

  it('passes the account_type claim through and reports agents', async () => {
    stubIdentityProvider();
    const agent = await signToken({
      sub: 'optional-email-jwt-agent',
      email: 'agent@example.fi',
      account_type: 'agent',
    });
    const verified = await verifyTunnusToken(agent, { issuer, audience });
    expect(verified.accountType).toBe('agent');
    expect(isAgentAccount(verified.accountType)).toBe(true);
    expect(isAgentAccount('person')).toBe(false);
    expect(isAgentAccount(null)).toBe(false);
  });

  it('resolves primary and additional OIDC_ALLOWED_AUDIENCES', () => {
    expect(resolveAllowedAudiences(undefined, { OIDC_CLIENT_ID: 'valopankki' })).toBe('valopankki');
    expect(
      resolveAllowedAudiences(undefined, {
        OIDC_CLIENT_ID: 'valopankki',
        OIDC_ALLOWED_AUDIENCES: 'wegra, wegra-staging, valopankki',
      }),
    ).toEqual(['valopankki', 'wegra', 'wegra-staging']);
  });
});

describe('MCP token audiences', () => {
  const issuer = 'https://tunnus.mcp-audience.test';
  let privateKey: CryptoKey;
  let publicJwk: JWK;

  beforeAll(async () => {
    const pair = await generateKeyPair('RS256');
    privateKey = pair.privateKey;
    publicJwk = { ...(await exportJWK(pair.publicKey)), kid: 'mcp-key', alg: 'RS256' };
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: string | URL | Request) => {
        const url =
          typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
        if (url === `${issuer}/.well-known/openid-configuration`) {
          return new Response(JSON.stringify({ issuer, jwks_uri: `${issuer}/jwks` }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        if (url === `${issuer}/jwks`) {
          return new Response(JSON.stringify({ keys: [publicJwk] }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }
        return new Response('not found', { status: 404 });
      }),
    );
  });

  async function tokenFor(audience: string) {
    return new SignJWT({ sub: 'mcp-audience-user', groups: [] })
      .setProtectedHeader({ alg: 'RS256', kid: 'mcp-key' })
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey);
  }

  it('accepts the /mcp address as an audience, but not other addresses', async () => {
    const audiences = mcpTokenAudiences('valopankki-client', 'https://valopankki.example.org/');
    expect(audiences).toEqual(['valopankki-client', 'https://valopankki.example.org/mcp']);

    const mcpToken = await tokenFor('https://valopankki.example.org/mcp');
    const verified = await verifyTunnusToken(mcpToken, { issuer, audience: audiences });
    expect(verified.sub).toBe('mcp-audience-user');

    const apiToken = await tokenFor('https://valopankki.example.org');
    await expect(verifyTunnusToken(apiToken, { issuer, audience: audiences })).rejects.toThrow();
    const otherToken = await tokenFor('https://evil.example.org/mcp');
    await expect(verifyTunnusToken(otherToken, { issuer, audience: audiences })).rejects.toThrow();
  });

  it('keeps only the client id when no public URL is configured', () => {
    expect(mcpTokenAudiences('valopankki-client', undefined)).toEqual(['valopankki-client']);
  });
});
