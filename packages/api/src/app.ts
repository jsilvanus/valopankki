import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';
import fastifyStatic from '@fastify/static';
import { existsSync } from 'node:fs';
import { readFileSync } from 'node:fs';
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
import { mountMcpHttp } from './mcp/http.js';
import { registerAuthRoutes } from './routes/auth.js';
import { createOIDCService } from './services/oidcService.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });

  // 1. CORS for Canva iframes and Web UI
  await app.register(cors, {
    origin: true,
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

  // 4. Register authentication routes
  await registerAuthRoutes(app, {
    oidcService: createOIDCService(),
    publicUrl: process.env.PUBLIC_URL || 'http://localhost:3000',
  });

  // 5. Dedicated Canva API
  await app.register(canvaRoutes, { prefix: '/api/canva/v1' });

  // 6. General Core Media Library API
  await app.register(assetRoutes, { prefix: '/api/v1/assets' });
  await app.register(brandKitRoutes, { prefix: '/api/v1/brand-kit' });
  await app.register(collectionRoutes, { prefix: '/api/v1/collections' });
  await app.register(usageRoutes, { prefix: '/api/v1/usage-logs' });
  await app.register(notificationRoutes, { prefix: '/api/v1/notifications' });
  await app.register(personalRoutes, { prefix: '/api/v1/personal' });

  // 7. Superuser & Tenant Control API
  await app.register(adminRoutes, { prefix: '/api/v1/admin' });

  // 8. Model Context Protocol (MCP) Streamable HTTP Server
  await mountMcpHttp(app);

  // 9. Static Web Frontend (Vite Single Page Application)
  const currentDir = dirname(fileURLToPath(import.meta.url));
  const webDistPath = process.env.WEB_DIST_PATH || resolve(currentDir, '../../web/dist');
  const domainPath = process.env.DOMAIN_PATH || '/';

  logger.info(`Static files: webDistPath=${webDistPath}, DOMAIN_PATH=${domainPath}`);
  logger.info(`process.env keys containing DOMAIN: ${Object.keys(process.env).filter(k => k.includes('DOMAIN')).map(k => `${k}=${process.env[k]}`).join(', ')}`);

  if (existsSync(webDistPath)) {
    // Serve static assets and fallback
    await app.register(fastifyStatic, {
      root: webDistPath,
      prefix: '/',
      wildcard: false,
    });

    // For subdirectory deployments, inject base tag into index.html
    if (domainPath && domainPath !== '/') {
      logger.info(`Registering onSend hook to inject base tag: ${domainPath}`);
      app.addHook('onSend', async (request, reply, payload) => {
        const contentType = reply.getHeader('content-type');
        // Inject base tag for index.html responses (at root or via fallback)
        if (typeof contentType === 'string' && contentType.includes('text/html')) {
          let html: string;
          if (Buffer.isBuffer(payload)) {
            html = payload.toString('utf-8');
          } else if (typeof payload === 'string') {
            html = payload;
          } else {
            // For streams or other types, don't modify
            return payload;
          }
          
          if (!html.includes('<base')) {
            html = html.replace(
              '</head>',
              `  <base href="${domainPath}" />\n  </head>`
            );
          }
          return html;
        }
        return payload;
      });
    }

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
      return reply.sendFile('index.html');
    });
  }

  return app;
}
