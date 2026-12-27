import type { FastifyRequest, FastifyReply } from 'fastify';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { randomUUID } from 'node:crypto';
import { prisma, withOrganizationSlug } from './db.js';
import type { PrismaClient } from '@prisma/client';
import { findActiveSession } from './services/webSession.js';

export type RightsLevel = 'viewer' | 'user' | 'uploader' | 'editor' | 'admin';

const RIGHTS_LEVEL_RANK: Record<RightsLevel, number> = {
  viewer: 1,
  user: 2,
  uploader: 3,
  editor: 4,
  admin: 5,
};

export interface ValopankkiRight {
  parish: string | null; // e.g. 'riihimaki', or null for universal
  collection: string; // e.g. 'brand', 'general', 'all'
  level: RightsLevel; // 'viewer' | 'user' | 'uploader' | 'editor' | 'admin'
}

export interface AuthContext {
  userId: string;
  sub: string;
  email: string | null;
  name: string;
  parishSlug: string;
  orgId: string;
  isSuperuser: boolean;
  rights: ValopankkiRight[];
  canAccess(collection: string, requiredLevel: RightsLevel): boolean;
}

declare module 'fastify' {
  interface FastifyRequest {
    auth?: AuthContext;
  }
}

export function isSuperuserGroup(group: string): boolean {
  const trimmed = group.trim().toLowerCase();
  return (
    trimmed === 'valopankki-superuser' ||
    trimmed === 'valopankki-platform-admin' ||
    trimmed === 'system:superuser' ||
    trimmed === 'role:superuser' ||
    trimmed === 'valopankki-all-admin'
  );
}

/**
 * Parses groups from Tunnus OIDC claim.
 * Syntax: `[parish/<parish-slug>/]valopankki-<collection>-<rightslevel>`
 * Examples:
 *   - "parish/riihimaki/valopankki-brand-viewer"
 *   - "parish/riihimaki/valopankki-all-admin"
 *   - "valopankki-brand-editor"
 */
export function parseValopankkiGroup(group: string): ValopankkiRight | null {
  const trimmed = group.trim();
  const pattern =
    /^(?:parish\/([a-zA-Z0-9_-]+)\/)?valopankki-([a-zA-Z0-9_-]+)-(viewer|user|uploader|editor|admin)$/;
  const match = pattern.exec(trimmed);
  if (!match) return null;

  return {
    parish: match[1] || null,
    collection: match[2] || 'all',
    level: match[3] as RightsLevel,
  };
}

export function evaluateAccess(
  rights: ValopankkiRight[],
  parishSlug: string,
  targetCollection: string,
  requiredLevel: RightsLevel,
): boolean {
  const reqRank = RIGHTS_LEVEL_RANK[requiredLevel];

  for (const r of rights) {
    // If scoped to a specific parish, it must match the active parish
    if (r.parish && r.parish.toLowerCase() !== parishSlug.toLowerCase()) {
      continue;
    }

    // Collection match: 'all' covers all collections, otherwise exact match
    const collectionMatches =
      targetCollection === '*' ||
      r.collection === 'all' ||
      r.collection.toLowerCase() === targetCollection.toLowerCase();
    if (!collectionMatches) continue;

    // Check level rank
    if (RIGHTS_LEVEL_RANK[r.level] >= reqRank) {
      return true;
    }
  }

  return false;
}

/**
 * Parish slugs the rights grant at viewer level or above, in any collection.
 * Universal rights (no parish) name no parish and are left out, so they never widen
 * the list. Callers must not treat the result as access to every collection.
 */
export function parishSlugsFromRights(rights: ValopankkiRight[]): string[] {
  const slugs = new Set<string>();
  for (const r of rights) {
    if (r.parish && RIGHTS_LEVEL_RANK[r.level] >= RIGHTS_LEVEL_RANK.viewer) {
      slugs.add(r.parish.toLowerCase());
    }
  }
  return [...slugs].sort();
}

