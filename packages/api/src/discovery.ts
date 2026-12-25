import { startServiceDiscovery } from '@tunnus/discovery';

/**
 * Registers valopankki in the Tunnus service catalog so the Canva app and other parish
 * services can find it (`type=valopankki`, `export_target` category `valopankki`).
 *
 * Off unless DISCOVERY_ENABLED is true and the Tunnus client credentials are set.
 */
export interface DiscoveryHandle {
  stop(): Promise<void>;
}

export interface DiscoveryEnv {
  DISCOVERY_ENABLED?: string;
  TUNNUS_URL?: string;
  TUNNUS_CLIENT_ID?: string;
  TUNNUS_CLIENT_SECRET?: string;
  PUBLIC_URL?: string;
  DISCOVERY_VENUE?: string;
  DISCOVERY_ORGANIZATION?: string;
  DISCOVERY_ENVIRONMENT?: string;
}

/** The label Tunnus accepts: lower case letters, digits, "-" and "_", 1 to 32 characters. */
const ENVIRONMENT_PATTERN = /^[a-z0-9_-]{1,32}$/;

/**
 * The deployment environment to send with the registration, or undefined when it is not set or
 * not a valid label (then Tunnus shows none, and a warning says why).
 */
export function environmentLabel(
  value: string | undefined,
  log: { warn: (msg: string) => void },
): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  if (!ENVIRONMENT_PATTERN.test(trimmed)) {
    log.warn('DISCOVERY_ENVIRONMENT must be 1-32 characters of a-z, 0-9, "-" or "_"; not sent');
    return undefined;
  }
  return trimmed;
}

/** Parish shown in the discovery list when DISCOVERY_ORGANIZATION is not set. */
export const DEFAULT_DISCOVERY_ORGANIZATION = 'Riihimäen seurakunta';

function isTrue(value: string | undefined): boolean {
  return ['1', 'true', 'yes', 'on'].includes((value ?? '').trim().toLowerCase());
}

export async function startValopankkiDiscovery(
  env: DiscoveryEnv = process.env,
  log: { info: (msg: string) => void; warn: (msg: string) => void } = console,
): Promise<DiscoveryHandle | null> {
  if (!isTrue(env.DISCOVERY_ENABLED)) return null;

  const clientId = env.TUNNUS_CLIENT_ID?.trim();
  const clientSecret = env.TUNNUS_CLIENT_SECRET?.trim();
  const endpointUrl = env.PUBLIC_URL?.trim().replace(/\/+$/, '');
  if (!clientId || !clientSecret || !endpointUrl) {
    log.warn(
      'Discovery enabled but TUNNUS_CLIENT_ID, TUNNUS_CLIENT_SECRET or PUBLIC_URL is missing; skipping',
    );
    return null;
  }

  const organization = env.DISCOVERY_ORGANIZATION?.trim() || DEFAULT_DISCOVERY_ORGANIZATION;
  const environment = environmentLabel(env.DISCOVERY_ENVIRONMENT, log);
  // Discovery shows "service (organization)"; the export target is the library inside it.
  const serviceName = `Valopankki (${organization})`;
  const exportTargetName = `Valopankki - Mediakirjasto (${organization})`;

  let client: Awaited<ReturnType<typeof startServiceDiscovery>>;
  try {
    client = await startServiceDiscovery({
      tunnusUrl: (env.TUNNUS_URL || 'https://tunnus.riihimaenseurakunta.fi').replace(/\/+$/, ''),
      clientId,
      clientSecret,
      // Shown in Tunnus as the environment of this service (for example staging).
      environment,
      service: {
        id: 'valopankki',
        name: serviceName,
        type: 'valopankki',
        venue: env.DISCOVERY_VENUE?.trim() || 'parish-wide',
        endpointUrl,
        uiUrl: endpointUrl,
        mcpUrl: `${endpointUrl}/mcp`,
        openapiUrl: `${endpointUrl}/docs/json`,
        endpoints: {
          health: `${endpointUrl}/health`,
          docs: `${endpointUrl}/docs`,
          api: `${endpointUrl}/api/v1`,
        },
        auth: { type: 'oidc' },
        capabilities: ['asset_library', 'media_bank', 'export_target'],
        metadata: {
          organization,
          export_targets: [
            {
              id: 'valopankki-library',
              name: exportTargetName,
              description: 'Mediakirjasto',
              category: 'valopankki',
              url: `${endpointUrl}/api/canva/v1`,
              auth: { type: 'oidc' },
            },
          ],
        },
      },
      heartbeatIntervalSec: 60,
    });
  } catch (error) {
    // A rejected registration (bad secret, client disabled) must not stop the API from serving.
    const message = error instanceof Error ? error.message : String(error);
    log.warn(
      `Tunnus discovery registration failed; Valopankki keeps running without it: ${message}`,
    );
    return null;
  }

  log.info(`Registered valopankki with Tunnus discovery at ${endpointUrl}`);
  return {
    stop: async () => {
      await client.stop?.();
    },
  };
}
