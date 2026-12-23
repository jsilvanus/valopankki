import type {
  Asset,
  BrandKit,
  UsageLog,
  Tenant,
  NotificationHook,
  NotificationDelivery,
  PersonalGroup,
  Collection,
  UserProfile,
} from './types.js';
import { SAMPLE_ASSETS, SAMPLE_BRAND_KIT, SAMPLE_USAGE_LOGS } from './sampleData.js';
import { getBasePath } from './basePath.js';

const API_BASE = import.meta.env.VITE_API_URL ?? getBasePath();

/** Dispatched on window when the API answers 401: the session has ended and sign-in is needed. */
export const SIGNED_OUT_EVENT = 'valopankki:signed-out';

let activeParishSlug =
  typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
    ? window.localStorage.getItem('valopankki_parish_slug') || 'riihimaki'
    : 'riihimaki';

export function getActiveParishSlug(): string {
  return activeParishSlug;
}

export function setActiveParishSlug(slug: string): void {
  activeParishSlug = slug.toLowerCase().trim();
  if (typeof window !== 'undefined' && typeof window.localStorage !== 'undefined') {
    window.localStorage.setItem('valopankki_parish_slug', activeParishSlug);
  }
}

// Client-side fallback storage when API server is not running
let clientAssets: Asset[] = [...SAMPLE_ASSETS];
const clientBrandKit: BrandKit = { ...SAMPLE_BRAND_KIT };
const clientUsageLogs: UsageLog[] = [...SAMPLE_USAGE_LOGS];

/**
 * fetch for API calls: sends the session cookie and reports a 401 so the app can show sign-in.
 * The response is returned unchanged, so callers keep their own error handling.
 */
export async function apiFetch(input: string, init: RequestInit = {}): Promise<Response> {
  const res = await fetch(input, { ...init, credentials: 'include' });
  if (res.status === 401 && typeof window !== 'undefined') {
    window.dispatchEvent(new Event(SIGNED_OUT_EVENT));
  }
  return res;
}

function getHeaders(customHeaders: Record<string, string> = {}): HeadersInit {
  // Use OIDC httpOnly session cookie for authentication (server manages token lifecycle)
  return {
    'X-Parish-Slug': activeParishSlug,
    ...customHeaders,
  };
}