type RemoteJwks = ReturnType<typeof createRemoteJWKSet>;

const jwksCache = new Map<string, Promise<RemoteJwks>>();

/** Resolve the signing-key endpoint from OIDC discovery; issuer paths are significant. */
export async function discoverJwksUri(issuer: string, fetcher: typeof fetch = fetch): Promise<URL> {
  const normalizedIssuer = issuer.replace(/\/+$/, '');
  const discoveryUrl = new URL(`${normalizedIssuer}/.well-known/openid-configuration`);

  let response: Response;
  try {
    response = await fetcher(discoveryUrl, {
      headers: { Accept: 'application/json' },
      redirect: 'follow',
    });
  } catch (error) {
    throw new Error(
      `OIDC discovery request failed for ${discoveryUrl}: ${error instanceof Error ? error.message : String(error)}`,
    );
  }
  if (!response.ok) {
    throw new Error(
      `OIDC discovery request failed: GET ${discoveryUrl} returned HTTP ${response.status} ${response.statusText}`,
    );
  }

  const metadata = (await response.json()) as { issuer?: unknown; jwks_uri?: unknown };
  if (metadata.issuer !== normalizedIssuer) {
    throw new Error(
      `OIDC discovery issuer mismatch: configured '${normalizedIssuer}', received '${String(metadata.issuer)}'`,
    );
  }
  if (typeof metadata.jwks_uri !== 'string' || !metadata.jwks_uri) {
    throw new Error(`OIDC discovery document at ${discoveryUrl} has no jwks_uri`);
  }

  const jwksUrl = new URL(metadata.jwks_uri);
  if (jwksUrl.protocol !== 'https:' && jwksUrl.hostname !== 'localhost') {
    throw new Error(`OIDC jwks_uri must use HTTPS: ${jwksUrl}`);
  }
  return jwksUrl;
}

async function getJwks(issuer: string): Promise<RemoteJwks> {
  const normalizedIssuer = issuer.replace(/\/+$/, '');
  let cached = jwksCache.get(normalizedIssuer);
  if (!cached) {
    cached = discoverJwksUri(normalizedIssuer)
      .then((jwksUrl) => createRemoteJWKSet(jwksUrl))
      .catch((error) => {
        jwksCache.delete(normalizedIssuer);
        throw error;
      });
    jwksCache.set(normalizedIssuer, cached);
  }
  return cached;
}

export interface VerifyTokenOptions {
  issuer?: string;
  /** One audience, or a list; the token must carry one of them. */
  audience?: string | string[];
}

const NON_PRODUCTION_NODE_ENVS = new Set(['development', 'test']);

/**
 * Mock test tokens are accepted only when AUTH_TEST_TOKENS is exactly 'true' and NODE_ENV is
 * exactly 'development' or 'test'. An unset NODE_ENV does not count.
 */
export function testTokensAllowed(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.AUTH_TEST_TOKENS === 'true' && NON_PRODUCTION_NODE_ENVS.has(env.NODE_ENV ?? '');
}

/**
 * Start-up check: refuses to run with mock test tokens enabled outside development and test.
 */
export function assertAuthConfig(env: NodeJS.ProcessEnv = process.env): void {
  if (env.AUTH_TEST_TOKENS === 'true' && !testTokensAllowed(env)) {
    throw new Error(
      'AUTH_TEST_TOKENS=true is only allowed when NODE_ENV is development or test. Refusing to start.',
    );
  }
}

/**
 * Verifies Bearer token.
 * Supports:
 * 1. Standard OIDC JWT from Tunnus (verified with JWKS)
 * 2. Mock dev/test tokens in the form `mock:<sub/email>:<parishSlug>:<comma-separated-groups>`,
 *    only when `testTokensAllowed()` is true. Otherwise they are rejected before any network call.
 *    A `-` in the email position means the token carries no email address.
 *
 * `email` and `accountType` are null when the identity provider omits them or sends a blank
 * value. `accountType` other than `'person'` marks an agent.
 */
