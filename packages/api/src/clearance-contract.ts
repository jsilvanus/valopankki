import { createHash } from 'node:crypto';

/**
 * Clearance check contract (stub). Shared by the Pi clients and the Canva app.
 * The stub always answers green; the GDPR vault integration comes later.
 * Keep docs/clearance-check-contract.md in sync with this file.
 */

export const CLEARANCE_FORMATS = [
  { code: 'print', name: 'Painettu' },
  { code: 'newspaper', name: 'Sanomalehti' },
  { code: 'magazine', name: 'Aikakauslehti' },
  { code: 'leaflet', name: 'Esite' },
  { code: 'poster', name: 'Juliste' },
  { code: 'web_own', name: 'Oma verkkosivu' },
  { code: 'social_own', name: 'Oma somekanava' },
  { code: 'social_other', name: 'Sosiaalinen media yleisesti' },
  { code: 'info_screen', name: 'Infonäyttö' },
] as const;

const UUID_TAIL = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';

/** Asset IDs are `<tenantSlug>-<uuid>`, for example `riihimaki-3f2a…`. */
export function assetIdPattern(tenantSlug: string): RegExp {
  const escaped = tenantSlug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escaped}-${UUID_TAIL}$`, 'i');
}

/** Hash-style, copy-paste name for Canva: `<tenantSlug>-<12 hex of SHA-256(assetId)>`. */
export function canvaAssetName(tenantSlug: string, assetId: string): string {
  const digest = createHash('sha256').update(assetId).digest('hex').slice(0, 12);
  return `${tenantSlug}-${digest}`;
}
