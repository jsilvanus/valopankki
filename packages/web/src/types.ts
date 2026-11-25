export type AssetFormat = 'svg' | 'png' | 'jpeg' | 'webp';
export type AssetKind = 'logo' | 'symbol' | 'graphic' | 'photo' | 'badge';

export interface AssetVariant {
  id?: string | undefined;
  variantType: string; // 'thumb_320' | 'preview_1080p' | 'aspect_16_9' | 'aspect_9_16' | 'aspect_1_1'
  format: string;
  width: number;
  height: number;
  fileSizeBytes: string;
  s3Key?: string | undefined;
  url?: string | undefined;
}

export interface Asset {
  id: string;
  orgId?: string | undefined;
  uploaderId?: string | undefined;
  title: string;
  description?: string | undefined;
  format: AssetFormat;
  kind: AssetKind;
  mimeType: string;
  fileName: string;
  fileSizeBytes: string;
  width?: number | undefined;
  height?: number | undefined;
  dominantColors?: string[] | undefined;
  aspectRatio?: string | undefined;
  isBrandAsset: boolean;
  tags: string[];
  status: string;
  createdAt: string;
  updatedAt?: string | undefined;
  previewUrl?: string | undefined;
  originalDownloadUrl?: string | undefined;
  variants?: AssetVariant[] | undefined;
  variantUrls?:
    | {
        type: string;
        format: string;
        width: number;
        height: number;
        url: string;
      }[]
    | undefined;
}

export interface FontDefinition {
  name: string;
  family: string;
  style: string;
}

export interface BrandKit {
  id: string;
  name: string;
  primaryColors: string[];
  fonts: FontDefinition[];
  guidelines?: string | undefined;
  assets?: Asset[] | undefined;
}

export interface UsageLog {
  id: string;
  assetId: string;
  assetTitle?: string | undefined;
  assetFormat?: string | undefined;
  channel: 'Canva' | 'Web' | 'Print' | 'Social' | string;
  canvaDesignId?: string | undefined;
  canvaDesignTitle?: string | undefined;
  userName: string;
  userEmail?: string | undefined;
  notified?: boolean | undefined;
  timestamp: string;
}

export type ActiveTab = 'brand-kit' | 'library' | 'usage-logs' | 'admin';

export interface Tenant {
  id: string;
  name: string;
  slug: string;
  createdAt: string;
  updatedAt?: string;
  assetCount: number;
  memberCount: number;
  usageCount: number;
  webhookCount: number;
  storageBytes: number;
  brandKit?: {
    id: string;
    name: string;
    primaryColors: string[];
  } | null;
}

export interface NotificationHook {
  id: string;
  name: string;
  url: string;
  events: string[];
  secret?: string | null;
  active: boolean;
  createdAt: string;
  _count?: {
    deliveries: number;
  };
}

export interface NotificationDelivery {
  id: string;
  hookId: string;
  event: string;
  statusCode?: number | null;
  success: boolean;
  error?: string | null;
  createdAt: string;
  hook?: {
    id: string;
    name: string;
    url: string;
  };
}

export type FilterCategory = 'all' | 'svg' | 'png' | 'photo' | 'symbol';
