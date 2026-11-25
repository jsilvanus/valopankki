import crypto from 'node:crypto';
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
  hookId: string;
  name: string;
  url: string;
  statusCode?: number;
  success: boolean;
  error?: string;
}

function formatSlackPayload(payload: NotificationPayload) {
  const { event, parishSlug, asset, context } = payload;
  const eventIcons: Record<NotificationEvent, string> = {
    'asset.created': '✨ Uusi media lisätty',
    'asset.updated': '✏️ Media päivitetty',
    'asset.deleted': '🗑️ Media poistettu',
    'asset.used': '🚀 Media otettu käyttöön',
  };

  const channelText = context?.channel ? ` [Kanava: ${context.channel}]` : '';
  const canvaText = context?.canvaDesignTitle ? ` (Canva: "${context.canvaDesignTitle}")` : '';

  return {
    text: `${eventIcons[event]} seurakunnassa ${parishSlug}: *${asset.title}*${channelText}${canvaText}`,
    blocks: [
      {
        type: 'header',
        text: {
          type: 'plain_text',
          text: `Valopankki: ${eventIcons[event]}`,
          emoji: true,
        },
      },
      {
        type: 'section',
        fields: [
          { type: 'mrkdwn', text: `*Seurakunta:*\n${parishSlug}` },
          { type: 'mrkdwn', text: `*Media:*\n${asset.title} (\`${asset.format.toUpperCase()}\`)` },
          { type: 'mrkdwn', text: `*Tyyppi:*\n${asset.kind}` },
          { type: 'mrkdwn', text: `*Kanava:*\n${context?.channel || 'Verkko'}${canvaText}` },
        ],
      },
      {
        type: 'context',
        elements: [
          {
            type: 'mrkdwn',
            text: `Aikaleima: ${payload.timestamp} • ID: \`${asset.id}\``,
          },
        ],
      },
    ],
  };
}

function formatDiscordPayload(payload: NotificationPayload) {
  const { event, parishSlug, asset, context } = payload;
  const colors: Record<NotificationEvent, number> = {
    'asset.created': 0x22c55e, // Green
    'asset.updated': 0x3b82f6, // Blue
    'asset.deleted': 0xef4444, // Red
    'asset.used': 0xf4b41a, // Gold
  };

  const titles: Record<NotificationEvent, string> = {
    'asset.created': '✨ Uusi media ladattu Valopankkiin',
    'asset.updated': '✏️ Mediaa muokattu',
    'asset.deleted': '🗑️ Media poistettu',
    'asset.used': '🚀 Media otettu käyttöön',
  };

  return {
    embeds: [
      {
        title: titles[event],
        color: colors[event] || 0x0d2c54,
        fields: [
          { name: 'Seurakunta', value: parishSlug, inline: true },
          { name: 'Otsikko', value: asset.title, inline: true },
          { name: 'Formaatti', value: asset.format.toUpperCase(), inline: true },
          {
            name: 'Käyttökanava',
            value: context?.channel
              ? `${context.channel}${context.canvaDesignTitle ? ` ("${context.canvaDesignTitle}")` : ''}`
              : 'Verkko / CMS',
            inline: false,
          },
        ],
        footer: { text: `Valopankki • ${payload.timestamp}` },
      },
    ],
  };
}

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
      include: {
        notificationHooks: {
          where: { active: true },
        },
      },
    });

    if (!org) return [];

    const hooks = org.notificationHooks.filter(
      (h) => h.events.length === 0 || h.events.includes(event) || h.events.includes('*'),
    );

    if (hooks.length === 0) return [];

    const payload: NotificationPayload = {
      event,
      timestamp: new Date().toISOString(),
      parishSlug: org.slug,
      asset: data.asset,
      context: data.context,
    };

    const results: NotificationResult[] = [];

    // Dispatch to each matching hook in parallel
    await Promise.all(
      hooks.map(async (hook) => {
        let success = false;
        let statusCode: number | undefined;
        let errorMessage: string | undefined;

        try {
          let bodyToSend: string;
          const headers: Record<string, string> = {
            'Content-Type': 'application/json',
            'User-Agent': 'Valopankki-Notification-Hook/1.0',
            'X-Valopankki-Event': event,
            'X-Valopankki-Parish': org.slug,
          };

          if (hook.url.includes('hooks.slack.com')) {
            bodyToSend = JSON.stringify(formatSlackPayload(payload));
          } else if (hook.url.includes('discord.com/api/webhooks')) {
            bodyToSend = JSON.stringify(formatDiscordPayload(payload));
          } else {
            bodyToSend = JSON.stringify(payload);
          }

          if (hook.secret) {
            const hmac = crypto.createHmac('sha256', hook.secret).update(bodyToSend).digest('hex');
            headers['X-Valopankki-Signature'] = `sha256=${hmac}`;
          }

          const controller = new AbortController();
          const timeoutId = setTimeout(() => controller.abort(), 8000);

          const res = await fetch(hook.url, {
            method: 'POST',
            headers,
            body: bodyToSend,
            signal: controller.signal,
          });

          clearTimeout(timeoutId);
          statusCode = res.status;
          success = res.ok;
          if (!res.ok) {
            errorMessage = `HTTP error ${res.status}: ${res.statusText}`;
          }
        } catch (err: unknown) {
          success = false;
          errorMessage = err instanceof Error ? err.message : 'Network error or timeout';
        }

        // Record delivery log
        await prisma.notificationDelivery
          .create({
            data: {
              hookId: hook.id,
              orgId,
              event,
              payload: payload as unknown as object,
              statusCode: statusCode ?? null,
              success,
              error: errorMessage ?? null,
            },
          })
          .catch((e) => console.error('Failed to log notification delivery:', e));

        results.push({
          hookId: hook.id,
          name: hook.name,
          url: hook.url,
          statusCode,
          success,
          error: errorMessage,
        });
      }),
    );

    // If event is asset.used, update asset usage logs for this asset in this tenant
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

    return results;
  } catch (err) {
    console.error('Error dispatching notifications:', err);
    return [];
  }
}
