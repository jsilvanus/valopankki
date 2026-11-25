import { prisma } from '../db.js';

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
  context?: {
    channel?: string;
    userId?: string;
    clientIp?: string;
    userAgent?: string;
    canvaDesignId?: string;
    canvaDesignTitle?: string;
    changes?: Record<string, unknown>;
  };
}

export interface NotificationResult {
  hookId?: string;
  name?: string;
  url?: string;
  statusCode?: number;
  success: boolean;
  error?: string;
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
    const org = await prisma.organization.findUnique({
      where: { id: orgId },
    });

    if (!org) return [];

    const payload: NotificationPayload = {
      event,
      timestamp: new Date().toISOString(),
      parishSlug: org.slug,
      asset: data.asset,
      context: data.context,
    };

    const tunnusUrl = process.env.TUNNUS_URL || 'http://identity.shared.local:3000';
    const tunnusToken = process.env.TUNNUS_NOTIFICATION_TOKEN || process.env.TUNNUS_RELAY_TOKEN || '';

    let success = false;
    let errorMessage: string | undefined;

    try {
      const res = await fetch(`${tunnusUrl}/api/events`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${tunnusToken}`,
        },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(6000),
      });

      success = res.ok;
      if (!res.ok) {
        errorMessage = `Tunnus returned HTTP ${res.status}: ${res.statusText}`;
      }
    } catch (err: unknown) {
      success = false;
      errorMessage = err instanceof Error ? err.message : 'Failed to reach Tunnus event bus';
    }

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
        success,
        error: errorMessage,
      },
    ];
  } catch (err) {
    console.error('Error dispatching notification via Tunnus:', err);
    return [];
  }
}