export async function verifyTunnusToken(
  token: string,
  options: VerifyTokenOptions = {},
): Promise<VerifiedTunnusToken> {
  // Test/development mock token support
  if (token.startsWith('mock:')) {
    if (!testTokensAllowed()) {
      throw new Error('Invalid token');
    }
    const parts = token.slice(5).split(':');
    const sub = parts[0] || 'mock-user-1';
    const email = parts[1] === '-' ? null : parts[1] || `${sub}@riihimaenseurakunta.fi`;
    const name = parts[2] || 'Test User';
    const groups = parts[3] ? parts[3].split(',') : ['parish/riihimaki/valopankki-all-admin'];
    return { sub, email, name, groups, accountType: null };
  }

  const issuer =
    options.issuer || process.env.OIDC_ISSUER || 'https://tunnus.riihimaenseurakunta.fi';
  const jwks = await getJwks(issuer);

  const { payload } = await jwtVerify(token, jwks, {
    issuer,
    audience: options.audience || process.env.OIDC_CLIENT_ID || 'valopankki',
  });

  const sub = String(payload.sub || '');
  const email = blankToNull(payload.email);
  const name = blankToNull(payload.name) ?? email ?? 'Käyttäjä';
  const groups: string[] = Array.isArray(payload.groups) ? payload.groups.map(String) : [];
  const accountType = blankToNull(payload.account_type);

  return { sub, email, name, groups, accountType };
}

export interface VerifiedTunnusToken {
  sub: string;
  email: string | null;
  name: string;
  groups: string[];
  accountType: string | null;
}

function blankToNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed === '' ? null : trimmed;
}

/**
 * Returns true when the token's account type marks an agent rather than a person.
 * A missing account type is a person.
 */
export function isAgentAccount(accountType: string | null | undefined): boolean {
  return accountType != null && accountType !== 'person';
}

/**
 * Fastify preHandler hook to enforce Tunnus OIDC authentication
 */
export function requireAuth(minCollection = 'all', minLevel: RightsLevel = 'viewer') {
  return authenticateWith(minCollection, minLevel, true);
}

/**
 * Authenticates a Tunnus token without requiring any rights. For endpoints that answer
 * from the caller's own rights (for example `GET /api/v1/parishes/mine`), an empty answer
 * is the right result for a user with no rights.
 */
export function requireAuthenticated() {
  return authenticateWith('*', 'viewer', false);
}

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

interface Refusal {
  status: 401 | 403;
  body: { statusCode: number; error: string; message: string; code: string };
}

type Identity = { ok: true; token: VerifiedTunnusToken } | { ok: false; refusal: Refusal };

function authRequired(): Refusal {
  return {
    status: 401,
    body: {
      statusCode: 401,
      error: 'Unauthorized',
      message: 'Missing or invalid Bearer authorization header',
      code: 'AUTH_REQUIRED',
    },
  };
}

// The same characters the Tunnus group names allow (see parseValopankkiGroup).
export const PARISH_SLUG_PATTERN = /^[a-z0-9_-]{1,100}$/;

const findOrganization = (slug: string) =>
  withOrganizationSlug(slug, (tx) => tx.organization.findUnique({ where: { slug } }));

/**
 * Finds the organization for a parish slug without creating it. Used when the person has no
 * rights there, so a request with an invented slug cannot create an organization.
 */
async function lookupOrganization(slug: string) {
  if (!PARISH_SLUG_PATTERN.test(slug)) return null;
  return findOrganization(slug);
}

/**
 * Finds the organization for a parish slug, creating it on first use. Runs under the slug-only
 * tenant context from db.ts, so the lookup works for the non-superuser application role. A
 * new organization is inserted under the id the same transaction sets as its tenant context.
 * Only called for a person who holds rights in that parish.
 */
