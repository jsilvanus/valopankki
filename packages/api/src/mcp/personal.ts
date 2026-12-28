import { createHmac } from 'node:crypto';

/**
 * Keeps personal data away from the AI behind the MCP server.
 *
 * - An AI sees references ("person:XXXXXXXX"), not real names, e-mails, phone numbers or account ids.
 * - Free text that comes out of the library is masked: e-mails and phone numbers become markers.
 * - Text that already holds a marker is refused on write, so a masked copy never overwrites a real value.
 * - Only messages the app wrote itself reach the AI; every other error becomes one general sentence.
 */

export const EMAIL_MARK = '[email hidden]';
export const PHONE_MARK = '[phone hidden]';

export const GENERIC_ERROR_MESSAGE =
  'The request could not be completed. Try again, or ask the Valopankki administrator if it keeps failing.';

/** An error whose message the app wrote itself. Only these messages are shown to the AI. */
export class McpAppError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'McpAppError';
  }
}

export function safeErrorMessage(err: unknown): string {
  return err instanceof McpAppError ? err.message : GENERIC_ERROR_MESSAGE;
}

const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g;
// A Finnish-style phone number: +358 … or 0… with at least 8 digits in all. Not inside a longer number.
const PHONE_PATTERN = /(?<!\d)(?:\+\d{1,3}|0)[\d\s()/-]{6,}\d/g;

function digitCount(text: string): number {
  return (text.match(/\d/g) || []).length;
}

/** Replace e-mail addresses and phone numbers in free text with markers. */
export function maskPersonalText(text: string): string;
export function maskPersonalText(text: string | null | undefined): string | null;
export function maskPersonalText(text: string | null | undefined): string | null {
  if (text === null || text === undefined) return null;
  const withoutEmails = text.replace(EMAIL_PATTERN, EMAIL_MARK);
  return withoutEmails.replace(PHONE_PATTERN, (match) =>
    digitCount(match) >= 8 ? PHONE_MARK : match,
  );
}

/** Refuse text that holds a marker: writing it back would overwrite the real value. */
export function assertNoMarkers(...values: Array<string | null | undefined>): void {
  for (const value of values) {
    if (value && (value.includes(EMAIL_MARK) || value.includes(PHONE_MARK))) {
      throw new McpAppError(
        `Text contains a masked marker (${EMAIL_MARK} or ${PHONE_MARK}). Send the real value, or leave the field out.`,
      );
    }
  }
}

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';

/** First 40 bits of the digest as eight Crockford base32 characters. */
function crockford40(digest: Buffer): string {
  const bits = BigInt('0x' + digest.subarray(0, 5).toString('hex'));
  let out = '';
  for (let i = 7; i >= 0; i -= 1) {
    out += CROCKFORD[Number((bits >> BigInt(5 * i)) & 31n)];
  }
  return out;
}

/**
 * Stable reference for a person inside one parish, e.g. "person:7KQ2M9ZT".
 * HMAC-SHA-256(key, JSON [parish, "self", person]) with key = HMAC-SHA-256(server secret, label).
 * Nothing is stored and the reference does not depend on the MCP session.
 * Returns null when no server secret is configured, so no reference is ever made without one.
 */
export function personReference(
  serverSecret: string | undefined,
  parishSlug: string,
  personId: string,
): string | null {
  if (!serverSecret) return null;
  const key = createHmac('sha256', serverSecret)
    .update('valopankki mcp person reference v1')
    .digest();
  const digest = createHmac('sha256', key)
    .update(JSON.stringify([parishSlug, 'self', personId]))
    .digest();
  return `person:${crockford40(digest)}`;
}

export const NAMES_PERSON_MARK = '[hidden: names a person]';

/**
 * Text fields of an asset as the AI may see them. A photo marked as naming a person shows no
 * title, description or tags; other free text has its e-mails and phone numbers masked.
 */
export function assetTextView(asset: {
  title: string;
  description: string | null;
  tags: string[];
  namesPerson: boolean;
}): { title: string; description: string | null; tags: string[] } {
  if (asset.namesPerson) {
    return { title: NAMES_PERSON_MARK, description: null, tags: [] };
  }
  return {
    title: maskPersonalText(asset.title),
    description: maskPersonalText(asset.description),
    tags: asset.tags.map((t) => maskPersonalText(t)),
  };
}
