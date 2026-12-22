import { prisma } from '../db.js';

export interface WebSessionRow {
  id: string;
  userSub: string;
  userEmail: string | null;
  userName: string | null;
  userGroups: string[];
  tokenExpiresAt: Date | null;
}

export type SessionLookup =
  | { status: 'missing' }
  | { status: 'unknown' }
  | { status: 'expired' }
  | { status: 'active'; session: WebSessionRow };

/**
 * Looks up the browser session behind the `session_token` cookie. A session whose
 * `tokenExpiresAt` has passed is expired (a null expiry never expires).
 */
export async function lookupSession(sessionToken: string | undefined): Promise<SessionLookup> {
  if (!sessionToken) return { status: 'missing' };

  const session = await prisma.oIDCSession.findUnique({ where: { sessionToken } });
  if (!session) return { status: 'unknown' };
  if (session.tokenExpiresAt && new Date() > session.tokenExpiresAt) return { status: 'expired' };

  return { status: 'active', session };
}

/** The active session behind the cookie, or null when it is missing, unknown or expired. */
export async function findActiveSession(
  sessionToken: string | undefined,
): Promise<WebSessionRow | null> {
  const result = await lookupSession(sessionToken);
  return result.status === 'active' ? result.session : null;
}