export async function ensureOrganization(slug: string, client: PrismaClient = prisma) {
  if (!PARISH_SLUG_PATTERN.test(slug)) return null;
  const find = (tx: Parameters<Parameters<typeof withOrganizationSlug>[1]>[0]) =>
    tx.organization.findUnique({ where: { slug } });

  const existing = await withOrganizationSlug(slug, find, client);
  if (existing) return existing;

  try {
    return await withOrganizationSlug(
      slug,
      async (tx) => {
        const id = randomUUID();
        await tx.$executeRawUnsafe(`SELECT set_config('app.current_org_id', $1, true)`, id);
        return tx.organization.create({
          data: {
            id,
            slug,
            name: `${slug.charAt(0).toUpperCase() + slug.slice(1)}n seurakunta`,
          },
        });
      },
      client,
    );
  } catch (err: unknown) {
    // Another request created the same parish first: read the row it made.
    if (databaseErrorCode(err) !== 'P2002') throw err;
    const created = await withOrganizationSlug(slug, find, client);
    if (!created) throw err;
    return created;
  }
}

/**
 * The error code of a failed database query, such as Prisma's P2002 or the PostgreSQL SQLSTATE
 * (42501 for a row-level security refusal). Prisma's unknown-request errors carry the SQLSTATE
 * only inside their message, so it is read from there; the message itself is never logged.
 */
function databaseErrorCode(err: unknown): string | undefined {
  const code = (err as { code?: unknown } | null)?.code;
  if (typeof code === 'string') return code;
  const message = err instanceof Error ? err.message : '';
  return /code: "([0-9A-Z]{5})"/.exec(message)?.[1];
}

function hasParishHeader(request: FastifyRequest): boolean {
  const value = request.headers['x-parish-slug'];
  return typeof value === 'string' && value.trim() !== '';
}

/**
 * Who the request is from.
 * - An Authorization header authenticates the request by its bearer token alone. A bad bearer
 *   is refused and never falls back to the cookie.
 * - Without the header, the browser session cookie is used. A state-changing request on that
 *   cookie must also carry X-Parish-Slug: the web client always sends it, and another origin
 *   cannot send it without a CORS preflight.
 */
async function identify(request: FastifyRequest): Promise<Identity> {
  const authHeader = request.headers.authorization;

  if (authHeader !== undefined) {
    if (!authHeader.startsWith('Bearer ')) {
      return { ok: false, refusal: authRequired() };
    }
    try {
      return { ok: true, token: await verifyTunnusToken(authHeader.slice(7).trim()) };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Invalid token';
      return {
        ok: false,
        refusal: {
          status: 401,
          body: { statusCode: 401, error: 'Unauthorized', message, code: 'AUTH_FAILED' },
        },
      };
    }
  }

  const session = await findActiveSession(request.cookies?.session_token);
  if (!session) {
    return { ok: false, refusal: authRequired() };
  }
  if (!SAFE_METHODS.has(request.method) && !hasParishHeader(request)) {
    return {
      ok: false,
      refusal: {
        status: 403,
        body: {
          statusCode: 403,
          error: 'Forbidden',
          message: 'State-changing requests with a browser session must send X-Parish-Slug',
          code: 'CSRF_HEADER_REQUIRED',
        },
      },
    };
  }
  return {
    ok: true,
    token: {
      sub: session.userSub,
      email: session.userEmail,
      name: session.userName ?? session.userEmail ?? 'Käyttäjä',
      groups: session.userGroups,
      accountType: null,
    },
  };
}

