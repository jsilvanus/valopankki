import Fastify, { type FastifyInstance } from 'fastify';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import swagger from '@fastify/swagger';
import swaggerUi from '@fastify/swagger-ui';

import { canvaRoutes } from './routes/canva.js';
import { assetRoutes } from './routes/assets.js';
import { brandKitRoutes } from './routes/brand-kit.js';
import { collectionRoutes } from './routes/collections.js';
import { usageRoutes } from './routes/usage.js';
import { mountMcpHttp } from './mcp/http.js';

export async function buildApp(): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });

  // 1. CORS for Canva iframes and Web UI
  await app.register(cors, {
    origin: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Authorization', 'Content-Type', 'X-Parish-Slug'],
    credentials: true,
  });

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

  // 4. Dedicated Canva API
  await app.register(canvaRoutes, { prefix: '/api/canva/v1' });

  // 5. General Core Media Library API
  await app.register(assetRoutes, { prefix: '/api/v1/assets' });
  await app.register(brandKitRoutes, { prefix: '/api/v1/brand-kit' });
  await app.register(collectionRoutes, { prefix: '/api/v1/collections' });
  await app.register(usageRoutes, { prefix: '/api/v1/usage-logs' });

  // 6. Model Context Protocol (MCP) Streamable HTTP Server
  await mountMcpHttp(app);

  return app;
}
