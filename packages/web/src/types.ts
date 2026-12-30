export type AssetFormat = 'svg' | 'png' | 'jpeg' | 'webp' | 'wegra';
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
  namesPerson?: boolean | undefined;
  isPersonal?: boolean | undefined;
  personalGroupId?: string | undefined;
  photographer?: string | undefined;
  sequenceNumber?: string | undefined;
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

export interface Collection {
  id: string;
  name: string;
  type: string; // 'brand_kit' | 'church_year' | 'curated' | 'user_curated'
  description?: string | null;
  ownerId?: string | null;
  ownerName?: string | null;
  ownerSub?: string | null;
  isPrivate?: boolean;
  assetIds?: string[];
  createdAt?: string;
}

export type ActiveTab = 'omat' | 'kirjasto' | 'ilme' | 'hallinta';

export interface PersonalGroup {
  id: string;
  name: string;
  description?: string | null;
  retentionHours: number | null;
  itemCount?: number;
  createdAt: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string | null;
  role: 'viewer' | 'user' | 'uploader' | 'editor' | 'admin';
  isSuperAdmin: boolean;
  parishSlug?: string;
  parishName?: string;
}

export type LibraryViewMode = 'cards' | 'compact';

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

export type FilterCategory = 'all' | 'svg' | 'png' | 'photo' | 'symbol' | 'live';
