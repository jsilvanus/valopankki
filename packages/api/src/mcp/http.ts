import type { IncomingMessage } from 'node:http';
import type { FastifyInstance } from 'fastify';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import type { AuthInfo } from '@modelcontextprotocol/sdk/server/auth/types.js';
import type { Transport } from '@modelcontextprotocol/sdk/shared/transport.js';
import { createValopankkiMcpServer } from './server.js';
import {
  verifyTunnusToken,
  parseValopankkiGroup,
  evaluateAccess,
  type RightsLevel,
  type ValopankkiRight,
} from '../auth.js';
import { prisma } from '../db.js';

export interface McpHttpOptions {
  publicUrl?: string;
  oidcIssuer?: string;
}

export function wwwAuthenticate(publicUrl: string, error?: string, description?: string): string {
  return (
    `Bearer resource_metadata="${publicUrl}/.well-known/oauth-protected-resource/mcp", scope="viewer"` +
    (error ? `, error="${error}", error_description="${description || 'The access token is invalid or expired.'}"` : '')
  );
}

function methodNotAllowed() {
  return {
    jsonrpc: '2.0' as const,
    error: { code: -32000, message: 'Method not allowed.' },
    id: null,
  };
}

export async function mountMcpHttp(app: FastifyInstance, options: McpHttpOptions = {}): Promise<void> {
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
    let payload: { sub: string; email: string; name: string; groups: string[] };

    try {
      payload = await verifyTunnusToken(token);
    } catch (err) {
      return challenge(401, 'invalid_token', err instanceof Error ? err.message : 'Invalid token');
    }

    const parsedRights = payload.groups
      .map(parseValopankkiGroup)
      .filter((r): r is ValopankkiRight => r !== null);

    // Determine active parish slug
    const headerParish = request.headers['x-parish-slug'];
    let parishSlug = typeof headerParish === 'string' ? headerParish.trim().toLowerCase() : '';

    if (!parishSlug) {
      const found = parsedRights.find((r) => r.parish);
      parishSlug = found?.parish || 'riihimaki';
    }

    // Determine highest rights level for this parish
    let rightsLevel: RightsLevel | null = null;
    if (evaluateAccess(parsedRights, parishSlug, 'all', 'admin')) {
      rightsLevel = 'admin';
    } else if (evaluateAccess(parsedRights, parishSlug, 'all', 'editor')) {
      rightsLevel = 'editor';
    } else if (evaluateAccess(parsedRights, parishSlug, 'all', 'uploader')) {
      rightsLevel = 'uploader';
    } else if (evaluateAccess(parsedRights, parishSlug, 'all', 'viewer')) {
      rightsLevel = 'viewer';
    }

    if (!rightsLevel) {
      return challenge(403, 'insufficient_scope', `No Valopankki access for parish '${parishSlug}'`);
    }

    // Resolve tenant organization from DB
    let org = await prisma.organization.findUnique({
      where: { slug: parishSlug },
    });

    if (!org) {
      org = await prisma.organization.upsert({
        where: { slug: parishSlug },
        update: {},
        create: {
          name: `${parishSlug.toUpperCase()} Seurakunta`,
          slug: parishSlug,
        },
      });
    }

    // Resolve user in DB
    let user = await prisma.user.findFirst({
      where: {
        OR: [{ sub: payload.sub }, { email: payload.email }],
      },
    });

    if (!user) {
      user = await prisma.user.create({
        data: {
          sub: payload.sub,
          email: payload.email,
          name: payload.name,
        },
      });
    }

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

  // 4. RFC 9728 Discovery endpoint
  app.get('/.well-known/oauth-protected-resource/mcp', async (request, reply) => {
    const publicUrl = getPublicUrl(request);
    const issuer = options.oidcIssuer || process.env.OIDC_ISSUER || 'https://tunnus.riihimaenseurakunta.fi';
    return reply.send({
      resource: `${publicUrl}/mcp`,
      authorization_servers: [issuer],
      scopes_supported: ['viewer', 'uploader', 'editor', 'admin'],
      bearer_methods_supported: ['header'],
    });
  });
}
