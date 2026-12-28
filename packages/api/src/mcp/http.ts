import type { IncomingMessage } from 'node:http';
import type { FastifyInstance, FastifyReply } from 'fastify';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { createValopankkiMcpServer } from './server.js';
import {
  verifyTunnusToken,
  type VerifiedTunnusToken,
  parseValopankkiGroup,
  evaluateAccess,
  type RightsLevel,
  type ValopankkiRight,
} from '../auth.js';
import { prisma } from '../db.js';
import { findOrganizationForParish } from '../auth.js';

export interface McpHttpOptions {
  publicUrl?: string;
  oidcIssuer?: string;
}

export function wwwAuthenticate(publicUrl: string, error?: string, description?: string): string {
  return (
    `Bearer resource_metadata="${publicUrl}/.well-known/oauth-protected-resource/mcp", scope="viewer"` +
    (error
      ? `, error="${error}", error_description="${description || 'The access token is invalid or expired.'}"`
      : '')
  );
}

function methodNotAllowed() {
  return {
    jsonrpc: '2.0' as const,
    error: { code: -32000, message: 'Method not allowed.' },
    id: null,
  };
}

/**
 * Audiences accepted on /mcp: the Tunnus client id, plus this server's own /mcp address when it
 * is configured (BASE_URL or publicUrl). It is never taken from the request Host header.
 * Any other audience is refused by verifyTunnusToken.
 */
export function mcpTokenAudiences(
  clientId: string | undefined,
  configuredPublicUrl: string | undefined,
): string[] {
  const audiences = [clientId || 'valopankki'];
  if (configuredPublicUrl) {
    audiences.push(`${configuredPublicUrl.replace(/\/+$/, '')}/mcp`);
  }
  return audiences;
}

