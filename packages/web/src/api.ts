import type { Asset, BrandKit, UsageLog } from './types.js';
import { SAMPLE_ASSETS, SAMPLE_BRAND_KIT, SAMPLE_USAGE_LOGS } from './sampleData.js';

const API_BASE = import.meta.env.VITE_API_URL ?? '';
export const MOCK_AUTH_HEADER =
  'Bearer mock:sub-web:kayttaja@riihimaenseurakunta.fi:Viestintä:parish/riihimaki/valopankki-all-admin';

// Client-side fallback storage when API server is not running
let clientAssets: Asset[] = [...SAMPLE_ASSETS];
const clientBrandKit: BrandKit = { ...SAMPLE_BRAND_KIT };
const clientUsageLogs: UsageLog[] = [...SAMPLE_USAGE_LOGS];

function getHeaders(customHeaders: Record<string, string> = {}): HeadersInit {
  return {
    Authorization: MOCK_AUTH_HEADER,
    'X-Parish-Slug': 'riihimaki',
    ...customHeaders,
  };
}

export async function fetchBrandKit(): Promise<BrandKit> {
  try {
    const res = await fetch(`${API_BASE}/api/v1/brand-kit`, {
      headers: getHeaders({ Accept: 'application/json' }),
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
}): Promise<{ items: Asset[]; total: number }> {
  try {
    const query = new URLSearchParams();
    if (params.search) query.set('search', params.search);
    if (params.kind) query.set('kind', params.kind);
    if (params.format) query.set('format', params.format);
    if (params.isBrandAsset !== undefined) query.set('isBrandAsset', String(params.isBrandAsset));

    const res = await fetch(`${API_BASE}/api/v1/assets?${query.toString()}`, {
      headers: getHeaders({ Accept: 'application/json' }),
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
    const res = await fetch(`${API_BASE}/api/v1/assets/${id}`, {
      headers: getHeaders({ Accept: 'application/json' }),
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
    const res = await fetch(`${API_BASE}/api/v1/assets/upload`, {
      method: 'POST',
      headers: {
        Authorization: MOCK_AUTH_HEADER,
        'X-Parish-Slug': 'riihimaki',
      },
      body: formData,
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
    const res = await fetch(`${API_BASE}/api/v1/assets/${id}`, {
      method: 'DELETE',
      headers: getHeaders(),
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
    const res = await fetch(`${API_BASE}/api/v1/usage-logs`, {
      headers: getHeaders({ Accept: 'application/json' }),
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
