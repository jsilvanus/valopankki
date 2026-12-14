import { timingSafeEqual } from 'node:crypto';
import type { FastifyInstance, FastifyLoggerOptions, RawServerDefault } from 'fastify';
import { Histogram, Registry, collectDefaultMetrics } from 'prom-client';

/**
 * PII-safe logging and Prometheus metrics for the Valopankki API.
 *
 * Logs go to stdout as JSON (pino via Fastify) so the infra's Loki can collect them from
 * Docker logs. Anything that can identify a person is kept out of the log line:
 * - request URLs are logged as path only (query strings can carry tokens and codes);
 * - headers, cookies and bodies are never logged;
 * - client IP addresses are not logged;
 * - keys that usually carry credentials or personal data are redacted wherever they appear.
 */

/** Keys whose values are replaced with the censor string wherever they appear in a log object. */
export const LOG_REDACT_KEYS = [
  'authorization',
  'cookie',
  'set-cookie',
  'password',
  'passwd',
  'token',
  'accessToken',
  'access_token',
  'refreshToken',
  'refresh_token',
  'idToken',
  'id_token',
  'client_secret',
  'clientSecret',
  'secret',
  'email',
  'name',
  'firstName',
  'lastName',
  'fullName',
  'given_name',
  'family_name',
  'preferred_username',
  'phone',
  'body',
  'payload',
];

/** Pino redact paths: each key at the top level, one level down, two and three levels down. */
export const LOG_REDACT_PATHS: string[] = LOG_REDACT_KEYS.flatMap((key) => {
  const path = /^[A-Za-z_]\w*$/.test(key) ? key : `["${key}"]`;
  return [path, `*.${path}`, `*.*.${path}`, `*.*.*.${path}`];
});

export const LOG_CENSOR = '[REDACTED]';

/** Keeps only the path of a URL. Query strings and fragments are dropped. */
export function pathOnly(url: string | undefined): string {
  if (!url) return '/';
  const cut = url.search(/[?#]/);
  return cut === -1 ? url : url.slice(0, cut) || '/';
}

/** Request fields that are safe to log. */
export function serializeRequest(request: { method: string; url: string }) {
  return { method: request.method, path: pathOnly(request.url) };
}

/** Response fields that are safe to log. */
export function serializeResponse(response: { statusCode: number }) {
  return { statusCode: response.statusCode };
}

/**
 * Logger options for Fastify. Tests stay silent unless LOG_LEVEL is set explicitly.
 */
export function loggerOptions(
  env: NodeJS.ProcessEnv = process.env,
): FastifyLoggerOptions<RawServerDefault> {
  const level = env.LOG_LEVEL ?? (env.NODE_ENV === 'test' ? 'silent' : 'info');
  // `redact` is passed through to pino at runtime; Fastify's type does not declare it.
  const options = {
    level,
    redact: { paths: LOG_REDACT_PATHS, censor: LOG_CENSOR },
    serializers: {
      req: serializeRequest,
      res: serializeResponse,
    },
  };
  return options as FastifyLoggerOptions<RawServerDefault>;
}

export function createMetrics() {
  const registry = new Registry();
  collectDefaultMetrics({ register: registry });
  const httpRequestDuration = new Histogram({
    name: 'valopankki_http_request_duration_seconds',
    help: 'HTTP request duration in seconds, labelled by route pattern (not raw URL)',
    labelNames: ['method', 'route', 'status_code'] as const,
    buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5, 10],
    registers: [registry],
  });
  return { registry, httpRequestDuration };
}

/** Constant-time check of an `Authorization: Bearer <token>` header. */
export function metricsAuthorized(authorization: string | undefined, token: string): boolean {
  const expected = Buffer.from(`Bearer ${token}`);
  const given = Buffer.from(authorization ?? '');
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * Registers the request-duration hook and GET /metrics.
 * /metrics answers 404 when METRICS_BEARER_TOKEN is unset, and 401 without the right token.
 */
export function registerMetrics(app: FastifyInstance, env: NodeJS.ProcessEnv = process.env): void {
  const token = env.METRICS_BEARER_TOKEN ?? '';
  const { registry, httpRequestDuration } = createMetrics();

  app.addHook('onResponse', async (request, reply) => {
    httpRequestDuration.observe(
      {
        method: request.method,
        route: request.routeOptions.url ?? 'unmatched',
        status_code: String(reply.statusCode),
      },
      reply.elapsedTime / 1000,
    );
  });

  app.get('/metrics', { schema: { hide: true } }, async (request, reply) => {
    if (!token) {
      return reply.code(404).send({ error: 'Not Found' });
    }
    if (!metricsAuthorized(request.headers.authorization, token)) {
      return reply.code(401).header('WWW-Authenticate', 'Bearer').send({ error: 'Unauthorized' });
    }
    reply.header('Content-Type', registry.contentType);
    return registry.metrics();
  });
}
