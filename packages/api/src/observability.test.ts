import { afterEach, describe, expect, it } from 'vitest';
import { Writable } from 'node:stream';
import pino from 'pino';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import {
  LOG_CENSOR,
  LOG_REDACT_PATHS,
  loggerOptions,
  metricsAuthorized,
  pathOnly,
  serializeRequest,
} from './observability.js';

function captureLogger(data: Record<string, unknown>, message: string) {
  const lines: string[] = [];
  const stream = new Writable({
    write(chunk, _enc, cb) {
      lines.push(chunk.toString());
      cb();
    },
  });
  const logger = pino({ redact: { paths: LOG_REDACT_PATHS, censor: LOG_CENSOR } }, stream);
  logger.info(data, message);
  return lines.join('');
}

describe('PII-safe logging', () => {
  it('strips query strings from logged paths', () => {
    expect(pathOnly('/api/v1/assets?token=abc&email=a@b.fi')).toBe('/api/v1/assets');
    expect(pathOnly('/oidc/callback?code=xyz#frag')).toBe('/oidc/callback');
    expect(pathOnly('/?x=1')).toBe('/');
    expect(pathOnly(undefined)).toBe('/');
  });

  it('logs only method and path for requests', () => {
    expect(
      serializeRequest({ method: 'GET', url: '/api/v1/personal?email=jane@example.fi' }),
    ).toEqual({ method: 'GET', path: '/api/v1/personal' });
  });

  it('redacts credentials, cookies, tokens and personal fields at any depth', () => {
    const output = captureLogger(
      {
        headers: { authorization: 'Bearer secret-jwt', cookie: 'session=abc' },
        user: { email: 'jane@example.fi', firstName: 'Jane', id: 'user-1' },
        token: 'raw-token',
        nested: { deep: { password: 'hunter2' } },
        body: { message: 'private text' },
      },
      'test',
    );

    expect(output).not.toContain('secret-jwt');
    expect(output).not.toContain('session=abc');
    expect(output).not.toContain('jane@example.fi');
    expect(output).not.toContain('Jane');
    expect(output).not.toContain('raw-token');
    expect(output).not.toContain('hunter2');
    expect(output).not.toContain('private text');
    // Ids are kept so logs stay useful for debugging.
    expect(output).toContain('user-1');
    expect(output).toContain(LOG_CENSOR);
  });

  it('uses silent logging under NODE_ENV=test unless LOG_LEVEL is set', () => {
    expect(loggerOptions({ NODE_ENV: 'test' })).toMatchObject({ level: 'silent' });
    expect(loggerOptions({ NODE_ENV: 'production' })).toMatchObject({ level: 'info' });
    expect(loggerOptions({ NODE_ENV: 'test', LOG_LEVEL: 'warn' })).toMatchObject({ level: 'warn' });
  });
});

describe('end-to-end request logging through Fastify', () => {
  it('never writes the query token, auth header, cookie or client IP to the log', async () => {
    const lines: string[] = [];
    const stream = new Writable({
      write(chunk, _enc, cb) {
        lines.push(chunk.toString());
        cb();
      },
    });
    const { default: Fastify } = await import('fastify');
    const app = Fastify({
      logger: { ...loggerOptions({ NODE_ENV: 'production', LOG_LEVEL: 'info' }), stream },
    });
    app.get('/echo', async () => ({ ok: true }));
    await app.inject({
      method: 'GET',
      url: '/echo?token=query-secret&email=jane@example.fi',
      headers: {
        authorization: 'Bearer header-secret',
        cookie: 'session=cookie-secret',
        'x-forwarded-for': '203.0.113.7',
      },
      remoteAddress: '198.51.100.9',
    });
    await app.close();

    const output = lines.join('');
    expect(output).toContain('"path":"/echo"');
    expect(output).toContain('"method":"GET"');
    expect(output).not.toContain('query-secret');
    expect(output).not.toContain('jane@example.fi');
    expect(output).not.toContain('header-secret');
    expect(output).not.toContain('cookie-secret');
    expect(output).not.toContain('203.0.113.7');
    expect(output).not.toContain('198.51.100.9');
  });
});

describe('metrics authorization', () => {
  it('accepts only the exact bearer token', () => {
    expect(metricsAuthorized('Bearer s3cret', 's3cret')).toBe(true);
    expect(metricsAuthorized('Bearer wrong!', 's3cret')).toBe(false);
    expect(metricsAuthorized('Bearer s3cre', 's3cret')).toBe(false);
    expect(metricsAuthorized(undefined, 's3cret')).toBe(false);
    expect(metricsAuthorized('s3cret', 's3cret')).toBe(false);
  });
});

describe('GET /metrics', () => {
  let app: FastifyInstance | undefined;
  const previousToken = process.env.METRICS_BEARER_TOKEN;

  afterEach(async () => {
    await app?.close();
    app = undefined;
    if (previousToken === undefined) delete process.env.METRICS_BEARER_TOKEN;
    else process.env.METRICS_BEARER_TOKEN = previousToken;
  });

  it('is disabled (404) when METRICS_BEARER_TOKEN is not set', async () => {
    delete process.env.METRICS_BEARER_TOKEN;
    app = await buildApp();

    const response = await app.inject({ method: 'GET', url: '/metrics' });

    expect(response.statusCode).toBe(404);
  });

  it('rejects requests without the bearer token (401)', async () => {
    process.env.METRICS_BEARER_TOKEN = 'metrics-test-token';
    app = await buildApp();

    const missing = await app.inject({ method: 'GET', url: '/metrics' });
    const wrong = await app.inject({
      method: 'GET',
      url: '/metrics',
      headers: { authorization: 'Bearer nope' },
    });

    expect(missing.statusCode).toBe(401);
    expect(wrong.statusCode).toBe(401);
  });

  it('serves Prometheus text with request durations labelled by route pattern', async () => {
    process.env.METRICS_BEARER_TOKEN = 'metrics-test-token';
    app = await buildApp();
    await app.inject({ method: 'GET', url: '/health?email=jane@example.fi' });

    const response = await app.inject({
      method: 'GET',
      url: '/metrics',
      headers: { authorization: 'Bearer metrics-test-token' },
    });

    expect(response.statusCode).toBe(200);
    expect(response.headers['content-type']).toContain('text/plain');
    expect(response.body).toContain('valopankki_http_request_duration_seconds_count');
    expect(response.body).toContain('route="/health"');
    expect(response.body).not.toContain('jane@example.fi');
  });
});
