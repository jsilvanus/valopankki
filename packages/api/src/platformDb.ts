import { PrismaClient } from '@prisma/client';

/**
 * The platform database login for the superuser tools: the admin API and the admin CLI.
 *
 * It is a separate role from the application role (valopankki_app), with the rights the platform
 * tools need. It is set with PLATFORM_DATABASE_URL. When it is not set, the platform tools are off:
 * the admin API answers 503 with PLATFORM_TOOLS_OFF, and the CLI exits with a clear message.
 * The URL is never logged.
 */
export const PLATFORM_TOOLS_OFF_MESSAGE =
  'Platform tools are off: PLATFORM_DATABASE_URL is not set on this server.';

let client: PrismaClient | undefined;

export function platformDatabaseUrl(): string | undefined {
  const url = process.env.PLATFORM_DATABASE_URL?.trim();
  return url ? url : undefined;
}

/** The platform client, or null when the platform tools are off. */
export function platformPrisma(): PrismaClient | null {
  const url = platformDatabaseUrl();
  if (!url) return null;
  if (!client) client = new PrismaClient({ datasources: { db: { url } } });
  return client;
}
