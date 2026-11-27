import { withTenant } from '../db.js';

/**
 * Soft-deletes personal assets belonging to `userId` whose retention period
 * (`createdAt + retentionHours`) has elapsed.
 */
export async function sweepExpiredPersonalAssets(orgId: string, userId: string): Promise<number> {
  const now = new Date();
  return await withTenant(orgId, async (tx) => {
    const candidates = await tx.asset.findMany({
      where: {
        orgId,
        uploaderId: userId,
        isPersonal: true,
        status: 'published',
        deletedAt: null,
        retentionHours: { not: null },
      },
      select: {
        id: true,
        createdAt: true,
        retentionHours: true,
      },
    });

    const expiredIds = candidates
      .filter((a) => {
        if (a.retentionHours === null || a.retentionHours <= 0) return false;
        const expiresAtMs = a.createdAt.getTime() + a.retentionHours * 3600_000;
        return expiresAtMs <= now.getTime();
      })
      .map((a) => a.id);

    if (expiredIds.length === 0) return 0;

    await tx.asset.updateMany({
      where: {
        id: { in: expiredIds },
        orgId,
        uploaderId: userId,
      },
      data: {
        status: 'pending_deletion',
        deletedAt: now,
      },
    });

    return expiredIds.length;
  });
}