function authenticateWith(minCollection: string, minLevel: RightsLevel, enforce: boolean) {
  return async function authenticate(request: FastifyRequest, reply: FastifyReply) {
    try {
      const identity = await identify(request);
      if (!identity.ok) {
        return reply.status(identity.refusal.status).send(identity.refusal.body);
      }
      const payload = identity.token;

      const isSuperuser = payload.groups.some(isSuperuserGroup);
      const parsedRights = payload.groups
        .map(parseValopankkiGroup)
        .filter((r): r is ValopankkiRight => r !== null);

      // Determine active parish
      const headerParish = request.headers['x-parish-slug'];
      let parishSlug = typeof headerParish === 'string' ? headerParish.trim().toLowerCase() : '';

      if (!parishSlug) {
        // Find first parish specified in rights, or default to 'riihimaki'
        const found = parsedRights.find((r) => r.parish);
        parishSlug = found?.parish?.toLowerCase() || 'riihimaki';
      }

      // Check if user has required level (superusers always have full access).
      // Fails closed: no matching right, in this parish, is a 403, whatever other rights the
      // user holds. An admin right in one parish is not admin rights in another.
      const hasAccess =
        isSuperuser || evaluateAccess(parsedRights, parishSlug, minCollection, minLevel);
      if (enforce && !hasAccess) {
        return reply.status(403).send({
          statusCode: 403,
          error: 'Forbidden',
          message: `Insufficient rights for collection '${minCollection}' at level '${minLevel}'`,
          code: 'INSUFFICIENT_RIGHTS',
        });
      }

      // Organization for this parish. Created only for a person with rights there. Anyone else
      // gets the existing organization if there is one, and otherwise a refusal, so an invented
      // slug never creates a parish.
      const org = hasAccess
        ? await ensureOrganization(parishSlug)
        : await lookupOrganization(parishSlug);
      // Only the routes that do not enforce rights (requireAuthenticated) reach here without an
      // organization. They do not use orgId for tenant data.
      if (!org && enforce) {
        return reply.status(403).send({
          statusCode: 403,
          error: 'Forbidden',
          message: 'No such parish for this account',
          code: 'PARISH_UNAVAILABLE',
        });
      }

      // Sync user record. Found by sub only; an address may be absent.
      const user = await prisma.user.upsert({
        where: { sub: payload.sub },
        // Keep the saved address current. A sign-in without one must not erase a saved address.
        update: payload.email ? { email: payload.email } : {},
        create: {
          sub: payload.sub,
          email: payload.email,
          name: payload.name,
        },
      });

      // Bind to request
      request.auth = {
        userId: user.id,
        sub: payload.sub,
        email: payload.email,
        name: payload.name,
        parishSlug,
        orgId: org?.id ?? '',
        isSuperuser,
        rights: parsedRights,
        canAccess: (collection: string, requiredLevel: RightsLevel) =>
          isSuperuser || evaluateAccess(parsedRights, parishSlug, collection, requiredLevel),
      };
    } catch (err: unknown) {
      // A failure here is on the server side (for example a database error while the user or
      // organization is looked up), not a bad sign-in. A 401 would send the browser back to the
      // sign-in page, so answer 500. Only the error name and code are logged, never the message
      // or any user data.
      const errorName = err instanceof Error ? err.name : 'UnknownError';
      const errorCode = databaseErrorCode(err);
      request.log.error(
        { errorName, errorCode },
        'Authentication failed after the session was read',
      );
      return reply.status(500).send({
        statusCode: 500,
        error: 'Internal Server Error',
        message: 'Authentication could not be completed. Try again later.',
        code: 'AUTH_INTERNAL',
      });
    }
  };
}

/**
 * Fastify preHandler hook to enforce superuser / platform admin access
 */
export function requireSuperuser() {
  const authMiddleware = requireAuth();
  return async function authenticateSuperuser(request: FastifyRequest, reply: FastifyReply) {
    if (!request.auth) {
      await authMiddleware(request, reply);
      if (reply.sent) return;
    }

    if (!request.auth?.isSuperuser) {
      return reply.status(403).send({
        statusCode: 403,
        error: 'Forbidden',
        message: 'Superuser / Platform Admin privilege required',
        code: 'SUPERUSER_REQUIRED',
      });
    }
  };
}
