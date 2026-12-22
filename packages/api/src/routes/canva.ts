import { randomUUID } from 'node:crypto';
import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { requireAuth } from '../auth.js';
import { withTenant } from '../db.js';
import {
  getPresignedDownloadUrl,
  getObjectBuffer,
  putObject,
  buildOriginalKey,
} from '../storage.js';
import { dispatchNotification } from '../notifications/dispatcher.js';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_PRIVATE_COLLECTION_NAME = 'Oma kokoelma';

async function ensurePrivateDefaultCollection(tx: PrismaClient, orgId: string, userId: string) {
  const existing = await tx.collection.findFirst({
    where: {
      orgId,
      ownerId: userId,
      isPrivate: true,
      type: 'personal',
    },
    orderBy: { createdAt: 'asc' },
    select: { id: true, name: true, type: true, isPrivate: true },
  });

  if (existing) {
    return existing;
  }

  return await tx.collection.create({
    data: {
      orgId,
      ownerId: userId,
      name: DEFAULT_PRIVATE_COLLECTION_NAME,
      type: 'personal',
      isPrivate: true,
      description: 'Käyttäjän oletusarvoinen yksityinen kokoelma',
    },
    select: { id: true, name: true, type: true, isPrivate: true },
  });
}

const USAGE_CHANNEL_MAP: Record<string, string[]> = {
  print_pdf: ['print', 'newspaper', 'brochure', 'flyer'],
  print: ['print', 'newspaper', 'brochure', 'flyer'],
  piprogram: ['info screen', 'web', 'some'],
  sissi: ['info screen', 'web', 'some'],
  signage: ['info screen', 'web', 'some'],
  'signage-view': ['info screen', 'web', 'some'],
  some: ['some'],
  newspaper: ['newspaper'],
  web: ['web'],
  brochure: ['brochure'],
  flyer: ['flyer'],
  'info screen': ['info screen'],
  info_screen: ['info screen'],
  infoscreen: ['info screen'],
};

function isAssetUnavailable(asset: { status: string; deletedAt: Date | null }): boolean {
  return (
    asset.status === 'withdrawn' ||
    asset.status === 'pending_deletion' ||
    asset.status === 'archived' ||
    asset.deletedAt != null
  );
}

function isChannelAllowed(usageChannels: string[], intendedUsage: string): boolean {
  if (!intendedUsage || usageChannels.length === 0) return true;
  const normalized = usageChannels.map((c) => c.trim().toLowerCase()).filter(Boolean);
  if (normalized.length === 0) return true;
  if (normalized.includes('all channels') || normalized.includes('all')) {
    return true;
  }

  const target = intendedUsage.trim().toLowerCase();
  if (normalized.includes(target)) return true;

  const mapped = USAGE_CHANNEL_MAP[target];
  if (!mapped) return false;
  return mapped.some((ch) => normalized.includes(ch));
}

function normalizeTags(raw?: string[]): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const tag of raw) {
    if (typeof tag !== 'string') continue;
    const normalized = tag.trim().toLowerCase();
    if (!normalized || seen.has(normalized)) continue;
    seen.add(normalized);
    result.push(normalized);
  }
  return result;
}

async function resolveCollectionItemNumbers(
  tx: PrismaClient,
  assets: Array<{
    id: string;
    personalGroupId?: string | null;
    collections?: Array<{ collection: { id: string } }>;
  }>,
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (assets.length === 0) return result;

  const colIds = Array.from(
    new Set(
      assets
        .filter((a) => !a.personalGroupId && a.collections?.[0]?.collection?.id)
        .map((a) => a.collections![0]!.collection.id),
    ),
  );
  const pgIds = Array.from(
    new Set(assets.map((a) => a.personalGroupId).filter((id): id is string => Boolean(id))),
  );

  const [colEntries, pgEntries] = await Promise.all([
    colIds.length > 0
      ? tx.collectionAsset.findMany({
          where: { collectionId: { in: colIds } },
          orderBy: [{ addedAt: 'asc' }, { assetId: 'asc' }],
          select: { collectionId: true, assetId: true },
        })
      : Promise.resolve([]),
    pgIds.length > 0
      ? tx.asset.findMany({
          where: { personalGroupId: { in: pgIds }, status: 'published' },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
          select: { id: true, personalGroupId: true },
        })
      : Promise.resolve([]),
  ]);

  const colPositions = new Map<string, number>();
  const colCounters = new Map<string, number>();
  for (const entry of colEntries) {
    const next = (colCounters.get(entry.collectionId) ?? 0) + 1;
    colCounters.set(entry.collectionId, next);
    colPositions.set(`${entry.collectionId}:${entry.assetId}`, next);
  }

  const pgPositions = new Map<string, number>();
  const pgCounters = new Map<string, number>();
  for (const entry of pgEntries) {
    if (!entry.personalGroupId) continue;
    const next = (pgCounters.get(entry.personalGroupId) ?? 0) + 1;
    pgCounters.set(entry.personalGroupId, next);
    pgPositions.set(`${entry.personalGroupId}:${entry.id}`, next);
  }

  for (const a of assets) {
    if (a.personalGroupId) {
      const pos = pgPositions.get(`${a.personalGroupId}:${a.id}`);
      if (pos !== undefined) result.set(a.id, pos);
    } else if (a.collections?.[0]?.collection?.id) {
      const pos = colPositions.get(`${a.collections[0].collection.id}:${a.id}`);
      if (pos !== undefined) result.set(a.id, pos);
    }
  }

  return result;
}

