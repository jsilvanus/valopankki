import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

/**
 * Runs queries inside a transaction with the PostgreSQL RLS tenant context set.
 * The `true` parameter ensures the configuration is strictly local to this transaction,
 * preventing connection pooling context leakage.
 */
export async function withTenant<T>(
  orgId: string,
  fn: (tx: PrismaClient) => Promise<T>,
  client: PrismaClient = prisma,
): Promise<T> {
  return await client.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT set_config('app.current_org_id', $1, true)`, orgId);
    return await fn(tx as unknown as PrismaClient);
  });
}

/**
 * Runs queries with only the parish slug set as context. Used to find (or first create) the
 * organization a sign-in names, before its id is known. The organizations policy lets this
 * transaction see that one slug and nothing else.
 */
export async function withOrganizationSlug<T>(
  slug: string,
  fn: (tx: PrismaClient) => Promise<T>,
  client: PrismaClient = prisma,
): Promise<T> {
  return await client.$transaction(async (tx) => {
    await tx.$executeRawUnsafe(`SELECT set_config('app.current_org_slug', $1, true)`, slug);
    return await fn(tx as unknown as PrismaClient);
  });
}
