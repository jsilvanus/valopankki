/**
 * Client for Tunnus's service-scoped staff directory (`directory:read`).
 *
 * Off unless DIRECTORY_ENABLED is true and the directory client credentials are set, so
 * nothing calls Tunnus until the Tunnus client is configured. Calls use client credentials
 * (HTTP Basic). The client only sees people in its own `directory_groups`.
 */
export interface DirectoryProfile {
  sub: string;
  name: string;
  title?: string | null;
  picture?: string | null;
  phone_number?: string | null;
  email?: string | null;
}

export interface DirectoryConfig {
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  staffGroup: string;
}

export class DirectoryError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

export function directoryConfigFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): DirectoryConfig | null {
  const on = ['1', 'true', 'yes', 'on'].includes(
    (env.DIRECTORY_ENABLED ?? '').trim().toLowerCase(),
  );
  const clientId = env.TUNNUS_DIRECTORY_CLIENT_ID?.trim();
  const clientSecret = env.TUNNUS_DIRECTORY_CLIENT_SECRET?.trim();
  const staffGroup = env.DIRECTORY_STAFF_GROUP?.trim();
  if (!on || !clientId || !clientSecret || !staffGroup) return null;
  return {
    baseUrl: (env.TUNNUS_URL || 'https://tunnus.riihimaenseurakunta.fi').replace(/\/+$/, ''),
    clientId,
    clientSecret,
    staffGroup,
  };
}

async function directoryGet<T>(
  config: DirectoryConfig,
  path: string,
  fetchImpl: typeof fetch = fetch,
): Promise<T> {
  const basic = Buffer.from(`${config.clientId}:${config.clientSecret}`).toString('base64');
  const res = await fetchImpl(`${config.baseUrl}/api/v1/directory${path}`, {
    headers: { Authorization: `Basic ${basic}`, Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new DirectoryError(`Tunnus directory ${path} returned ${res.status}`, res.status);
  }
  return (await res.json()) as T;
}

/** Profile of one person, or null when Tunnus says they are outside this client's groups. */
export async function getProfile(
  config: DirectoryConfig,
  sub: string,
  fetchImpl?: typeof fetch,
): Promise<DirectoryProfile | null> {
  try {
    return await directoryGet<DirectoryProfile>(
      config,
      `/profiles/${encodeURIComponent(sub)}`,
      fetchImpl,
    );
  } catch (error) {
    if (error instanceof DirectoryError && error.status === 404) return null;
    throw error;
  }
}

/** Members of the configured staff group, up to `limit`. */
export async function listStaff(
  config: DirectoryConfig,
  limit = 500,
  fetchImpl?: typeof fetch,
): Promise<DirectoryProfile[]> {
  const group = encodeURIComponent(config.staffGroup);
  const body = await directoryGet<{ members?: DirectoryProfile[] } | DirectoryProfile[]>(
    config,
    `/groups/${group}/members?limit=${limit}`,
    fetchImpl,
  );
  const members = Array.isArray(body) ? body : (body.members ?? []);
  return members.filter((m) => m && typeof m.sub === 'string');
}