function formatCanvaAssetSummary(
  a: {
    id: string;
    title: string;
    description?: string | null;
    kind: string;
    format: string;
    mimeType: string;
    fileSizeBytes: bigint;
    status: string;
    deletedAt?: Date | null;
    isBrandAsset: boolean;
    isPersonal: boolean;
    personalGroupId?: string | null;
    personalGroup?: { id: string; name: string } | null;
    collections?: Array<{ collection: { id: string; name: string; isPrivate?: boolean } }>;
    uploader?: { email: string | null; name: string } | null;
    canvaDesignId?: string | null;
    designerName?: string | null;
    creatorEmail?: string | null;
    usesPhotos?: boolean;
    photographer?: string | null;
    usageChannels?: string[];
    sourceAssetIds?: string[];
    width: number | null;
    height: number | null;
    aspectRatio: number | null;
    tags: string[];
    dominantColors: string[];
    createdAt: Date;
  },
  baseUrl: string,
  itemNumber: number | null = null,
) {
  const firstCol = a.collections?.[0]?.collection;
  const collectionId = a.personalGroupId ?? firstCol?.id ?? null;
  const collectionName = a.personalGroup?.name ?? firstCol?.name ?? null;
  const isPrivate = a.isPersonal || Boolean(firstCol?.isPrivate);
  const consentWithdrawn = isAssetUnavailable({
    status: a.status,
    deletedAt: a.deletedAt ?? null,
  });

  return {
    id: a.id,
    title: a.title,
    description: a.description ?? null,
    kind: a.kind,
    format: a.format,
    mimeType: a.mimeType,
    sizeBytes: Number(a.fileSizeBytes),
    status: a.status,
    consentWithdrawn,
    usageStatus: consentWithdrawn ? 'withdrawn' : 'cleared',
    isBrandAsset: a.isBrandAsset,
    collectionId,
    collectionName,
    itemNumber,
    isPrivate,
    canvaDesignId: a.canvaDesignId ?? null,
    designerName: a.designerName ?? null,
    creatorEmail: a.creatorEmail ?? a.uploader?.email ?? null,
    creatorName: a.designerName ?? a.uploader?.name ?? null,
    usesPhotos: Boolean(a.usesPhotos),
    photographer: a.photographer ?? null,
    usageChannels: a.usageChannels ?? [],
    usedAssetIds: a.sourceAssetIds ?? [],
    width: a.width,
    height: a.height,
    aspectRatio: a.aspectRatio,
    tags: a.tags,
    dominantColors: a.dominantColors,
    thumbnailUrl: `${baseUrl}/api/canva/v1/assets/${a.id}/thumbnail`,
    useUrl: `${baseUrl}/api/canva/v1/assets/${a.id}/use`,
    createdAt: a.createdAt.toISOString(),
  };
}

