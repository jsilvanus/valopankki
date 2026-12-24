import { prisma, withTenant } from '../db.js';
import { sendTunnusEvent } from './tunnusRelay.js';

export type NotificationEvent = 'asset.created' | 'asset.updated' | 'asset.deleted' | 'asset.used';

export interface NotificationPayload {
  event: NotificationEvent;
  timestamp: string;
  parishSlug: string;
  asset: {
    id: string;
    title: string;
    format: string;
    kind: string;
    fileName?: string;
    fileSizeBytes?: string | number;
    tags?: string[];
  };
  context?:
    | {
        channel?: string | undefined;
        userId?: string | undefined;
        clientIp?: string | undefined;
        userAgent?: string | undefined;
        canvaDesignId?: string | undefined;
        canvaDesignTitle?: string | undefined;
        changes?: Record<string, unknown> | undefined;
      }
    | undefined;
}

export interface NotificationResult {
  hookId?: string | undefined;
  name?: string | undefined;
  url?: string | undefined;
  statusCode?: number | undefined;
  success: boolean;
  error?: string | undefined;
}

/**
 * Dispatches domain notification by forwarding to central Tunnus webhook bus.
 */
export async function dispatchNotification(
  orgId: string,
  event: NotificationEvent,
  data: {
    asset: NotificationPayload['asset'];
    context?: NotificationPayload['context'];
  },
): Promise<NotificationResult[]> {
  try {
    // Read the organization under its own tenant context, so the application role can see it.
    const org = await withTenant(orgId, (tx) =>
      tx.organization.findUnique({ where: { id: orgId } }),
    );

    if (!org) return [];

    const payload: NotificationPayload = {
      event,
      timestamp: new Date().toISOString(),
      parishSlug: org.slug,
      asset: data.asset,
      context: data.context,
    };

    const relayResult = await sendTunnusEvent({
      ...payload,
      tenant: org.slug,
    });
    const success = relayResult.success;
    const errorMessage = relayResult.error;

    // Update asset usage logs if event is asset.used
    if (event === 'asset.used' && data.asset.id) {
      await prisma.assetUsageLog
        .updateMany({
          where: {
            orgId,
            assetId: data.asset.id,
            notified: false,
          },
          data: {
            notified: true,
            notifiedAt: new Date(),
          },
        })
        .catch(() => {});
    }

    return [
      {
        name: 'Tunnus Event Bus',
        success,
        statusCode: relayResult.statusCode,
        error: errorMessage,
      },
    ];
  } catch (err) {
    console.error('Error dispatching notification via Tunnus:', err);
    return [];
  }
}
