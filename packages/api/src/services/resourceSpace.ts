import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'node:crypto';

export type ResourceSpaceAuthType = 'public' | 'api_key' | 'password';

export interface ResourceSpaceCredentials {
  secret: string;
  username: string | undefined;
}

export interface ResourceSpaceCollection {
  ref: string;
  name: string;
  description?: string;
  public: boolean;
}

export interface ResourceSpaceResource {
  ref: string;
  title: string;
  fileExtension?: string;
  previewUrl?: string;
  originalUrl?: string;
  field8?: string;
  data: Record<string, unknown>;
}

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
  size: number;
}

export class TtlCache<T> {
  private readonly entries = new Map<string, CacheEntry<T>>();
  private size = 0;

  constructor(
    private readonly ttlMs: number,
    private readonly maxEntries: number,
    private readonly maxSizeBytes = Number.POSITIVE_INFINITY,
  ) {}

  get(key: string): T | undefined {
    const entry = this.entries.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.entries.delete(key);
      this.size -= entry.size;
      return undefined;
    }
    this.entries.delete(key);
    this.entries.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, size = 1): void {
    if (size > this.maxSizeBytes) return;
    const existing = this.entries.get(key);
    if (existing) this.size -= existing.size;
    this.entries.set(key, { value, expiresAt: Date.now() + this.ttlMs, size });
    this.size += size;

    while (this.entries.size > this.maxEntries || this.size > this.maxSizeBytes) {
      const oldest = this.entries.entries().next().value as [string, CacheEntry<T>] | undefined;
      if (!oldest) break;
      this.entries.delete(oldest[0]);
      this.size -= oldest[1].size;
    }
  }

  clear(): void {
    this.entries.clear();
    this.size = 0;
  }
}

export const liveResourceSearchCache = new TtlCache<
  Array<ResourceSpaceResource & { previewUrl: string }>
>(60_000, 200);

export const livePreviewCache = new TtlCache<{
  buffer: Buffer;
  contentType: string;
}>(300_000, 100, 50 * 1024 * 1024);

function getCredentialKey(): Buffer {
  const configured = process.env.RESOURCE_SPACE_CREDENTIAL_KEY?.trim();
  if (!configured) {
    throw new Error('RESOURCE_SPACE_CREDENTIAL_KEY is not configured');
  }

  const hex = /^[a-f0-9]{64}$/i.test(configured) ? Buffer.from(configured, 'hex') : null;
  const base64 = !hex ? Buffer.from(configured, 'base64') : null;
  const key = hex ?? base64;
  if (!key || key.length !== 32) {
    throw new Error('RESOURCE_SPACE_CREDENTIAL_KEY must contain exactly 32 bytes');
  }
  return key;
}

export function encryptResourceSpaceCredential(value: string): {
  ciphertext: string;
  iv: string;
  tag: string;
} {
  const key = getCredentialKey();
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(value, 'utf8'), cipher.final()]);
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
  };
}