export const canvaRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  // All canva routes require viewer auth
  app.addHook('preHandler', requireAuth('all', 'viewer'));

  // 1. GET /api/canva/v1/brand-kit
  app.get(
    '/brand-kit',
    {
      schema: {
        description: 'Get parish brand kit details, logos, and color codes for Canva',
        tags: ['Canva API'],
        response: {
          200: {
            type: 'object',
            properties: {
              id: { type: 'string' },
              parishName: { type: 'string' },
              parishSlug: { type: 'string' },
              colors: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    hex: { type: 'string' },
                    role: { type: 'string' },
                  },
                },
              },
              fonts: { type: 'array', items: { type: 'object', additionalProperties: true } },
              logos: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    assetId: { type: 'string' },
                    title: { type: 'string' },
                    format: { type: 'string' },
                    mimeType: { type: 'string' },
                    thumbnailUrl: { type: 'string' },
                    useUrl: { type: 'string' },
                  },
                },
              },
            },
          },
        },
      },
    },
    async (request) => {
      const auth = request.auth!;
      return await withTenant(auth.orgId, async (tx) => {
        let brandKit = await tx.brandKit.findFirst({
          where: { orgId: auth.orgId, active: true },
        });

        if (!brandKit) {
          brandKit = await tx.brandKit.create({
            data: {
              orgId: auth.orgId,
              name: `${auth.parishSlug} Pääbrändi`,
              primaryColors: ['#0D2C54', '#F4B41A', '#F8F9FA'],
              fonts: [
                { name: 'Otsikot', family: 'Lora', style: 'serif' },
                { name: 'Leipäteksti', family: 'Inter', style: 'sans-serif' },
              ],
            },
          });
        }

        // Fetch brand logos
        const logos = await tx.asset.findMany({
          where: {
            orgId: auth.orgId,
            isBrandAsset: true,
            status: 'published',
          },
          take: 10,
        });

        const baseUrl = `${request.protocol}://${request.hostname}`;

        return {
          id: brandKit.id,
          parishName: `${auth.parishSlug.charAt(0).toUpperCase() + auth.parishSlug.slice(1)}n seurakunta`,
          parishSlug: auth.parishSlug,
          colors: (brandKit.primaryColors || []).map((hex, i) => ({
            name: i === 0 ? 'Pääväri' : i === 1 ? 'Korosteväri' : 'Taustaväri',
            hex,
            role: i === 0 ? 'primary' : i === 1 ? 'secondary' : 'background',
          })),
          fonts: Array.isArray(brandKit.fonts) ? brandKit.fonts : [],
          logos: logos.map((l) => ({
            assetId: l.id,
            title: l.title,
            format: l.format,
            mimeType: l.mimeType,
            thumbnailUrl: `${baseUrl}/api/canva/v1/assets/${l.id}/thumbnail`,
            useUrl: `${baseUrl}/api/canva/v1/assets/${l.id}/use`,
          })),
        };
      });
    },
  );

  // POST /api/canva/v1/collections — create a collection by name in the caller's parish.
  // Shared (default) needs the editor right. isPrivate: true makes it visible only to the caller
  // and needs only the viewer right the whole plugin already requires.
  app.post(
    '/collections',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description:
          'Create a collection in the caller parish. isPrivate true makes it visible only to the caller. Returns 409 with the existing collection when a name the caller can see is already used (case-insensitive).',
        tags: ['Canva API'],
        body: {
          type: 'object',
          required: ['name'],
          properties: {
            name: { type: 'string', minLength: 1, maxLength: 120 },
            description: { type: 'string', maxLength: 500 },
            isPrivate: { type: 'boolean', default: false },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const body = request.body as { name?: string; description?: string; isPrivate?: boolean };
      const isPrivate = body.isPrivate === true;
      const name = body.name?.trim() ?? '';
      if (!isPrivate && !auth.canAccess('all', 'editor')) {
        return reply.status(403).send({
          error: 'Shared collections need the editor right in this parish',
          code: 'INSUFFICIENT_RIGHTS',
        });
      }
      if (!name) {
        return reply.status(400).send({
          error: 'Collection name is required',
          code: 'INVALID_COLLECTION_NAME',
        });
      }

      return await withTenant(auth.orgId, async (tx) => {
        // Names clash only with what the caller can see: shared collections, and their own private ones.
        const duplicate = await tx.collection.findFirst({
          where: {
            orgId: auth.orgId,
            name: { equals: name, mode: 'insensitive' },
            OR: [{ isPrivate: false }, { isPrivate: true, ownerId: auth.userId }],
          },
          select: { id: true, name: true, type: true, isPrivate: true },
        });
        if (duplicate) {
          return reply.status(409).send({
            error: 'A collection with this name already exists',
            code: 'COLLECTION_NAME_TAKEN',
            collection: duplicate,
          });
        }

        const created = await tx.collection.create({
          data: {
            orgId: auth.orgId,
            ownerId: auth.userId,
            name,
            type: 'curated',
            isPrivate,
            description: body.description?.trim() || null,
          },
          select: {
            id: true,
            name: true,
            type: true,
            isPrivate: true,
            description: true,
            ownerId: true,
          },
        });
        return reply.status(201).send(created);
      });
    },
  );

  // 2. GET /api/canva/v1/collections
  app.get(
    '/collections',
    {
      schema: {
        description: 'List collections and graphic bundles for Canva',
        tags: ['Canva API'],
        querystring: {
          type: 'object',
          properties: {
            type: { type: 'string' },
          },
        },
      },
    },
    async (request) => {
      const auth = request.auth!;
      const query = request.query as { type?: string };

      return await withTenant(auth.orgId, async (tx) => {
        const defaultPrivateCollection = await ensurePrivateDefaultCollection(
          tx,
          auth.orgId,
          auth.userId,
        );

        const where: Record<string, unknown> = {
          orgId: auth.orgId,
          OR: [
            { isPrivate: false },
            { isPrivate: true, ownerId: auth.userId },
            { id: defaultPrivateCollection.id },
          ],
        };
        if (query.type && query.type !== 'all') {
          where.type = query.type;
        }

        const includePersonal = !query.type || query.type === 'all' || query.type === 'personal';

        const [collections, personalGroups] = await Promise.all([
          tx.collection.findMany({
            where,
            include: {
              _count: { select: { assets: true } },
            },
          }),
          includePersonal
            ? tx.personalGroup.findMany({
                where: { userId: auth.userId },
                include: {
                  _count: { select: { assets: true } },
                },
              })
            : Promise.resolve([]),
        ]);

        const baseUrl = `${request.protocol}://${request.hostname}`;

        const mappedCollections = collections
          .map((c) => {
            const isDefault = c.id === defaultPrivateCollection.id;
            return {
              id: c.id,
              name: c.name,
              type: c.type,
              isPrivate: c.isPrivate || c.type === 'personal',
              isDefault,
              assetCount: c._count.assets,
              coverThumbnailUrl: `${baseUrl}/api/canva/v1/collections/${c.id}/cover`,
            };
          })
          .sort((a, b) => Number(b.isDefault) - Number(a.isDefault));

        return {
          collections: [
            ...mappedCollections,
            ...personalGroups.map((pg) => ({
              id: pg.id,
              name: pg.name,
              type: 'personal',
              isPrivate: true,
              isDefault: false,
              assetCount: pg._count.assets,
              coverThumbnailUrl: `${baseUrl}/api/canva/v1/collections/${pg.id}/cover`,
            })),
          ],
        };
      });
    },
  );

  // 3. GET /api/canva/v1/assets
  app.get(
    '/assets',
    {
      schema: {
        description: 'Browse and search assets in Canva sidebar media grid',
        tags: ['Canva API'],
        querystring: {
          type: 'object',
          properties: {
            search: { type: 'string' },
            kind: { type: 'string' },
            format: { type: 'string' },
            collectionId: { type: 'string' },
            brandKitOnly: { type: 'boolean' },
            page: { type: 'integer', default: 1 },
            limit: { type: 'integer', default: 20 },
          },
        },
      },
    },
    async (request) => {
      const auth = request.auth!;
      const q = request.query as {
        search?: string;
        kind?: string;
        format?: string;
        collectionId?: string;
        brandKitOnly?: boolean | string;
        page?: number;
        limit?: number;
      };

      const page = Math.max(1, Number(q.page) || 1);
      const limit = Math.min(50, Math.max(1, Number(q.limit) || 20));
      const skip = (page - 1) * limit;

      return await withTenant(auth.orgId, async (tx) => {
        const andClauses: Record<string, unknown>[] = [
          {
            OR: [{ isPersonal: false }, { isPersonal: true, uploaderId: auth.userId }],
          },
        ];

        if (q.search) {
          andClauses.push({
            OR: [
              { title: { contains: q.search, mode: 'insensitive' } },
              { description: { contains: q.search, mode: 'insensitive' } },
              { tags: { has: q.search.toLowerCase() } },
            ],
          });
        }

        if (q.collectionId) {
          andClauses.push({
            OR: [
              { collections: { some: { collectionId: q.collectionId } } },
              { personalGroupId: q.collectionId },
            ],
          });
        }

        const where: Record<string, unknown> = {
          orgId: auth.orgId,
          status: 'published',
          AND: andClauses,
        };

        if (q.kind) where.kind = q.kind;
        if (q.format) where.format = q.format;
        if (q.brandKitOnly === true || q.brandKitOnly === 'true') where.isBrandAsset = true;

        const [items, totalItems] = await Promise.all([
          tx.asset.findMany({
            where,
            skip,
            take: limit,
            orderBy: { createdAt: 'desc' },
            include: {
              uploader: { select: { email: true, name: true } },
              personalGroup: { select: { id: true, name: true } },
              collections: {
                ...(q.collectionId ? { where: { collectionId: q.collectionId } } : {}),
                include: {
                  collection: { select: { id: true, name: true, isPrivate: true } },
                },
                take: 1,
              },
            },
          }),
          tx.asset.count({ where }),
        ]);

        const itemNumbers = await resolveCollectionItemNumbers(tx, items);
        const baseUrl = `${request.protocol}://${request.hostname}`;

        return {
          items: items.map((a) =>
            formatCanvaAssetSummary(a, baseUrl, itemNumbers.get(a.id) ?? null),
          ),
          pagination: {
            page,
            limit,
            totalItems,
            totalPages: Math.ceil(totalItems / limit) || 1,
          },
        };
      });
    },
  );

  // 3a. GET /api/canva/v1/assets/tags
  app.get(
    '/assets/tags',
    {
      schema: {
        description: 'List distinct normalized tags across accessible Canva assets',
        tags: ['Canva API'],
      },
    },
    async (request) => {
      const auth = request.auth!;
      return await withTenant(auth.orgId, async (tx) => {
        const rows = await tx.asset.findMany({
          where: {
            orgId: auth.orgId,
            status: 'published',
            OR: [{ isPersonal: false }, { isPersonal: true, uploaderId: auth.userId }],
          },
          select: { tags: true },
        });

        const counts = new Map<string, number>();
        for (const row of rows) {
          for (const tag of normalizeTags(row.tags)) {
            counts.set(tag, (counts.get(tag) ?? 0) + 1);
          }
        }

        const tags = Array.from(counts.keys()).sort((a, b) => a.localeCompare(b));
        return {
          tags,
          items: tags.map((tag) => ({ tag, count: counts.get(tag) ?? 0 })),
        };
      });
    },
  );

  // 3b. GET /api/canva/v1/assets/:id
  app.get(
    '/assets/:id',
    {
      schema: {
        description:
          'Get full Canva asset details including creator, tags, dimensions, size, and collection item number',
        tags: ['Canva API'],
        params: {
          type: 'object',
          properties: { id: { type: 'string' } },
          required: ['id'],
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };
      if (!UUID_RE.test(id)) {
        return reply.status(400).send({ error: 'Invalid asset id', code: 'INVALID_INPUT' });
      }

      return await withTenant(auth.orgId, async (tx) => {
        const asset = await tx.asset.findUnique({
          where: { id },
          include: {
            uploader: { select: { email: true, name: true } },
            personalGroup: { select: { id: true, name: true } },
            collections: {
              include: {
                collection: { select: { id: true, name: true, isPrivate: true } },
              },
              take: 1,
            },
          },
        });

        if (!asset || (asset.isPersonal && asset.uploaderId !== auth.userId)) {
          return reply.status(404).send({ error: 'Asset not found', code: 'NOT_FOUND' });
        }

        const itemNumbers = await resolveCollectionItemNumbers(tx, [asset]);
        const baseUrl = `${request.protocol}://${request.hostname}`;
        return formatCanvaAssetSummary(asset, baseUrl, itemNumbers.get(asset.id) ?? null);
      });
    },
  );

  // 3b. POST /api/canva/v1/assets (Export Canva design into Valopankki)
  app.post(
    '/assets',
    {
      preHandler: [requireAuth('all', 'uploader')],
      schema: {
        description:
          'Export a Canva design (image or video) into a Valopankki repository and collection',
        tags: ['Canva API'],
        body: {
          type: 'object',
          required: ['title', 'fileUrl'],
          properties: {
            title: { type: 'string', minLength: 1 },
            description: { type: 'string' },
            fileUrl: { type: 'string', minLength: 1 },
            mediaType: { type: 'string', enum: ['image', 'video'], default: 'image' },
            canvaDesignId: { type: 'string' },
            collectionId: { type: 'string' },
            isPrivate: { type: 'boolean', default: false },
            usageChannels: { type: 'array', items: { type: 'string' } },
            designerName: { type: 'string' },
            creatorEmail: { type: 'string' },
            creator: { type: 'string' },
            tags: { type: 'array', items: { type: 'string' } },
            usesPhotos: { type: 'boolean', default: false },
            photographerName: { type: 'string' },
            usedAssetIds: { type: 'array', items: { type: 'string' } },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const body = request.body as {
        title: string;
        description?: string;
        fileUrl: string;
        mediaType?: 'image' | 'video';
        canvaDesignId?: string;
        collectionId?: string;
        isPrivate?: boolean;
        usageChannels?: string[];
        designerName?: string;
        creatorEmail?: string;
        creator?: string;
        tags?: string[];
        usesPhotos?: boolean;
        photographerName?: string;
        usedAssetIds?: string[];
      };

      const title = body.title?.trim();
      if (!title) {
        return reply.status(400).send({ error: 'title is required', code: 'INVALID_INPUT' });
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(body.fileUrl);
      } catch {
        return reply.status(400).send({ error: 'Invalid fileUrl', code: 'INVALID_URL' });
      }
      if (parsedUrl.protocol !== 'https:') {
        return reply.status(400).send({ error: 'fileUrl must use HTTPS', code: 'INVALID_URL' });
      }

      const downloadRes = await fetch(body.fileUrl);
      if (!downloadRes.ok) {
        return reply.status(502).send({
          error: `Failed to download file from fileUrl (${downloadRes.status})`,
          code: 'EXPORT_DOWNLOAD_FAILED',
        });
      }

      const buffer = Buffer.from(await downloadRes.arrayBuffer());
      const rawContentType = ((downloadRes.headers.get('content-type') || '').split(';')[0] ?? '')
        .trim()
        .toLowerCase();

      const mimeToFormat: Record<
        string,
        { format: 'png' | 'jpeg' | 'webp' | 'mp4'; mimeType: string }
      > = {
        'image/png': { format: 'png', mimeType: 'image/png' },
        'image/jpeg': { format: 'jpeg', mimeType: 'image/jpeg' },
        'image/jpg': { format: 'jpeg', mimeType: 'image/jpeg' },
        'image/webp': { format: 'webp', mimeType: 'image/webp' },
        'video/mp4': { format: 'mp4', mimeType: 'video/mp4' },
      };

      let resolved = mimeToFormat[rawContentType];
      if (!resolved) {
        const lowerPath = parsedUrl.pathname.toLowerCase();
        if (body.mediaType === 'video' || lowerPath.endsWith('.mp4')) {
          resolved = { format: 'mp4', mimeType: 'video/mp4' };
        } else if (lowerPath.endsWith('.jpg') || lowerPath.endsWith('.jpeg')) {
          resolved = { format: 'jpeg', mimeType: 'image/jpeg' };
        } else if (lowerPath.endsWith('.webp')) {
          resolved = { format: 'webp', mimeType: 'image/webp' };
        } else {
          resolved = { format: 'png', mimeType: 'image/png' };
        }
      }

      const requestedCollectionId = body.collectionId?.trim();
      if (requestedCollectionId && !UUID_RE.test(requestedCollectionId)) {
        return reply.status(400).send({
          error: 'Invalid collectionId',
          code: 'INVALID_COLLECTION_ID',
        });
      }

      const assetId = randomUUID();
      const fileName = `${assetId}.${resolved.format}`;
      const s3OriginalKey = buildOriginalKey(auth.orgId, assetId, fileName);

      await putObject(s3OriginalKey, buffer, resolved.mimeType);

      const usedAssetIds = Array.isArray(body.usedAssetIds)
        ? body.usedAssetIds.filter(Boolean)
        : [];
      const usageChannels = Array.isArray(body.usageChannels)
        ? body.usageChannels.filter(Boolean)
        : [];
      const tags = normalizeTags(body.tags);
      const description = body.description?.trim() || null;
      const creatorEmail = body.creatorEmail?.trim() || body.creator?.trim() || auth.email || null;
      const usesPhotos = Boolean(body.usesPhotos);
      const kind = body.mediaType === 'video' ? 'video' : 'graphic';
      const exportTimestamp = new Date();

      return await withTenant(auth.orgId, async (tx) => {
        let matchedCollection: { id: string; name: string; isPrivate: boolean } | null = null;
        let matchedPersonalGroup: { id: string; name: string } | null = null;

        if (requestedCollectionId) {
          matchedCollection = await tx.collection.findFirst({
            where: {
              id: requestedCollectionId,
              orgId: auth.orgId,
              OR: [{ isPrivate: false }, { isPrivate: true, ownerId: auth.userId }],
            },
            select: { id: true, name: true, isPrivate: true },
          });
          if (!matchedCollection) {
            matchedPersonalGroup = await tx.personalGroup.findFirst({
              where: { id: requestedCollectionId, userId: auth.userId },
              select: { id: true, name: true },
            });
          }
          if (!matchedCollection && !matchedPersonalGroup) {
            return reply.status(404).send({
              error: 'Collection not found or access denied',
              code: 'COLLECTION_NOT_FOUND',
            });
          }
        } else {
          const defaultPrivateCollection = await ensurePrivateDefaultCollection(
            tx,
            auth.orgId,
            auth.userId,
          );
          matchedCollection = {
            id: defaultPrivateCollection.id,
            name: defaultPrivateCollection.name,
            isPrivate: defaultPrivateCollection.isPrivate,
          };
        }

        const isPersonal =
          Boolean(body.isPrivate) ||
          Boolean(matchedPersonalGroup) ||
          Boolean(matchedCollection?.isPrivate);

        const asset = await tx.asset.create({
          data: {
            id: assetId,
            orgId: auth.orgId,
            uploaderId: auth.userId,
            personalGroupId: matchedPersonalGroup?.id ?? null,
            title,
            description,
            kind,
            format: resolved.format,
            mimeType: resolved.mimeType,
            s3OriginalKey,
            fileName,
            fileSizeBytes: BigInt(buffer.length),
            status: 'published',
            isPersonal,
            canvaDesignId: body.canvaDesignId ?? null,
            designerName: body.designerName ?? null,
            creatorEmail,
            usesPhotos,
            photographer: usesPhotos ? (body.photographerName ?? null) : null,
            usageChannels,
            tags,
            sourceAssetIds: usedAssetIds,
            createdAt: exportTimestamp,
          },
          include: {
            uploader: { select: { email: true, name: true } },
            personalGroup: { select: { id: true, name: true } },
            collections: {
              include: {
                collection: { select: { id: true, name: true, isPrivate: true } },
              },
              take: 1,
            },
          },
        });

        if (matchedCollection) {
          const colLink = await tx.collectionAsset.create({
            data: {
              collectionId: matchedCollection.id,
              assetId: asset.id,
            },
          });
          asset.collections = [{ ...colLink, collection: matchedCollection }];
        }

        if (usedAssetIds.length > 0) {
          const validSources = await tx.asset.findMany({
            where: { id: { in: usedAssetIds }, orgId: auth.orgId },
            select: { id: true },
          });
          if (validSources.length > 0) {
            await tx.assetUsageLog.createMany({
              data: validSources.map((src) => ({
                orgId: auth.orgId,
                assetId: src.id,
                userId: auth.userId,
                channel: 'canva',
                canvaDesignId: body.canvaDesignId ?? null,
                canvaDesignTitle: title,
                clientIp: request.ip,
                userAgent: request.headers['user-agent'] || null,
              })),
            });
          }
        }

        const itemNumbers = await resolveCollectionItemNumbers(tx, [asset]);
        const baseUrl = `${request.protocol}://${request.hostname}`;
        return reply
          .status(201)
          .send(formatCanvaAssetSummary(asset, baseUrl, itemNumbers.get(asset.id) ?? null));
      });
    },
  );

  // 4. GET /api/canva/v1/assets/:id/thumbnail
  app.get(
    '/assets/:id/thumbnail',
    {
      schema: {
        description: 'Cached fast thumbnail for Canva media grid (320px)',
        tags: ['Canva API'],
        params: {
          type: 'object',
          properties: { id: { type: 'string' } },
          required: ['id'],
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };

      return await withTenant(auth.orgId, async (tx) => {
        const variant = await tx.assetVariant.findFirst({
          where: { assetId: id, variantType: 'thumb_320' },
        });

        const key = variant?.s3Key || (await tx.asset.findUnique({ where: { id } }))?.s3OriginalKey;
        if (!key) {
          return reply.status(404).send({ error: 'Thumbnail not found', code: 'NOT_FOUND' });
        }

        const { buffer, contentType } = await getObjectBuffer(key);

        reply
          .header('Content-Type', contentType || 'image/webp')
          .header('Cache-Control', 'public, max-age=86400, stale-while-revalidate=604800')
          .send(buffer);
      });
    },
  );

  // 5. POST /api/canva/v1/assets/:id/use (Insert & Record Usage)
  app.post(
    '/assets/:id/use',
    {
      preHandler: [requireAuth('all', 'user')],
      schema: {
        description: 'Records asset usage in Canva and returns download URL for insertion',
        tags: ['Canva API'],
        params: {
          type: 'object',
          properties: { id: { type: 'string' } },
          required: ['id'],
        },
        body: {
          type: 'object',
          properties: {
            canvaDesignId: { type: 'string' },
            canvaDesignTitle: { type: 'string' },
            channel: { type: 'string', default: 'canva' },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };
      const body = (request.body || {}) as {
        canvaDesignId?: string;
        canvaDesignTitle?: string;
        channel?: string;
      };

      return await withTenant(auth.orgId, async (tx) => {
        const asset = await tx.asset.findUnique({
          where: { id },
        });

        if (!asset || asset.status === 'withdrawn') {
          return reply
            .status(404)
            .send({ error: 'Asset not found or withdrawn', code: 'ASSET_NOT_FOUND' });
        }

        // 1. Record immutable usage log
        const channel = body.channel || 'canva';
        const canvaDesignId = body.canvaDesignId || asset.canvaDesignId || null;
        const canvaDesignTitle = body.canvaDesignTitle || null;

        const log = await tx.assetUsageLog.create({
          data: {
            orgId: auth.orgId,
            assetId: asset.id,
            userId: auth.userId,
            channel,
            canvaDesignId,
            canvaDesignTitle,
            clientIp: request.ip,
            userAgent: request.headers['user-agent'] || null,
          },
        });

        // Propagate usage to embedded source assets
        if (asset.sourceAssetIds && asset.sourceAssetIds.length > 0) {
          const validSources = await tx.asset.findMany({
            where: { id: { in: asset.sourceAssetIds }, orgId: auth.orgId },
            select: { id: true },
          });
          if (validSources.length > 0) {
            await tx.assetUsageLog.createMany({
              data: validSources.map((src) => ({
                orgId: auth.orgId,
                assetId: src.id,
                userId: auth.userId,
                channel,
                canvaDesignId,
                canvaDesignTitle: canvaDesignTitle || asset.title,
                clientIp: request.ip,
                userAgent: request.headers['user-agent'] || null,
              })),
            });
          }
        }

        // 2. Generate presigned download URL for Canva to fetch original master
        const downloadUrl = await getPresignedDownloadUrl(asset.s3OriginalKey, 900);

        dispatchNotification(auth.orgId, 'asset.used', {
          asset: {
            id: asset.id,
            title: asset.title,
            format: asset.format,
            kind: asset.kind,
          },
          context: {
            channel: body.channel || 'canva',
            userId: auth.userId,
            clientIp: request.ip,
            ...(body.canvaDesignId ? { canvaDesignId: body.canvaDesignId } : {}),
            ...(body.canvaDesignTitle ? { canvaDesignTitle: body.canvaDesignTitle } : {}),
          },
        }).catch(() => {});

        return {
          usageId: log.id,
          asset: {
            id: asset.id,
            title: asset.title,
            format: asset.format,
            mimeType: asset.mimeType,
            width: asset.width,
            height: asset.height,
            downloadUrl,
          },
          recordedAt: log.timestamp.toISOString(),
        };
      });
    },
  );

  // 6. POST /api/canva/v1/assets/check-usage (Downstream consent & channel check)
  app.post(
    '/assets/check-usage',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description:
          'Check consent status, transitive source asset consent, and channel permissions for assets',
        tags: ['Canva API'],
        body: {
          type: 'object',
          required: ['assetIds'],
          properties: {
            assetIds: { type: 'array', items: { type: 'string' } },
            intendedUsage: { type: 'string' },
            exportTarget: { type: 'string' },
            canvaDesignId: { type: 'string' },
          },
        },
        response: {
          200: {
            type: 'object',
            properties: {
              allowed: { type: 'boolean' },
              downstreamStop: { type: 'boolean' },
              intendedUsage: { type: 'string' },
              checkedAt: { type: 'string' },
              results: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    assetId: { type: 'string' },
                    title: { type: 'string' },
                    allowed: { type: 'boolean' },
                    consentWithdrawn: { type: 'boolean' },
                    code: {
                      type: 'string',
                      enum: [
                        'OK',
                        'CONSENT_WITHDRAWN',
                        'DOWNSTREAM_CONSENT_WITHDRAWN',
                        'CHANNEL_NOT_ALLOWED',
                        'NOT_FOUND',
                      ],
                    },
                    reason: { type: 'string' },
                    blockedBySourceIds: { type: 'array', items: { type: 'string' } },
                  },
                },
              },
            },
          },
        },
      },
    },
    async (request) => {
      const auth = request.auth!;
      const body = (request.body || {}) as {
        assetIds?: string[];
        intendedUsage?: string;
        exportTarget?: string;
        canvaDesignId?: string;
      };

      const requestedIds = Array.isArray(body.assetIds) ? body.assetIds : [];
      const intendedUsage = (body.intendedUsage || body.exportTarget || '').trim();

      return await withTenant(auth.orgId, async (tx) => {
        type CheckedAsset = {
          id: string;
          title: string;
          status: string;
          deletedAt: Date | null;
          usageChannels: string[];
          sourceAssetIds: string[];
        };

        const assetMap = new Map<string, CheckedAsset>();
        const fetchedIds = new Set<string>();
        let frontier = Array.from(new Set(requestedIds.filter((id) => UUID_RE.test(id))));

        while (frontier.length > 0) {
          const batch = frontier.filter((id) => !fetchedIds.has(id));
          if (batch.length === 0) break;
          for (const id of batch) fetchedIds.add(id);

          const rows = await tx.asset.findMany({
            where: { id: { in: batch }, orgId: auth.orgId },
            select: {
              id: true,
              title: true,
              status: true,
              deletedAt: true,
              usageChannels: true,
              sourceAssetIds: true,
            },
          });

          const nextFrontier: string[] = [];
          for (const row of rows) {
            assetMap.set(row.id, row);
            for (const srcId of row.sourceAssetIds ?? []) {
              if (UUID_RE.test(srcId) && !fetchedIds.has(srcId)) {
                nextFrontier.push(srcId);
              }
            }
          }
          frontier = Array.from(new Set(nextFrontier));
        }

        const results = requestedIds.map((assetId) => {
          const asset = assetMap.get(assetId);
          if (!asset) {
            return {
              assetId,
              title: '',
              allowed: false,
              consentWithdrawn: false,
              code: 'NOT_FOUND' as const,
              reason: 'Asset not found',
            };
          }

          if (isAssetUnavailable(asset)) {
            return {
              assetId: asset.id,
              title: asset.title,
              allowed: false,
              consentWithdrawn: true,
              code: 'CONSENT_WITHDRAWN' as const,
              reason: 'Consent withdrawn or asset unavailable',
            };
          }

          const visited = new Set<string>([asset.id]);
          const queue = [...(asset.sourceAssetIds ?? [])];
          const blockedBySourceIds: string[] = [];

          while (queue.length > 0) {
            const srcId = queue.shift()!;
            if (visited.has(srcId)) continue;
            visited.add(srcId);

            const src = assetMap.get(srcId);
            if (!src) continue;

            if (isAssetUnavailable(src)) {
              blockedBySourceIds.push(src.id);
            }

            for (const nextId of src.sourceAssetIds ?? []) {
              if (!visited.has(nextId)) {
                queue.push(nextId);
              }
            }
          }

          if (blockedBySourceIds.length > 0) {
            return {
              assetId: asset.id,
              title: asset.title,
              allowed: false,
              consentWithdrawn: true,
              code: 'DOWNSTREAM_CONSENT_WITHDRAWN' as const,
              reason: 'Downstream stop: embedded source asset consent withdrawn',
              blockedBySourceIds,
            };
          }

          if (intendedUsage && !isChannelAllowed(asset.usageChannels ?? [], intendedUsage)) {
            return {
              assetId: asset.id,
              title: asset.title,
              allowed: false,
              consentWithdrawn: false,
              code: 'CHANNEL_NOT_ALLOWED' as const,
              reason: 'Intended usage not permitted for this asset',
            };
          }

          return {
            assetId: asset.id,
            title: asset.title,
            allowed: true,
            consentWithdrawn: false,
            code: 'OK' as const,
            reason: 'Asset is cleared for use',
          };
        });

        const allowed = results.every((r) => r.allowed);
        const downstreamStop = results.some((r) => r.consentWithdrawn);

        return {
          allowed,
          downstreamStop,
          intendedUsage,
          checkedAt: new Date().toISOString(),
          results,
        };
      });
    },
  );

  // 8. POST /api/canva/v1/audit/export (Record Downstream Export Audit)
  app.post(
    '/audit/export',
    {
      preHandler: [requireAuth('all', 'user')],
      schema: {
        description: 'Records downstream export audit for Valopankki assets used in a Canva design',
        tags: ['Canva API'],
        body: {
          type: 'object',
          properties: {
            canvaDesignId: { type: 'string' },
            canvaDesignTitle: { type: 'string' },
            channel: { type: 'string', default: 'canva' },
            exportTarget: { type: 'string' },
            assetIds: { type: 'array', items: { type: 'string' } },
            exportedAt: { type: 'string' },
          },
        },
      },
    },
    async (request) => {
      const auth = request.auth!;
      const body = (request.body || {}) as {
        canvaDesignId?: string;
        canvaDesignTitle?: string;
        channel?: string;
        exportTarget?: string;
        assetIds?: string[];
        exportedAt?: string;
      };

      const requestedIds = Array.isArray(body.assetIds)
        ? [...new Set(body.assetIds.filter((id) => typeof id === 'string' && id.trim().length > 0))]
        : [];
      const channel = body.exportTarget || body.channel || 'canva';

      return await withTenant(auth.orgId, async (tx) => {
        if (requestedIds.length === 0) {
          return {
            ok: true,
            recorded: 0,
            channel,
            canvaDesignId: body.canvaDesignId || null,
            exportedAt: body.exportedAt || new Date().toISOString(),
          };
        }

        const validAssets = await tx.asset.findMany({
          where: { id: { in: requestedIds }, orgId: auth.orgId, status: { not: 'withdrawn' } },
          select: { id: true },
        });

        if (validAssets.length > 0) {
          await tx.assetUsageLog.createMany({
            data: validAssets.map((asset) => ({
              orgId: auth.orgId,
              assetId: asset.id,
              userId: auth.userId,
              channel,
              canvaDesignId: body.canvaDesignId || null,
              canvaDesignTitle: body.canvaDesignTitle || null,
              clientIp: request.ip,
              userAgent: request.headers['user-agent'] || null,
            })),
          });
        }

        return {
          ok: true,
          recorded: validAssets.length,
          channel,
          canvaDesignId: body.canvaDesignId || null,
          exportedAt: body.exportedAt || new Date().toISOString(),
        };
      });
    },
  );
};
