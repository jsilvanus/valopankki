import { afterEach, describe, expect, it } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';

describe('API', () => {
  let app: FastifyInstance | undefined;

  afterEach(async () => {
    await app?.close();
    app = undefined;
  });

  it('reports healthy', async () => {
    app = await buildApp();

    const response = await app.inject({ method: 'GET', url: '/health' });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ status: 'ok', service: 'valopankki-api' });
  });

  it('injects the subpath base before frontend assets', async () => {
    const previousDomainPath = process.env.DOMAIN_PATH;
    process.env.DOMAIN_PATH = '/valopankki';
    try {
      app = await buildApp();
      const response = await app.inject({ method: 'GET', url: '/' });
      const html = response.body;

      expect(response.statusCode).toBe(200);
      expect(html.indexOf('<base href="/valopankki/" />')).toBeGreaterThan(-1);
      expect(html.indexOf('<base href="/valopankki/" />')).toBeLessThan(
        html.indexOf('src="./assets/'),
      );
    } finally {
      if (previousDomainPath === undefined) {
        delete process.env.DOMAIN_PATH;
      } else {
        process.env.DOMAIN_PATH = previousDomainPath;
      }
    }
  });
});