export async function fetchBrandKit(): Promise<BrandKit> {
  try {
    const res = await apiFetch(`${API_BASE}/api/v1/brand-kit`, {
      headers: getHeaders({ Accept: 'application/json' }),
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return data;
  } catch {
    // Return sample brand kit populated with brand assets
    const brandAssets = clientAssets.filter((a) => a.isBrandAsset);
    return {
      ...clientBrandKit,
      assets: brandAssets,
    };
  }
}

export async function fetchAssets(params: {
  search?: string;
  kind?: string;
  format?: string;
  isBrandAsset?: boolean;
  isPersonal?: boolean;
  personalGroupId?: string;
  includeDeleted?: boolean;
  status?: string;
}): Promise<{ items: Asset[]; total: number }> {
  try {
    const query = new URLSearchParams();
    if (params.search) query.set('search', params.search);
    if (params.kind) query.set('kind', params.kind);
    if (params.format) query.set('format', params.format);
    if (params.isBrandAsset !== undefined) query.set('isBrandAsset', String(params.isBrandAsset));
    if (params.isPersonal !== undefined) query.set('isPersonal', String(params.isPersonal));
    if (params.personalGroupId) query.set('personalGroupId', params.personalGroupId);
    if (params.includeDeleted !== undefined)
      query.set('includeDeleted', String(params.includeDeleted));
    if (params.status) query.set('status', params.status);

    const res = await apiFetch(`${API_BASE}/api/v1/assets?${query.toString()}`, {
      headers: getHeaders({ Accept: 'application/json' }),
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return {
      items: data.items,
      total: data.pagination?.totalItems ?? data.items.length,
    };
  } catch {
    // Filter client assets in memory
    let filtered = [...clientAssets];
    if (params.search) {
      const term = params.search.toLowerCase();
      filtered = filtered.filter(
        (a) =>
          a.title.toLowerCase().includes(term) ||
          (a.description && a.description.toLowerCase().includes(term)) ||
          a.tags.some((t) => t.toLowerCase().includes(term)),
      );
    }
    if (params.kind) {
      filtered = filtered.filter((a) => a.kind === params.kind);
    }
    if (params.format) {
      filtered = filtered.filter((a) => a.format === params.format);
    }
    if (params.isBrandAsset !== undefined) {
      filtered = filtered.filter((a) => a.isBrandAsset === params.isBrandAsset);
    }
    return { items: filtered, total: filtered.length };
  }
}

export async function fetchAssetDetail(id: string): Promise<Asset | null> {
  try {
    const res = await apiFetch(`${API_BASE}/api/v1/assets/${id}`, {
      headers: getHeaders({ Accept: 'application/json' }),
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch {
    const found = clientAssets.find((a) => a.id === id);
    return found || null;
  }
}

export async function uploadAsset(formData: FormData): Promise<Asset> {
  try {
    const res = await apiFetch(`${API_BASE}/api/v1/assets/upload`, {
      method: 'POST',
      headers: getHeaders(),
      body: formData,
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`Upload failed with status ${res.status}`);
    const data = await res.json();
    return data;
  } catch {
    // Fallback: mock asset creation for immediate UI reactivity
    const file = formData.get('file') as File | null;
    const title =
      (formData.get('title') as string) ||
      (file?.name ? file.name.replace(/\.[^/.]+$/, '') : 'Uusi media');
    const kind = (formData.get('kind') as Asset['kind']) || 'graphic';
    const isBrandAsset = formData.get('isBrandAsset') === 'true';
    const tagsRaw = (formData.get('tags') as string) || '';
    const tags = tagsRaw
      ? tagsRaw
          .split(',')
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean)
      : ['uusi', kind];

    const extension = file?.name ? file.name.split('.').pop()?.toLowerCase() : 'png';
    const format = (
      ['svg', 'png', 'jpeg', 'webp'].includes(extension || '') ? extension : 'png'
    ) as Asset['format'];

    let previewUrl = '';
    if (file) {
      previewUrl = URL.createObjectURL(file);
    }

    const newAsset: Asset = {
      id: `asset-${Date.now()}`,
      title,
      description: `Ladattu tiedosto ${file?.name || 'media'}`,
      format,
      kind,
      mimeType: file?.type || 'image/png',
      fileName: file?.name || 'tiedosto.png',
      fileSizeBytes: String(file?.size || 45000),
      width: 1200,
      height: 800,
      aspectRatio: '3:2',
      dominantColors: ['#0D2C54', '#F4B41A', '#F8F9FA'],
      isBrandAsset,
      tags,
      status: 'published',
      createdAt: new Date().toISOString(),
      previewUrl,
      originalDownloadUrl: previewUrl,
      variants: [
        {
          variantType: 'thumb_320',
          format: 'webp',
          width: 320,
          height: 213,
          fileSizeBytes: '12000',
          url: previewUrl,
        },
        {
          variantType: 'preview_1080p',
          format: 'webp',
          width: 1080,
          height: 720,
          fileSizeBytes: '85000',
          url: previewUrl,
        },
        {
          variantType: 'aspect_16_9',
          format: 'webp',
          width: 1920,
          height: 1080,
          fileSizeBytes: '120000',
          url: previewUrl,
        },
        {
          variantType: 'aspect_1_1',
          format: 'webp',
          width: 800,
          height: 800,
          fileSizeBytes: '95000',
          url: previewUrl,
        },
      ],
    };

    clientAssets.unshift(newAsset);
    return newAsset;
  }
}

export async function deleteAsset(id: string): Promise<boolean> {
  try {
    const res = await apiFetch(`${API_BASE}/api/v1/assets/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`Delete failed with status ${res.status}`);
    clientAssets = clientAssets.filter((a) => a.id !== id);
    return true;
  } catch {
    clientAssets = clientAssets.filter((a) => a.id !== id);
    return true;
  }
}

export async function fetchUsageLogs(): Promise<UsageLog[]> {
  try {
    const res = await apiFetch(`${API_BASE}/api/v1/usage-logs`, {
      headers: getHeaders({ Accept: 'application/json' }),
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    return data.logs ?? [];
  } catch {
    return clientUsageLogs;
  }
}

export function logCanvaUsage(assetId: string, assetTitle: string, assetFormat: string): void {
  const newLog: UsageLog = {
    id: `log-${Date.now()}`,
    assetId,
    assetTitle,
    assetFormat,
    channel: 'Canva',
    canvaDesignId: `CANVA-${Math.floor(1000 + Math.random() * 9000)}`,
    canvaDesignTitle: 'Canva Pika-asettelu',
    userName: 'Käyttäjä (Viestintä)',
    userEmail: 'kayttaja@riihimaenseurakunta.fi',
    notified: true,
    timestamp: new Date().toISOString(),
  };
  clientUsageLogs.unshift(newLog);
}

// ==========================================
// SUPERUSER & TENANT CONTROL
// ==========================================

export async function fetchTenants(): Promise<Tenant[]> {
  try {
    const res = await apiFetch(`${API_BASE}/api/v1/admin/tenants`, {
      headers: getHeaders({ Accept: 'application/json' }),
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch {
    return [
      {
        id: 'org-riihimaki',
        name: 'Riihimäen seurakunta',
        slug: 'riihimaki',
        createdAt: '2026-01-01T00:00:00Z',
        assetCount: clientAssets.length,
        memberCount: 8,
        usageCount: clientUsageLogs.length,
        webhookCount: 1,
        storageBytes: 15485760,
        brandKit: {
          id: 'bk-riihimaki',
          name: 'Riihimäen Pääbrändi',
          primaryColors: clientBrandKit.primaryColors,
        },
      },
    ];
  }
}

export async function createTenant(data: {
  name: string;
  slug: string;
  primaryColors?: string[];
}): Promise<Tenant> {
  const res = await apiFetch(`${API_BASE}/api/v1/admin/tenants`, {
    method: 'POST',
    headers: getHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(data),
    credentials: 'include',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `HTTP ${res.status}`);
  }
  return await res.json();
}

export async function fetchPlatformStats(): Promise<{
  totalTenants: number;
  totalAssets: number;
  totalUsages: number;
  totalWebhookDeliveries: number;
  totalStorageBytes: number;
}> {
  try {
    const res = await apiFetch(`${API_BASE}/api/v1/admin/stats`, {
      headers: getHeaders({ Accept: 'application/json' }),
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch {
    return {
      totalTenants: 1,
      totalAssets: clientAssets.length,
      totalUsages: clientUsageLogs.length,
      totalWebhookDeliveries: 0,
      totalStorageBytes: 15485760,
    };
  }
}

// ==========================================
// ACTIVE NOTIFICATION HOOKS (WEBHOOKS)
// ==========================================

export async function fetchNotificationHooks(): Promise<NotificationHook[]> {
  try {
    const res = await apiFetch(`${API_BASE}/api/v1/notifications/hooks`, {
      headers: getHeaders({ Accept: 'application/json' }),
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch {
    return [];
  }
}

export async function createNotificationHook(data: {
  name: string;
  url: string;
  events?: string[] | undefined;
  secret?: string | undefined;
}): Promise<NotificationHook> {
  const res = await apiFetch(`${API_BASE}/api/v1/notifications/hooks`, {
    method: 'POST',
    headers: getHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(data),
    credentials: 'include',
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || `HTTP ${res.status}`);
  }
  return await res.json();
}

export async function deleteNotificationHook(id: string): Promise<boolean> {
  const res = await apiFetch(`${API_BASE}/api/v1/notifications/hooks/${id}`, {
    method: 'DELETE',
    headers: getHeaders(),
    credentials: 'include',
  });
  return res.ok;
}

export async function testNotificationHook(
  id: string,
  event = 'asset.used',
): Promise<{
  dispatched: boolean;
  result: { success: boolean; statusCode?: number; error?: string };
}> {
  const res = await apiFetch(`${API_BASE}/api/v1/notifications/hooks/${id}/test`, {
    method: 'POST',
    headers: getHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ event }),
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

export async function fetchNotificationDeliveries(): Promise<NotificationDelivery[]> {
  try {
    const res = await apiFetch(`${API_BASE}/api/v1/notifications/deliveries`, {
      headers: getHeaders({ Accept: 'application/json' }),
      credentials: 'include',
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch {
    return [];
  }
}

export async function syncChurchResources(): Promise<{
  success: boolean;
  resourceCount: number | null;
}> {
  const res = await apiFetch(`${API_BASE}/api/v1/collections/resources/sync`, {
    method: 'POST',
    headers: getHeaders({ Accept: 'application/json' }),
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `HTTP ${res.status}`);
  }
  return {
    success: data.success === true,
    resourceCount: typeof data.resourceCount === 'number' ? data.resourceCount : null,
  };
}

export interface ResourceSpaceConnectionApi {
  id: string;
  name: string;
  baseUrl: string;
  authType: 'public' | 'api_key' | 'password';
  username: string | null;
  verifiedAt: string | null;
  createdAt: string;
}

export interface ResourceSpaceCollectionApi {
  ref: string;
  name: string;
  description?: string;
  public: boolean;
}

export interface ResourceSpaceLinkApi {
  id: string;
  collectionId: string;
  connectionId: string;
  remoteCollectionRef: string;
  remoteCollectionName: string;
  mode: 'snapshot' | 'live';
  enabled: boolean;
  syncStatus: string;
  syncError: string | null;
  lastSyncAt: string | null;
  collection: { id: string; name: string };
  connection: { id: string; name: string; baseUrl: string; authType: string };
}

async function resourceSpaceRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await apiFetch(`${API_BASE}/api/v1/collections/resource-space${path}`, {
    ...init,
    headers: getHeaders({
      Accept: 'application/json',
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    }),
    credentials: 'include',
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(typeof data.error === 'string' ? data.error : `HTTP ${res.status}`);
  }
  return data as T;
}

export async function fetchResourceSpaceConnections(): Promise<ResourceSpaceConnectionApi[]> {
  return await resourceSpaceRequest('/connections');
}

export async function createResourceSpaceConnection(input: {
  name: string;
  baseUrl: string;
  authType: 'public' | 'api_key' | 'password';
  username?: string;
  secret?: string;
}): Promise<ResourceSpaceConnectionApi> {
  return await resourceSpaceRequest('/connections', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function testResourceSpaceConnection(id: string): Promise<{ success: boolean }> {
  return await resourceSpaceRequest(`/connections/${encodeURIComponent(id)}/test`, {
    method: 'POST',
  });
}

export async function fetchResourceSpaceCollections(
  id: string,
  search = '',
): Promise<ResourceSpaceCollectionApi[]> {
  const suffix = search ? `?search=${encodeURIComponent(search)}` : '';
  return await resourceSpaceRequest(`/connections/${encodeURIComponent(id)}/collections${suffix}`);
}

export interface DirectoryProfileApi {
  sub: string;
  name: string;
  title?: string | null;
  picture?: string | null;
  phone_number?: string | null;
  email?: string | null;
}

export async function fetchStaffMembers(): Promise<DirectoryProfileApi[]> {
  const res = await apiFetch(`${API_BASE}/api/v1/collections/members`, {
    headers: getHeaders({ Accept: 'application/json' }),
    credentials: 'include',
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return await res.json();
}

export async function fetchProfileCard(sub: string): Promise<DirectoryProfileApi> {
  const res = await apiFetch(`${API_BASE}/api/v1/collections/profiles/${encodeURIComponent(sub)}`, {
    headers: getHeaders({ Accept: 'application/json' }),
    credentials: 'include',
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return await res.json();
}

export async function changeCollectionOwner(
  collectionId: string,
  sub: string,
): Promise<{ ownerSub: string; ownerName: string }> {
  const res = await apiFetch(
    `${API_BASE}/api/v1/collections/${encodeURIComponent(collectionId)}/owner`,
    {
      method: 'PATCH',
      headers: getHeaders({ 'Content-Type': 'application/json', Accept: 'application/json' }),
      credentials: 'include',
      body: JSON.stringify({ sub }),
    },
  );
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return await res.json();
}

export async function createValopankkiCollection(input: {
  name: string;
  description?: string;
  isPrivate: boolean;
}): Promise<Collection> {
  const res = await apiFetch(`${API_BASE}/api/v1/collections`, {
    method: 'POST',
    headers: getHeaders({ 'Content-Type': 'application/json', Accept: 'application/json' }),
    credentials: 'include',
    body: JSON.stringify({
      name: input.name.trim(),
      description: input.description?.trim() || undefined,
      isPrivate: input.isPrivate,
    }),
  });
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error || `HTTP ${res.status}`);
  }
  return await res.json();
}

export async function fetchValopankkiCollections(): Promise<Collection[]> {
  const res = await apiFetch(`${API_BASE}/api/v1/collections`, {
    headers: getHeaders({ Accept: 'application/json' }),
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

export async function createResourceSpaceLink(input: {
  collectionId: string;
  connectionId: string;
  remoteCollectionRef: string;
  remoteCollectionName: string;
  mode: 'snapshot' | 'live';
}): Promise<ResourceSpaceLinkApi> {
  return await resourceSpaceRequest('/links', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export async function fetchResourceSpaceLinks(): Promise<ResourceSpaceLinkApi[]> {
  return await resourceSpaceRequest('/links');
}

export async function syncResourceSpaceLink(id: string): Promise<{
  success: boolean;
  imported: number;
  updated: number;
  archived: number;
  remoteCount: number;
}> {
  return await resourceSpaceRequest(`/links/${encodeURIComponent(id)}/sync`, {
    method: 'POST',
  });
}

export async function deleteResourceSpaceLink(id: string): Promise<void> {
  await resourceSpaceRequest(`/links/${encodeURIComponent(id)}`, { method: 'DELETE' });
}

export interface LiveResourceSpaceResource {
  ref: string;
  title: string;
  fileExtension?: string;
  previewUrl: string;
  data: Record<string, unknown>;
}

export async function fetchLiveResourceSpaceResources(
  linkId: string,
  search = '',
  start = 0,
  rows = 24,
): Promise<{ items: LiveResourceSpaceResource[]; start: number; rows: number }> {
  const params = new URLSearchParams({
    start: String(start),
    rows: String(rows),
  });
  if (search) params.set('search', search);
  return await resourceSpaceRequest(
    `/live/${encodeURIComponent(linkId)}/resources?${params.toString()}`,
  );
}

export async function fetchPersonalGroups(): Promise<PersonalGroup[]> {
  const res = await apiFetch(`${API_BASE}/api/v1/personal/groups`, {
    headers: getHeaders({ Accept: 'application/json' }),
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return data.items ?? [];
}

export async function createPersonalGroup(
  name: string,
  description?: string,
  retentionHours: number | null = 72,
): Promise<PersonalGroup> {
  const res = await apiFetch(`${API_BASE}/api/v1/personal/groups`, {
    method: 'POST',
    headers: getHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({ name, description, retentionHours }),
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

export async function publishPersonalAsset(id: string): Promise<Asset> {
  const res = await apiFetch(`${API_BASE}/api/v1/assets/${id}/publish`, {
    method: 'POST',
    headers: getHeaders(),
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

export async function updatePersonalGroup(
  id: string,
  data: { name?: string; description?: string; retentionHours?: number | null },
): Promise<PersonalGroup> {
  const res = await apiFetch(`${API_BASE}/api/v1/personal/groups/${id}`, {
    method: 'PATCH',
    headers: getHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify(data),
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

export async function restorePersonalAsset(id: string): Promise<Asset> {
  const res = await apiFetch(`${API_BASE}/api/v1/assets/${id}/restore`, {
    method: 'POST',
    headers: getHeaders(),
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return await res.json();
}

/** The signed-in person in the active parish, as the server sees them. */
export async function fetchCurrentUser(): Promise<UserProfile> {
  const res = await apiFetch(`${API_BASE}/api/v1/me`, {
    headers: getHeaders({ Accept: 'application/json' }),
    credentials: 'include',
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return (await res.json()) as UserProfile;
}
