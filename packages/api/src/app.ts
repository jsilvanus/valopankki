import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import fastifyStatic from '@fastify/static';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

import { canvaRoutes } from './routes/canva.js';
import { assetRoutes } from './routes/assets.js';
import { brandKitRoutes } from './routes/brand-kit.js';
import { collectionRoutes } from './routes/collections.js';
import { usageRoutes } from './routes/usage.js';
import { adminRoutes } from './routes/admin.js';
import { notificationRoutes } from './routes/notifications.js';
import { personalRoutes } from './routes/personal.js';
import { meRoutes } from './routes/me.js';
import { parishRoutes } from './routes/parishes.js';
import { mountMcpHttp } from './mcp/http.js';
import { registerAuthRoutes } from './routes/auth.js';
import { clearanceRoutes } from './routes/clearance.js';
import { createOIDCService } from './services/oidcService.js';
import { loggerOptions, registerMetrics } from './observability.js';

export async function buildApp(): Promise<FastifyInstance> {
  const rawDomainPath = (process.env.DOMAIN_PATH || '/').trim();
  const domainPath = rawDomainPath === '/' ? '/' : `/${rawDomainPath.replace(/^\/+|\/+$/g, '')}`;
  const apiPrefix = domainPath === '/' ? '' : domainPath;

  const app = Fastify({
    logger: loggerOptions(),
    rewriteUrl: (req) => {
      const url = req.url || '/';
      if (
        apiPrefix &&
        (url === apiPrefix || url.startsWith(`${apiPrefix}/`) || url.startsWith(`${apiPrefix}?`))
      ) {
        const stripped = url.slice(apiPrefix.length);
        return stripped.startsWith('/') ? stripped : `/${stripped}`;
      }
      return url;
    },
  });

  // 0. Request metrics and GET /metrics (bearer-token gated, see observability.ts)
  registerMetrics(app);

  // 1. CORS for Canva iframes and Web UI. Never reflect arbitrary origins.
  const corsOrigins = (process.env.CORS_ORIGINS || 'https://app-aagrmsxkmvw.canva-apps.com')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  await app.register(cors, {
    origin: corsOrigins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Parish-Slug'],
    credentials: true,
  });

  // 1b. Cookie support for session tokens
  await app.register(cookie);

  // 2. Multipart for media uploads (up to 50MB)
  await app.register(multipart, {
    limits: {
      fileSize: 50 * 1024 * 1024,
    },
  });

  // 3. OpenAPI Documentation (Requirement)
  await app.register(swagger, {
    openapi: {
      info: {
        title: 'Valopankki Media Library & Canva API',
        description:
          'API-first rights-managed media library, parish brand kit repository, and dedicated Canva integration endpoints',
        version: '1.0.0',
      },
      servers: [
        { url: 'http://localhost:3000', description: 'Local Development Server' },
        {
          url: 'https://valopankki.riihimaenseurakunta.fi',
          description: 'Production Server',
        },
      ],
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            bearerFormat: 'JWT',
            description: 'Tunnus OIDC access token with valopankki-* group claims',
          },
        },
      },
      security: [{ bearerAuth: [] }],
    },
  });

  await app.register(swaggerUi, {
    routePrefix: '/docs',
    uiConfig: {
      docExpansion: 'list',
      deepLinking: true,
    },
  });

  // Health check
  app.get('/health', async () => ({ status: 'ok', service: 'valopankki-api' }));

  // 4. Register authentication routes (Traefik stripprefix + rewriteUrl normalize subpath)
  await registerAuthRoutes(app, {
    oidcService: createOIDCService(),
    publicUrl: process.env.PUBLIC_URL || 'http://localhost:3000',
    domainPath: apiPrefix,
  });

  // 5. Dedicated Canva API
  await app.register(canvaRoutes, { prefix: '/api/canva/v1' });
  await app.register(clearanceRoutes, { prefix: '/api/v1/clearance' });

  // 6. General Core Media Library API
  await app.register(assetRoutes, { prefix: '/api/v1/assets' });
  await app.register(brandKitRoutes, { prefix: '/api/v1/brand-kit' });
  await app.register(collectionRoutes, { prefix: '/api/v1/collections' });
  await app.register(usageRoutes, { prefix: '/api/v1/usage-logs' });
  await app.register(notificationRoutes, { prefix: '/api/v1/notifications' });
  await app.register(personalRoutes, { prefix: '/api/v1/personal' });
  await app.register(meRoutes, { prefix: '/api/v1/me' });
  await app.register(parishRoutes, { prefix: '/api/v1/parishes' });

  // 7. Superuser & Tenant Control API
  await app.register(adminRoutes, { prefix: '/api/v1/admin' });

  // 8. Model Context Protocol (MCP) Streamable HTTP Server
  await mountMcpHttp(app);

  // 9. Static Web Frontend (Vite Single Page Application)
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const webDistPath = process.env.WEB_DIST_PATH || resolve(currentDir, '../../web/dist');

  if (existsSync(webDistPath)) {
    // Static assets only. index.html is served by the fallback below so that its <base href>
    // can be set at runtime. The web build uses relative asset URLs, so this tag is required
    // at the root and under DOMAIN_PATH alike.
    await app.register(fastifyStatic, {
      root: webDistPath,
      prefix: '/',
      index: false,
      wildcard: false,
    });

    const indexHtmlPath = resolve(webDistPath, 'index.html');
    const baseHref = `${apiPrefix}/`;
    let indexHtml: string | null = null;
    const getIndexHtml = (): string => {
      if (indexHtml === null) {
        const raw = readFileSync(indexHtmlPath, 'utf-8').replace(/<base\b[^>]*>\s*/gi, '');
        const headPattern = /<head(?:\s[^>]*)?>/i;
        indexHtml = headPattern.test(raw)
          ? raw.replace(headPattern, (head) => `${head}\n  <base href="${baseHref}" />`)
          : raw.replace(/<!doctype[^>]*>/i, (doctype) => `${doctype}\n<base href="${baseHref}" />`);
      }
      return indexHtml;
    };

    app.setNotFoundHandler((request, reply) => {
      if (
        request.url.startsWith('/api') ||
        request.url.startsWith('/mcp') ||
        request.url.startsWith('/docs') ||
        request.url.startsWith('/oauth') ||
        request.url.startsWith('/health') ||
        request.url.startsWith('/.well-known')
      ) {
        return reply.code(404).send({ error: 'Not Found' });
      }
      return reply.type('text/html; charset=utf-8').send(getIndexHtml());
    });
  }

  return app;
}
