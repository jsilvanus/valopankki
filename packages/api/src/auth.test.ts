import { describe, it, expect } from 'vitest';
import Fastify from 'fastify';
import {
  parseValopankkiGroup,
  evaluateAccess,
  parishSlugsFromRights,
  requireAuth,
} from './auth.js';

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