export async function mountMcpHttp(
  app: FastifyInstance,
  options: McpHttpOptions = {},
): Promise<void> {
  const getPublicUrl = (req: { protocol: string; hostname: string }): string => {
    return options.publicUrl || process.env.BASE_URL || `${req.protocol}://${req.hostname}`;
  };

  // 1. POST /mcp (Streamable HTTP JSON-RPC endpoint)
  app.post('/mcp', async (request, reply) => {
    const publicUrl = getPublicUrl(request);
    const authHeader = request.headers.authorization;

    const challenge = (code = 401, error?: string, desc?: string) =>
      reply
        .code(code)
        .header('WWW-Authenticate', wwwAuthenticate(publicUrl, error, desc))
        .send({ error: error || 'unauthorized', message: desc || 'Authentication required' });

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return challenge(401, 'invalid_token', 'Missing or invalid Bearer token header');
    }

    const token = authHeader.slice(7).trim();
    let payload: VerifiedTunnusToken;

    try {
      payload = await verifyTunnusToken(token, {
        audience: mcpTokenAudiences(
          process.env.OIDC_CLIENT_ID,
          options.publicUrl || process.env.BASE_URL,
        ),
      });
    } catch (err) {
      return challenge(401, 'invalid_token', err instanceof Error ? err.message : 'Invalid token');
    }

    const parsedRights = payload.groups
      .map(parseValopankkiGroup)
      .filter((r): r is ValopankkiRight => r !== null);

    // Determine active parish slug
    const parishSlug = resolveParishSlug(request.headers['x-parish-slug'], parsedRights);

    // Determine highest rights level for this parish
    let rightsLevel: RightsLevel | null = null;
    if (evaluateAccess(parsedRights, parishSlug, 'all', 'admin')) {
      rightsLevel = 'admin';
    } else if (evaluateAccess(parsedRights, parishSlug, 'all', 'editor')) {
      rightsLevel = 'editor';
    } else if (evaluateAccess(parsedRights, parishSlug, 'all', 'uploader')) {
      rightsLevel = 'uploader';
    } else if (evaluateAccess(parsedRights, parishSlug, 'all', 'user')) {
      rightsLevel = 'user';
    } else if (evaluateAccess(parsedRights, parishSlug, 'all', 'viewer')) {
      rightsLevel = 'viewer';
    }

    if (!rightsLevel) {
      return challenge(
        403,
        'insufficient_scope',
        `No Valopankki access for parish '${parishSlug}'`,
      );
    }

    // Resolve tenant organization the same way as the web sign-in: under the slug context, so the
    // non-superuser application role can see it, and with the same name rule.
    const org = await findOrganizationForParish(parishSlug);
    if (!org) {
      return challenge(
        403,
        'insufficient_scope',
        `No Valopankki access for parish '${parishSlug}'`,
      );
    }

    // Resolve user in DB by sub only. Two people without an address must not share a row,
    // and an address is never used to find or create a user.
    const user = await prisma.user.upsert({
      where: { sub: payload.sub },
      update: {},
      create: {
        sub: payload.sub,
        email: payload.email,
        name: payload.name,
      },
    });

    const authInfo: AuthInfo = {
      token,
      clientId: 'valopankki-mcp',
      scopes: ['mcp', rightsLevel],
      extra: {
        userId: user.id,
        orgId: org.id,
        parishSlug,
        rightsLevel,
        email: payload.email,
        name: payload.name,
      },
    };

    const server = createValopankkiMcpServer({
      publicUrl,
      orgId: org.id,
      userId: user.id,
      parishSlug,
      rightsLevel,
    });

    const transport = new StreamableHTTPServerTransport({});
    await server.connect(transport as unknown as Transport);

    reply.hijack();
    reply.raw.on('close', () => {
      transport.close().catch(() => {});
      server.close().catch(() => {});
    });

    const rawRequest = request.raw as IncomingMessage & { auth?: AuthInfo };
    rawRequest.auth = authInfo;
    await transport.handleRequest(rawRequest, reply.raw, request.body);
  });

  // 2. HEAD /mcp
  app.head('/mcp', async (_request, reply) => reply.code(200).send());

  // 3. GET /mcp and DELETE /mcp (Method Not Allowed)
  app.get('/mcp', async (_request, reply) => reply.code(405).send(methodNotAllowed()));
  app.delete('/mcp', async (_request, reply) => reply.code(405).send(methodNotAllowed()));

  // 4. RFC 9728 Discovery endpoints
  const sendProtectedResource = (
    req: { protocol: string; hostname: string },
    reply: FastifyReply,
  ) => {
    const publicUrl = getPublicUrl(req);
    const issuer =
      options.oidcIssuer || process.env.OIDC_ISSUER || 'https://tunnus.riihimaenseurakunta.fi';
    return reply.send({
      resource: `${publicUrl}/mcp`,
      authorization_servers: [issuer, publicUrl],
      scopes_supported: ['viewer', 'uploader', 'editor', 'admin', 'mcp'],
      bearer_methods_supported: ['header'],
    });
  };

  app.get('/.well-known/oauth-protected-resource/mcp', async (request, reply) =>
    sendProtectedResource(request, reply),
  );
  app.get('/.well-known/oauth-protected-resource', async (request, reply) =>
    sendProtectedResource(request, reply),
  );

  // 5. RFC 8414 Authorization Server Metadata
  app.get('/.well-known/oauth-authorization-server', async (request, reply) => {
    const publicUrl = getPublicUrl(request);
    return reply.send({
      issuer: publicUrl,
      authorization_endpoint: `${publicUrl}/oauth/authorize`,
      token_endpoint: `${publicUrl}/oauth/token`,
      response_types_supported: ['code'],
      grant_types_supported: ['authorization_code', 'refresh_token'],
      code_challenge_methods_supported: ['S256'],
      token_endpoint_auth_methods_supported: ['none', 'client_secret_post'],
      scopes_supported: ['viewer', 'uploader', 'editor', 'admin', 'mcp'],
    });
  });

  // 6. Non-Destructive OAuth 2.0 PKCE Relay to Tunnus OIDC
  app.get('/oauth/authorize', async (request, reply) => {
    const publicUrl = getPublicUrl(request);
    const issuer =
      options.oidcIssuer || process.env.OIDC_ISSUER || 'https://tunnus.riihimaenseurakunta.fi';
    const q = (request.query || {}) as Record<string, string | undefined>;

    // Build target authorization URL at Tunnus OIDC (/auth)
    const authUrl = new URL(`${issuer.replace(/\/+$/, '')}/auth`);
    for (const [key, value] of Object.entries(q)) {
      if (value !== undefined) {
        authUrl.searchParams.set(key, value);
      }
    }
    // Ensure resource parameter is bound to Valopankki's MCP endpoint
    if (!authUrl.searchParams.has('resource')) {
      authUrl.searchParams.set('resource', `${publicUrl}/mcp`);
    }

    return reply.redirect(authUrl.toString(), 302);
  });

  app.post('/oauth/token', async (request, reply) => {
    const publicUrl = getPublicUrl(request);
    const issuer =
      options.oidcIssuer || process.env.OIDC_ISSUER || 'https://tunnus.riihimaenseurakunta.fi';
    const body = (request.body || {}) as Record<string, string | undefined>;

    reply.header('Cache-Control', 'no-store');

    const formBody = new URLSearchParams();
    for (const [key, value] of Object.entries(body)) {
      if (value !== undefined) formBody.set(key, value);
    }
    if (!formBody.has('resource')) {
      formBody.set('resource', `${publicUrl}/mcp`);
    }

    try {
      const response = await fetch(`${issuer.replace(/\/+$/, '')}/token`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
        },
        body: formBody.toString(),
      });

      const data = await response.json().catch(() => null);
      return reply.code(response.status).send(data || { error: 'invalid_request' });
    } catch (err) {
      return reply.code(502).send({
        error: 'server_error',
        message: 'Failed to relay token request to Tunnus OIDC',
        detail: err instanceof Error ? err.message : String(err),
      });
    }
  });
}

/**
 * The parish a request acts for: the x-parish-slug header, else the first parish in the person's
 * groups, else riihimaki. Always lower case, as the organization slug is stored, whatever the
 * casing of the header or of the group name.
 */
export function resolveParishSlug(
  headerParish: string | string[] | undefined,
  rights: { parish: string | null }[],
): string {
  if (typeof headerParish === 'string' && headerParish.trim()) {
    return headerParish.trim().toLowerCase();
  }
  const found = rights.find((r) => r.parish);
  return (found?.parish || 'riihimaki').toLowerCase();
}
