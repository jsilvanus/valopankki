import { createFleet, type Fleet } from 'fffleet';

/**
 * Where asset image variants are produced.
 * - `local`: sharp runs inside the API process (needs the optional `sharp` package).
 * - `fleet`: an image job is submitted to an fffleet orchestrator (needs FFFLEET_URL).
 */
export type WorkBackend = 'local' | 'fleet';

export class ImageBackendError extends Error {
  readonly code: string;

  constructor(message: string, code: string) {
    super(message);
    this.name = 'ImageBackendError';
    this.code = code;
  }
}

export function resolveWorkBackend(
  value: string | undefined = process.env.WORK_BACKEND,
): WorkBackend {
  const normalized = (value ?? '').trim().toLowerCase();
  if (normalized === '' || normalized === 'local') return 'local';
  if (normalized === 'fleet') return 'fleet';
  throw new ImageBackendError(
    `WORK_BACKEND must be "local" or "fleet", got "${value}"`,
    'INVALID_WORK_BACKEND',
  );
}

export type Sharp = typeof import('sharp').default;

/**
 * Loads sharp on first use. sharp is an optional dependency (absent from `-lean` images),
 * so a missing module is reported as a clear configuration error, not a crash deep in a request.
 */
export async function loadSharp(
  load: () => Promise<{ default: Sharp }> = () => import('sharp'),
): Promise<Sharp> {
  try {
    return (await load()).default;
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new ImageBackendError(
      `WORK_BACKEND=local needs the optional "sharp" package, which could not be loaded (${reason}). ` +
        'Install it, or set WORK_BACKEND=fleet.',
      'SHARP_MISSING',
    );
  }
}

/** Start-up check: fails loudly when the configured backend cannot work. */
export async function assertImageBackendReady(
  env: NodeJS.ProcessEnv = process.env,
  load?: () => Promise<{ default: Sharp }>,
): Promise<WorkBackend> {
  const backend = resolveWorkBackend(env.WORK_BACKEND);
  if (backend === 'local') {
    await loadSharp(load);
  } else if (!env.FFFLEET_URL) {
    throw new ImageBackendError('WORK_BACKEND=fleet needs FFFLEET_URL', 'FLEET_URL_MISSING');
  }
  return backend;
}

/** Client for the fffleet orchestrator. Fails instead of running locally when the fleet is unreachable. */
export function createImageFleet(env: NodeJS.ProcessEnv = process.env): Fleet {
  const url = env.FFFLEET_URL;
  if (!url) {
    throw new ImageBackendError('WORK_BACKEND=fleet needs FFFLEET_URL', 'FLEET_URL_MISSING');
  }
  const {
    FFFLEET_TOKEN: token,
    FFFLEET_CLIENT_ID: clientId,
    FFFLEET_CLIENT_SECRET: clientSecret,
  } = env;
  if (!token && !(clientId && clientSecret)) {
    throw new ImageBackendError(
      'WORK_BACKEND=fleet needs FFFLEET_TOKEN, or FFFLEET_CLIENT_ID and FFFLEET_CLIENT_SECRET',
      'FLEET_CREDENTIALS_MISSING',
    );
  }
  const auth = token
    ? { token }
    : { clientId: clientId as string, clientSecret: clientSecret as string };
  return createFleet({ url, ...auth, fallback: 'none', requestTimeoutMs: 30_000 });
}