export function decryptResourceSpaceCredential(value: {
  ciphertext: string;
  iv: string;
  tag: string;
}): string {
  const key = getCredentialKey();
  const decipher = createDecipheriv('aes-256-gcm', key, Buffer.from(value.iv, 'base64'));
  decipher.setAuthTag(Buffer.from(value.tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(value.ciphertext, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}

export function hashResourceSpacePassword(password: string): string {
  const salt = randomBytes(16).toString('base64');
  const hash = scryptSync(password, salt, 32).toString('base64');
  return `scrypt$${salt}$${hash}`;
}

export function verifyResourceSpacePassword(password: string, verifier: string): boolean {
  const parts = verifier.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const actual = scryptSync(password, parts[1]!, 32);
  const expected = Buffer.from(parts[2]!, 'base64');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function validateResourceSpaceUrl(input: string): URL {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new Error('Invalid ResourceSpace URL');
  }
  if (!['https:', 'http:'].includes(url.protocol)) {
    throw new Error('ResourceSpace URL must use HTTP or HTTPS');
  }
  if (url.protocol === 'http:' && !['localhost', '127.0.0.1', '::1'].includes(url.hostname)) {
    throw new Error('Plain HTTP ResourceSpace URLs are only allowed for localhost');
  }
  if (url.username || url.password) {
    throw new Error('Credentials must not be embedded in the ResourceSpace URL');
  }
  url.hash = '';
  url.search = '';
  url.pathname = url.pathname.replace(/\/+$/, '');
  return url;
}

function apiUrl(baseUrl: URL, params: Record<string, string>): URL {
  const url = new URL(baseUrl.href);
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/api/`.replace(/^\/{2,}/, '/');
  url.search = '';
  for (const [key, value] of Object.entries(params)) {
    url.searchParams.set(key, value);
  }
  return url;
}

/**
 * Builds a ResourceSpace API URL whose signature matches the bytes sent.
 *
 * RS checks `sign = sha256(key + QUERY_STRING)`, where QUERY_STRING is the raw
 * query as received (minus sign/authmode). We therefore serialise the pairs
 * exactly once with URLSearchParams (form encoding, as PHP's http_build_query
 * does), hash that same string, and append sign and authmode last. Empty values
 * are kept, because RS hashes them too.
 */
export function buildSignedApiUrl(
  baseUrl: URL,
  pairs: ReadonlyArray<readonly [string, string]>,
  key: string,
  authmode: 'userkey' | 'sessionkey',
): URL {
  const query = new URLSearchParams(pairs as [string, string][]).toString();
  const sign = createHash('sha256').update(`${key}${query}`).digest('hex');
  const url = new URL(baseUrl.href);
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/api/`.replace(/^\/{2,}/, '/');
  url.search = `${query}&sign=${sign}&authmode=${authmode}`;
  return url;
}

/**
 * do_search parameters as documented for ResourceSpace (API reference, do_search).
 * fetchrows "offset,limit" returns {total, data} (structured form), which
 * normalizeResources() already reads from `data`.
 */
export function doSearchParams(
  search: string,
  start: number,
  rows: number,
): Record<string, string> {
  return {
    function: 'do_search',
    search,
    restypes: '',
    order_by: 'date',
    archive: '0',
    sort: 'desc',
    fetchrows: `${Math.max(0, Math.trunc(start))},${Math.max(1, Math.trunc(rows))}`,
  };
}

async function fetchJson(url: URL, timeoutMs = 15_000): Promise<unknown> {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`ResourceSpace returned HTTP ${response.status}`);
  }
  const payload: unknown = await response.json();
  // RS reports API errors as a JSON object with an "error" member; do not treat them as empty results.
  if (payload && typeof payload === 'object' && !Array.isArray(payload) && 'error' in payload) {
    const detail = (payload as { error?: { detail?: unknown } }).error?.detail;
    throw new Error(
      typeof detail === 'string' ? `ResourceSpace API error: ${detail}` : 'ResourceSpace API error',
    );
  }
  return payload;
}

async function fetchPublicPage(url: URL, timeoutMs = 15_000): Promise<string> {
  const response = await fetch(url, {
    headers: {
      Accept: 'text/html,application/xhtml+xml',
      'User-Agent': 'Valopankki ResourceSpace integration',
    },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    throw new Error(`ResourceSpace returned HTTP ${response.status}`);
  }
  const body = await response.text();
  if (body.includes('browser_check_cookie')) {
    // The instance answers anonymous non-browser clients with a JavaScript browser
    // check. We do not solve it: anonymous server access needs a service API key.
    throw new ResourceSpaceAccessError(
      'ResourceSpace requires a browser check for anonymous access. Server-side access needs a service API key from the instance administrators.',
    );
  }
  return body;
}

export class ResourceSpaceAccessError extends Error {
  readonly code = 'RESOURCE_SPACE_ACCESS_REQUIRED';
}

export class ResourceSpaceClient {
  constructor(
    private readonly baseUrl: URL,
    private readonly authType: ResourceSpaceAuthType,
    private readonly credentials?: ResourceSpaceCredentials,
  ) {}

  private async loginPassword(): Promise<{ username: string; sessionKey: string }> {
    if (this.authType !== 'password' || !this.credentials) {
      throw new Error('Password authentication is not configured');
    }
    const url = apiUrl(this.baseUrl, {
      function: 'login',
      username: this.credentials.username ?? '',
      password: this.credentials.secret,
    });
    const result = await fetchJson(url);
    if (typeof result !== 'string' || result === 'false' || !result) {
      throw new Error('ResourceSpace password authentication failed');
    }
    return { username: this.credentials.username ?? '', sessionKey: result };
  }

  private async signedRequest(params: Record<string, string>): Promise<unknown> {
    if (this.authType === 'public') {
      return await fetchJson(apiUrl(this.baseUrl, params));
    }

    if (this.authType === 'api_key') {
      if (!this.credentials?.username) throw new Error('ResourceSpace username is missing');
      const url = buildSignedApiUrl(
        this.baseUrl,
        [['user', this.credentials.username], ...Object.entries(params)],
        this.credentials.secret,
        'userkey',
      );
      return await fetchJson(url);
    }

    const login = await this.loginPassword();
    const url = buildSignedApiUrl(
      this.baseUrl,
      [['user', login.username], ...Object.entries(params)],
      login.sessionKey,
      'sessionkey',
    );
    return await fetchJson(url);
  }

  async testConnection(): Promise<void> {
    if (this.authType === 'public') {
      const homepage = new URL(this.baseUrl.href);
      await fetchPublicPage(homepage);
      return;
    }
    await this.signedRequest({ function: 'get_user_collections' });
  }

  async getCollections(): Promise<ResourceSpaceCollection[]> {
    if (this.authType === 'public') {
      try {
        const result = await this.signedRequest({
          function: 'search_public_collections',
          search: '',
          order_by: 'name',
          sort: 'ASC',
          exclude_themes: '1',
        });
        const collections = normalizeCollections(result);
        if (collections.length > 0) return collections;
      } catch {
        // Public browser access does not guarantee unauthenticated API access.
      }

      const featuredPage = new URL(`${this.baseUrl.href}/pages/collections_featured.php`);
      const html = await fetchPublicPage(featuredPage);
      const collections: ResourceSpaceCollection[] = [];
      const seen = new Set<string>();
      const refPattern =
        /(?:collection(?:s)?(?:[_-]featured)?\.php\?[^"'<>]*?(?:ref|collection|c)=([0-9]+)|[?&](?:ref|collection|c)=([0-9]+))/gi;
      for (const match of html.matchAll(refPattern)) {
        const ref = match[1] ?? match[2];
        if (!ref || seen.has(ref)) continue;
        seen.add(ref);
        const start = Math.max(0, match.index - 120);
        const nearby = html.slice(start, (match.index ?? 0) + 240).replace(/<[^>]+>/g, ' ');
        const name = nearby.replace(/\s+/g, ' ').trim().slice(0, 120) || `Collection ${ref}`;
        collections.push({ ref, name, public: true });
      }
      return collections;
    }
    const result = await this.signedRequest({ function: 'get_user_collections' });
    return normalizeCollections(result);
  }

  async searchCollection(
    remoteCollectionRef: string,
    search = '',
    start = 0,
    rows = 100,
  ): Promise<ResourceSpaceResource[]> {
    const combinedSearch = [search.trim(), `!collection${remoteCollectionRef}`]
      .filter(Boolean)
      .join(' ');
    if (this.authType === 'public') {
      try {
        const result = await this.signedRequest(doSearchParams(combinedSearch, start, rows));
        return normalizeResources(result);
      } catch {
        const searchPage = new URL(`${this.baseUrl.href}/pages/search.php`);
        searchPage.searchParams.set('search', combinedSearch);
        try {
          const html = await fetchPublicPage(searchPage);
          const resources: ResourceSpaceResource[] = [];
          const seen = new Set<string>();
          const refPattern =
            /(?:pages\/(?:view|download)\.php\?[^"'<>]*?(?:ref|resource)=([0-9]+))/gi;
          for (const match of html.matchAll(refPattern)) {
            const ref = match[1];
            if (!ref || seen.has(ref)) continue;
            seen.add(ref);
            resources.push({
              ref,
              title: `Resource ${ref}`,
              data: {},
            });
          }
          return resources;
        } catch (error) {
          if (error instanceof ResourceSpaceAccessError) throw error;
          return [];
        }
      }
    }

    const result = await this.signedRequest(doSearchParams(combinedSearch, start, rows));
    return normalizeResources(result);
  }

  async getResourcePath(ref: string, size = 'scr'): Promise<string | null> {
    const result = await this.signedRequest({
      function: 'get_resource_path',
      ref,
      size,
      generate: '1',
    });
    if (typeof result !== 'string' || result === 'false' || !result) return null;
    return result;
  }

  async getResourceDownload(ref: string): Promise<string | null> {
    return await this.getResourcePath(ref, '');
  }

  async fetchResource(
    ref: string,
    size = '',
    maxBytes = 25 * 1024 * 1024,
  ): Promise<{ buffer: Buffer; contentType: string; upstreamUrl: string } | null> {
    let upstreamUrl: string | null = null;
    try {
      upstreamUrl = await this.getResourcePath(ref, size);
    } catch {
      if (this.authType !== 'public') throw new Error('ResourceSpace resource lookup failed');
    }
    if (!upstreamUrl && this.authType === 'public') {
      const direct = new URL(`${this.baseUrl.href}/pages/download.php`);
      direct.searchParams.set('noattach', 'true');
      direct.searchParams.set('ref', ref);
      if (size) direct.searchParams.set('size', size);
      if (size) direct.searchParams.set('direct', '1');
      upstreamUrl = direct.href;
    }
    if (!upstreamUrl) return null;
    let url: URL;
    try {
      url = new URL(upstreamUrl, this.baseUrl);
    } catch {
      throw new Error('ResourceSpace returned an invalid resource URL');
    }
    const origin = this.baseUrl.origin;
    if (url.origin !== origin) {
      throw new Error('ResourceSpace resource URL left the configured origin');
    }
    const response = await fetch(url, {
      headers: { Accept: '*/*' },
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      throw new Error(`ResourceSpace download returned HTTP ${response.status}`);
    }
    const contentLength = Number(response.headers.get('content-length') ?? 0);
    if (contentLength > maxBytes) {
      throw new Error('ResourceSpace resource exceeds the download size limit');
    }
    const buffer = Buffer.from(await response.arrayBuffer());
    if (buffer.byteLength > maxBytes) {
      throw new Error('ResourceSpace resource exceeds the download size limit');
    }
    return {
      buffer,
      contentType: response.headers.get('content-type') ?? 'application/octet-stream',
      upstreamUrl: url.href,
    };
  }
}

function normalizeCollections(value: unknown): ResourceSpaceCollection[] {
  if (!Array.isArray(value)) return [];
  const collections: ResourceSpaceCollection[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const ref = String(record.ref ?? record.collection ?? '');
    const name = String(record.name ?? record.collection_name ?? ref);
    if (!ref) continue;
    const collection: ResourceSpaceCollection = {
      ref,
      name,
      public: record.public === true || record.public === 1 || record.public === '1',
    };
    if (typeof record.description === 'string') collection.description = record.description;
    collections.push(collection);
  }
  return collections;
}

function normalizeResources(value: unknown): ResourceSpaceResource[] {
  const payload = value && typeof value === 'object' ? (value as Record<string, unknown>) : null;
  const rows = Array.isArray(value) ? value : Array.isArray(payload?.data) ? payload.data : [];
  const resources: ResourceSpaceResource[] = [];
  for (const item of rows) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const ref = String(record.ref ?? '');
    if (!ref) continue;
    const field8 =
      typeof record.field8 === 'string'
        ? record.field8
        : typeof record.field8 === 'number'
          ? String(record.field8)
          : undefined;
    const resource: ResourceSpaceResource = {
      ref,
      title: field8 ?? String(record.title ?? record.field8 ?? `Resource ${ref}`),
      data: record,
    };
    if (typeof record.file_extension === 'string') {
      resource.fileExtension = record.file_extension;
    }
    if (field8) resource.field8 = field8;
    resources.push(resource);
  }
  return resources;
}
