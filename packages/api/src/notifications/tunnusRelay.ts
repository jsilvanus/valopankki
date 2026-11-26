export interface TunnusRelayConfig {
  tunnusUrl: string;
  token: string;
  defaultMailFrom?: string | undefined;
}

export interface TunnusRelayResult {
  success: boolean;
  statusCode?: number | undefined;
  error?: string | undefined;
  data?: unknown;
}

export function getTunnusRelayConfig(): TunnusRelayConfig {
  return {
    tunnusUrl: (process.env.TUNNUS_URL || 'http://identity.shared.local:3000').replace(/\/$/, ''),
    token:
      process.env.TUNNUS_RELAY_TOKEN ||
      process.env.TUNNUS_NOTIFICATION_TOKEN ||
      process.env.TUNNUS_MAIL_RELAY_TOKEN ||
      '',
    defaultMailFrom: process.env.TUNNUS_MAIL_FROM || undefined,
  };
}

async function postToTunnus(
  path: string,
  body: Record<string, unknown>,
  tokenOverride?: string,
  fetchImpl: typeof fetch = fetch,
): Promise<TunnusRelayResult> {
  const cfg = getTunnusRelayConfig();
  const token = tokenOverride ?? cfg.token;

  try {
    const res = await fetchImpl(`${cfg.tunnusUrl}${path}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(6000),
    });

    if (!res.ok) {
      return {
        success: false,
        statusCode: res.status,
        error: `Tunnus returned HTTP ${res.status}: ${res.statusText}`,
      };
    }

    const data = await res.json().catch(() => null);
    return { success: true, statusCode: res.status, data };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : `Failed to reach Tunnus at ${path}`,
    };
  }
}

export interface SendTunnusEmailInput {
  to: string | string[];
  subject: string;
  text: string;
  html?: string | undefined;
  from?: string | undefined;
  templateId?: number | undefined;
  params?: Record<string, unknown> | undefined;
}

/**
 * Send an email via Tunnus mail relay (`POST /api/mail`).
 */
export async function sendTunnusEmail(
  input: SendTunnusEmailInput,
  fetchImpl: typeof fetch = fetch,
): Promise<TunnusRelayResult> {
  const cfg = getTunnusRelayConfig();
  const from = input.from || cfg.defaultMailFrom || 'Valopankki <noreply@riihimaenseurakunta.fi>';
  return postToTunnus(
    '/api/mail',
    {
      from,
      to: Array.isArray(input.to) ? input.to : [input.to],
      subject: input.subject,
      text: input.text,
      ...(input.html ? { html: input.html } : {}),
      ...(input.templateId !== undefined ? { templateId: input.templateId } : {}),
      ...(input.params ? { params: input.params } : {}),
    },
    process.env.TUNNUS_MAIL_RELAY_TOKEN || cfg.token,
    fetchImpl,
  );
}

export interface SendTunnusSmsInput {
  to: string;
  message: string;
  sender?: string | undefined;
}

/**
 * Send an SMS via Tunnus SMS relay (`POST /api/sms`).
 */
export async function sendTunnusSms(
  input: SendTunnusSmsInput,
  fetchImpl: typeof fetch = fetch,
): Promise<TunnusRelayResult> {
  const cfg = getTunnusRelayConfig();
  return postToTunnus(
    '/api/sms',
    {
      to: input.to,
      message: input.message,
      ...(input.sender ? { sender: input.sender } : {}),
    },
    process.env.TUNNUS_SMS_RELAY_TOKEN || cfg.token,
    fetchImpl,
  );
}

export interface SendTunnusPushInput {
  userId?: string | undefined;
  endpoint?: string | undefined;
  notification: {
    title: string;
    body?: string | undefined;
    icon?: string | undefined;
    data?: Record<string, unknown> | undefined;
  };
}

/**
 * Send a Web Push notification via Tunnus push relay (`POST /api/push/send`).
 */
export async function sendTunnusPush(
  input: SendTunnusPushInput,
  fetchImpl: typeof fetch = fetch,
): Promise<TunnusRelayResult> {
  const cfg = getTunnusRelayConfig();
  return postToTunnus(
    '/api/push/send',
    {
      ...(input.userId ? { userId: input.userId } : {}),
      ...(input.endpoint ? { endpoint: input.endpoint } : {}),
      notification: input.notification,
    },
    process.env.TUNNUS_PUSH_RELAY_TOKEN || cfg.token,
    fetchImpl,
  );
}

/**
 * Forward a domain event to the Tunnus webhook bus (`POST /api/events`).
 */
export async function sendTunnusEvent(
  payload: Record<string, unknown>,
  fetchImpl: typeof fetch = fetch,
): Promise<TunnusRelayResult> {
  const cfg = getTunnusRelayConfig();
  return postToTunnus(
    '/api/events',
    payload,
    process.env.TUNNUS_NOTIFICATION_TOKEN || cfg.token,
    fetchImpl,
  );
}
