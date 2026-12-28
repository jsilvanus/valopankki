import { Prisma, type BrandKit } from '@prisma/client';
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import {
  type ServerNotification,
  type ServerRequest,
  type CallToolResult,
} from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { withTenant } from '../db.js';
import { detectAssetFormat, buildOriginalKey, putObject, deleteObject } from '../storage.js';
import { processAssetVariants } from '../variants.js';
import { dispatchNotification } from '../notifications/dispatcher.js';
import type { RightsLevel } from '../auth.js';
import {
  McpAppError,
  assertNoMarkers,
  assetTextView,
  maskPersonalText,
  personReference,
  safeErrorMessage,
} from './personal.js';

type Extra = RequestHandlerExtra<ServerRequest, ServerNotification>;

export const RIGHTS_LEVEL_RANK: Record<RightsLevel, number> = {
  viewer: 1,
  user: 2,
  uploader: 3,
  editor: 4,
  admin: 5,
};

export interface ValopankkiMcpOptions {
  publicUrl: string;
  orgId: string;
  userId: string;
  parishSlug: string;
  rightsLevel: RightsLevel;
  /** Server secret for person references. Defaults to RESOURCE_SPACE_CREDENTIAL_KEY. */
  personReferenceSecret?: string;
}

interface Caller {
  orgId: string;
  userId: string;
  rightsLevel: RightsLevel;
}

function result(value: unknown): CallToolResult {
  return {
    content: [
      {
        type: 'text',
        text: typeof value === 'string' ? value : JSON.stringify(value, null, 2),
      },
    ],
  };
}

function errorResult(message: string): CallToolResult {
  return {
    content: [{ type: 'text', text: message }],
    isError: true,
  };
}

function callerFrom(extra: Extra | undefined, options: ValopankkiMcpOptions): Caller {
  const auth = extra?.authInfo;
  return {
    orgId: (auth?.extra?.orgId as string) || options.orgId,
    userId: (auth?.extra?.userId as string) || options.userId,
    rightsLevel: (auth?.extra?.rightsLevel as RightsLevel) || options.rightsLevel,
  };
}

function checkToolAuth(
  extra: Extra,
  requiredLevel: RightsLevel,
  options: ValopankkiMcpOptions,
): { ok: true; caller: Caller } | { error: CallToolResult } {
  const caller = callerFrom(extra, options);

  const reqRank = RIGHTS_LEVEL_RANK[requiredLevel] || 1;
  const callerRank = RIGHTS_LEVEL_RANK[caller.rightsLevel] || 1;

  if (callerRank < reqRank) {
    return {
      error: errorResult(
        `Insufficient permissions: tool requires '${requiredLevel}' rights, but caller has '${caller.rightsLevel}'.`,
      ),
    };
  }

  return { ok: true, caller };
}

/** Assets a caller may read: published, and not another person's own pictures. */
function readableAssetWhere(caller: Caller): Prisma.AssetWhereInput {
  return { status: 'published', ...ownableAssetWhere(caller) };
}

/** Assets a caller may change: not another person's own pictures. */
function ownableAssetWhere(caller: Caller): Prisma.AssetWhereInput {
  return {
    OR: [{ isPersonal: false }, { isPersonal: true, uploaderId: caller.userId }],
  };
}

function downloadStartUrl(publicUrl: string, assetId: string, variant: string): string {
  // The purpose is free text and stays out of the address. The app checks sign-in at this address.
  return `${publicUrl}/api/v1/assets/${assetId}/download-start?variant=${encodeURIComponent(variant)}`;
}

function defaultBrandKit(parishSlug: string) {
  return {
    id: null,
    name: `${parishSlug.toUpperCase()} Brand Kit`,
    primaryColors: ['#0D2C54', '#F4B942', '#FFFFFF'],
    fonts: [
      { name: 'Otsikot', family: 'Playfair Display' },
      { name: 'Leipäteksti', family: 'Inter' },
    ],
    guidelines: 'Käytä virallisia seurakunnan värejä ja logoja.',
    updatedAt: null,
  };
}

/** Brand kit as the AI may see it: built from an allow-list, so a new column stays hidden. */
function brandKitView(kit: BrandKit | null, parishSlug: string) {
  if (!kit) return defaultBrandKit(parishSlug);
  return {
    id: kit.id,
    name: maskPersonalText(kit.name),
    primaryColors: kit.primaryColors,
    fonts: kit.fonts,
    guidelines: maskPersonalText(kit.guidelines),
    updatedAt: kit.updatedAt.toISOString(),
  };
}

function logoView(
  logo: { id: string; title: string; format: string; namesPerson: boolean },
  publicUrl: string,
) {
  return {
    id: logo.id,
    title: assetTextView({ ...logo, description: null, tags: [] }).title,
    format: logo.format,
    downloadUrl: downloadStartUrl(publicUrl, logo.id, 'thumb_320'),
  };
}

/** Run a read for a resource: the AI only sees the app's own messages. */
async function safeRead<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    throw new Error(safeErrorMessage(err));
  }
}

export function createValopankkiMcpServer(options: ValopankkiMcpOptions): McpServer {
  const { publicUrl, orgId, parishSlug, rightsLevel } = options;
  const userRank = RIGHTS_LEVEL_RANK[rightsLevel] || 1;
  const personSecret =
    options.personReferenceSecret ?? process.env.RESOURCE_SPACE_CREDENTIAL_KEY?.trim();

  const server = new McpServer(
    {
      name: 'valopankki-mcp',
      version: '0.1.0',
    },
    {
      capabilities: {
        resources: {
          subscribe: true,
          listChanged: true,
        },
      },
    },
  );

  // =========================================================================
  // RESOURCES
  // =========================================================================

  // 1. valopankki://brand-kit - Brand identity, colors, typography, logos
  server.resource(
    'brand_kit',
    'valopankki://brand-kit',
    {
      description:
        'Official parish brand kit including color palette, fonts, guidelines, and logos',
    },
    async (uri, extra) => {
      const caller = callerFrom(extra, options);
      const data = await safeRead(() =>
        withTenant(orgId, async (tx) => {
          const brandKit = await tx.brandKit.findFirst({ where: { orgId } });
          const logos = await tx.asset.findMany({
            where: { orgId, isBrandAsset: true, ...readableAssetWhere(caller) },
            take: 10,
          });
          return {
            brandKit: brandKitView(brandKit, parishSlug),
            logos: logos.map((l) => logoView(l, publicUrl)),
          };
        }),
      );

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify(data, null, 2),
          },
        ],
      };
    },
  );

  // 2. valopankki://collections - List accessible collections
  server.resource(
    'collections',
    'valopankki://collections',
    {
      description: 'List of media collections and asset counts in the parish library',
    },
    async (uri) => {
      const collections = await safeRead(() =>
        withTenant(orgId, async (tx) => {
          return tx.collection.findMany({
            where: { orgId },
            include: { _count: { select: { assets: true } } },
          });
        }),
      );

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify(
              collections.map((c) => ({
                id: c.id,
                name: maskPersonalText(c.name),
                type: c.type,
                description: maskPersonalText(c.description),
                assetCount: c._count.assets,
              })),
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  // 3. valopankki://assets/{asset_id} - Asset metadata & variants
  server.resource(
    'asset_detail',
    new ResourceTemplate('valopankki://assets/{asset_id}', { list: undefined }),
    {
      description:
        'Metadata, formats, dimensions, and available variant aspect ratios for an asset',
    },
    async (uri, variables, extra) => {
      const caller = callerFrom(extra, options);
      const assetId = String(variables.asset_id);
      const asset = await safeRead(() =>
        withTenant(orgId, async (tx) => {
          return tx.asset.findFirst({
            where: { id: assetId, ...readableAssetWhere(caller) },
            include: { variants: true },
          });
        }),
      );

      if (!asset) throw new Error('Asset not found');

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify(
              {
                id: asset.id,
                ...assetTextView(asset),
                format: asset.format,
                kind: asset.kind,
                dominantColors: asset.dominantColors,
                width: asset.width,
                height: asset.height,
                variants: asset.variants.map((v) => ({
                  type: v.variantType,
                  format: v.format,
                  width: v.width,
                  height: v.height,
                })),
              },
              null,
              2,
            ),
          },
        ],
      };
    },
  );

  // =========================================================================
  // TOOLS (RBAC MAPPED: viewer, uploader, editor, admin)
  // =========================================================================

  // 1. valopankki_search_assets [Requires: viewer]
  server.registerTool(
    'valopankki_search_assets',
    {
      description:
        '[Requires: viewer] Search and browse media library assets by keyword query, collection, file type, or tags. Note: viewer rights are for browsing previews only; using assets or downloading full masters requires user rights or higher.',
      inputSchema: {
        query: z.string().optional().describe('Keyword query matching title, description or tags'),
        collection_id: z.string().optional().describe('Filter by collection ID or name'),
        file_type: z
          .enum(['all', 'svg', 'png', 'photo', 'graphic'])
          .default('all')
          .optional()
          .describe('Filter by media format or kind'),
        tags: z.array(z.string()).optional().describe('Filter by tags'),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .default(20)
          .optional()
          .describe('Max items to return (1-100)'),
      },
    },
    async (args, extra) => {
      const auth = checkToolAuth(extra, 'viewer', options);
      if ('error' in auth) return auth.error;
      const { caller } = auth;

      try {
        const data = await withTenant(caller.orgId, async (tx) => {
          const where: Prisma.AssetWhereInput = {
            orgId: caller.orgId,
            ...readableAssetWhere(caller),
          };

          if (args.query || (args.tags && args.tags.length > 0)) {
            // Photos marked as naming a person are not matched by text or tags.
            where.namesPerson = false;
          }

          if (args.query) {
            where.AND = [
              {
                OR: [
                  { title: { contains: args.query, mode: 'insensitive' } },
                  { description: { contains: args.query, mode: 'insensitive' } },
                  { tags: { has: args.query.toLowerCase() } },
                ],
              },
            ];
          }

          if (args.file_type && args.file_type !== 'all') {
            if (args.file_type === 'svg' || args.file_type === 'png') {
              where.format = args.file_type;
            } else {
              where.kind = args.file_type;
            }
          }

          if (args.tags && args.tags.length > 0) {
            where.tags = { hasSome: args.tags.map((t) => t.toLowerCase()) };
          }

          if (args.collection_id) {
            where.collections = {
              some: {
                collection: {
                  OR: [
                    { id: args.collection_id },
                    { name: { contains: args.collection_id, mode: 'insensitive' } },
                  ],
                },
              },
            };
          }

          const items = await tx.asset.findMany({
            where,
            take: args.limit ?? 20,
            orderBy: { createdAt: 'desc' },
            include: { variants: true },
          });

          return items.map((a) => ({
            id: a.id,
            ...assetTextView(a),
            format: a.format,
            kind: a.kind,
            isBrandAsset: a.isBrandAsset,
            dominantColors: a.dominantColors,
            variants: a.variants.map((v) => ({
              type: v.variantType,
              format: v.format,
              width: v.width,
              height: v.height,
            })),
            thumbnailUrl: downloadStartUrl(publicUrl, a.id, 'thumb_320'),
          }));
        });

        return result({ items: data, count: data.length });
      } catch (err) {
        return errorResult(safeErrorMessage(err));
      }
    },
  );

  // 2. valopankki_get_brand_kit [Requires: viewer]
  server.registerTool(
    'valopankki_get_brand_kit',
    {
      description:
        '[Requires: viewer] Retrieve official parish brand kit including color hex codes, font typography, and official logos. (Browsing only for viewer).',
      inputSchema: {},
    },
    async (_args, extra) => {
      const auth = checkToolAuth(extra, 'viewer', options);
      if ('error' in auth) return auth.error;
      const { caller } = auth;

      try {
        const data = await withTenant(caller.orgId, async (tx) => {
          const brandKit = await tx.brandKit.findFirst({ where: { orgId: caller.orgId } });
          const logos = await tx.asset.findMany({
            where: {
              orgId: caller.orgId,
              isBrandAsset: true,
              ...readableAssetWhere(caller),
            },
            take: 10,
          });

          return {
            brandKit: brandKitView(brandKit, parishSlug),
            logos: logos.map((l) => logoView(l, publicUrl)),
          };
        });

        return result(data);
      } catch (err) {
        return errorResult(safeErrorMessage(err));
      }
    },
  );

  // 3. valopankki_get_asset_download_url [Requires: viewer/user]
  // MANDATORY: Automatically logs to AssetUsageLog. Viewer is restricted to smaller preview versions (thumb_320)
  server.registerTool(
    'valopankki_get_asset_download_url',
    {
      description:
        "[Requires: viewer/user] Return the app's tracked download address for an asset variant. The address needs the same sign-in as the app and records a usage log. Note: 'viewer' rights are for browsing only and restricted to smaller preview versions (thumb_320); 'user' rights or higher can download all sizes including original full-resolution master.",
      inputSchema: {
        asset_id: z.string().describe('Canonical UUID of the asset'),
        variant: z
          .enum([
            'original',
            'thumb_320',
            'preview_1080p',
            'landscape_16_9',
            'portrait_9_16',
            'square_1_1',
          ])
          .default('preview_1080p')
          .optional()
          .describe('Image variant size or crop ratio (default: preview_1080p)'),
        purpose: z
          .string()
          .optional()
          .describe('Context or reason for requesting the download URL'),
      },
    },
    async (args, extra) => {
      const auth = checkToolAuth(extra, 'viewer', options);
      if ('error' in auth) return auth.error;
      const { caller } = auth;

      const variantType = args.variant || 'preview_1080p';
      const callerRank = RIGHTS_LEVEL_RANK[caller.rightsLevel] || 1;

      // Restrict viewer to smaller px versions (thumb_320) only:
      if (callerRank < RIGHTS_LEVEL_RANK.user && variantType !== 'thumb_320') {
        return errorResult(
          `Restricted: 'viewer' rights are for browsing only and may only download smaller preview variants (thumb_320). Downloading '${variantType}' or original masters requires 'user' rights or higher.`,
        );
      }

      try {
        const data = await withTenant(caller.orgId, async (tx) => {
          const asset = await tx.asset.findFirst({
            where: { id: args.asset_id, ...readableAssetWhere(caller) },
            include: { variants: true },
          });

          if (!asset) throw new McpAppError('Asset not found');

          const matchedVariant =
            variantType === 'original'
              ? null
              : (asset.variants.find((item) => item.variantType === variantType) ?? null);
          const matchedFormat = matchedVariant?.format ?? asset.format;
          const matchedWidth = matchedVariant?.width ?? asset.width;
          const matchedHeight = matchedVariant?.height ?? asset.height;

          // MANDATORY USAGE LOG: Record download_url_issued
          const log = await tx.assetUsageLog.create({
            data: {
              orgId: caller.orgId,
              assetId: asset.id,
              userId: caller.userId,
              channel: 'mcp_download_url',
              canvaDesignTitle: args.purpose || `Download URL issued via MCP (${variantType})`,
            },
          });

          dispatchNotification(caller.orgId, 'asset.used', {
            asset: {
              id: asset.id,
              title: asset.title,
              format: asset.format,
              kind: asset.kind,
            },
            context: {
              channel: 'mcp_download_url',
              userId: caller.userId,
              canvaDesignTitle: args.purpose || `Download URL issued via MCP (${variantType})`,
            },
          }).catch(() => {});

          return {
            url: downloadStartUrl(publicUrl, asset.id, variantType),
            usageLogId: log.id,
            assetId: asset.id,
            assetTitle: assetTextView(asset).title,
            variant: variantType,
            format: matchedFormat,
            width: matchedWidth,
            height: matchedHeight,
          };
        });

        return result(data);
      } catch (err) {
        return errorResult(safeErrorMessage(err));
      }
    },
  );

  // 4. valopankki_use_asset [Requires: user]
  // Explicit AI insertion tool recording purpose and target platform (Requires user rights, not allowed for viewer)
  if (userRank >= RIGHTS_LEVEL_RANK.user) {
    server.registerTool(
      'valopankki_use_asset',
      {
        description:
          "[Requires: user] Request asset for insertion/publication in an AI workflow or creative design tool, logging explicit usage details. Returns the app's tracked download address, which needs the same sign-in. Requires 'user' rights or higher (not allowed for browsing-only viewer).",
        inputSchema: {
          asset_id: z.string().describe('Canonical UUID of the asset to use'),
          variant: z
            .enum([
              'original',
              'thumb_320',
              'preview_1080p',
              'landscape_16_9',
              'portrait_9_16',
              'square_1_1',
            ])
            .default('original')
            .optional()
            .describe('Variant requested (default: original master)'),
          agent_name: z.string().describe('Name or identifier of the AI agent calling this tool'),
          purpose: z.string().describe('Detailed context or design title where asset is used'),
          target_platform: z
            .string()
            .default('mcp-agent')
            .optional()
            .describe('Target platform (e.g. Canva, Instagram, Website, Print)'),
        },
      },
      async (args, extra) => {
        const auth = checkToolAuth(extra, 'user', options);
        if ('error' in auth) return auth.error;
        const { caller } = auth;

        try {
          assertNoMarkers(args.agent_name, args.purpose, args.target_platform);
          const variantType = args.variant || 'original';
          const designTitle = `[${args.agent_name} -> ${args.target_platform || 'mcp-agent'}] ${args.purpose}`;

          const data = await withTenant(caller.orgId, async (tx) => {
            const asset = await tx.asset.findFirst({
              where: { id: args.asset_id, ...readableAssetWhere(caller) },
              include: { variants: true },
            });

            if (!asset) throw new McpAppError('Asset not found or withdrawn');

            // Record immutable usage log
            const log = await tx.assetUsageLog.create({
              data: {
                orgId: caller.orgId,
                assetId: asset.id,
                userId: caller.userId,
                channel: 'mcp',
                canvaDesignTitle: designTitle,
              },
            });

            dispatchNotification(caller.orgId, 'asset.used', {
              asset: {
                id: asset.id,
                title: asset.title,
                format: asset.format,
                kind: asset.kind,
              },
              context: {
                channel: 'mcp',
                userId: caller.userId,
                canvaDesignTitle: designTitle,
              },
            }).catch(() => {});

            return {
              usageLogId: log.id,
              asset: {
                id: asset.id,
                title: assetTextView(asset).title,
                format: asset.format,
                variant: variantType,
                downloadUrl: downloadStartUrl(publicUrl, asset.id, variantType),
              },
              recordedAt: log.timestamp.toISOString(),
            };
          });

          return result(data);
        } catch (err) {
          return errorResult(safeErrorMessage(err));
        }
      },
    );
  }

  // 5. valopankki_list_recent_usage [Requires: viewer]
  server.registerTool(
    'valopankki_list_recent_usage',
    {
      description:
        '[Requires: viewer] Audit recent asset usage logs across Canva, MCP agents, and web downloads. Users appear as person references, and the free-text design context is not returned.',
      inputSchema: {
        asset_id: z.string().optional().describe('Optional filter by asset UUID'),
        limit: z
          .number()
          .int()
          .min(1)
          .max(100)
          .default(20)
          .optional()
          .describe('Number of records to return'),
      },
    },
    async (args, extra) => {
      const auth = checkToolAuth(extra, 'viewer', options);
      if ('error' in auth) return auth.error;
      const { caller } = auth;

      try {
        const data = await withTenant(caller.orgId, async (tx) => {
          const where: Prisma.AssetUsageLogWhereInput = {
            orgId: caller.orgId,
            asset: ownableAssetWhere(caller),
          };
          if (args.asset_id) where.assetId = args.asset_id;

          const logs = await tx.assetUsageLog.findMany({
            where,
            take: args.limit ?? 20,
            orderBy: { timestamp: 'desc' },
            include: {
              asset: {
                select: {
                  title: true,
                  format: true,
                  namesPerson: true,
                  description: true,
                  tags: true,
                },
              },
            },
          });

          return logs.map((l) => ({
            id: l.id,
            assetId: l.assetId,
            assetTitle: assetTextView(l.asset).title,
            format: l.asset.format,
            channel: l.channel,
            user: l.userId ? personReference(personSecret, parishSlug, l.userId) : null,
            timestamp: l.timestamp.toISOString(),
          }));
        });

        return result({ logs: data, count: data.length });
      } catch (err) {
        return errorResult(safeErrorMessage(err));
      }
    },
  );

  // 6. valopankki_upload_asset [Requires: uploader]
  if (userRank >= RIGHTS_LEVEL_RANK.uploader) {
    server.registerTool(
      'valopankki_upload_asset',
      {
        description:
          '[Requires: uploader] Upload a new SVG, PNG, or graphic asset into the media library. Runs Sharp multi-variant generation pipeline.',
        inputSchema: {
          title: z.string().min(1).describe('Asset title'),
          file_type: z.enum(['svg', 'png', 'photo', 'graphic']).describe('Media classification'),
          content_base64: z.string().min(1).describe('Base64-encoded binary content'),
          filename: z.string().min(1).describe('Original filename (e.g. logo.svg or banner.png)'),
          description: z
            .string()
            .optional()
            .describe('Asset description or prompt used to generate'),
          collection_id: z
            .string()
            .optional()
            .describe('Optional destination collection ID or name'),
          tags: z.array(z.string()).optional().describe('Tags to attach'),
          is_brand_asset: z
            .boolean()
            .default(false)
            .optional()
            .describe('Whether this is a core brand asset'),
          names_person: z
            .boolean()
            .optional()
            .describe(
              'Set when the photo shows a person: the AI then sees no title, description or tags of it',
            ),
        },
      },
      async (args, extra) => {
        const auth = checkToolAuth(extra, 'uploader', options);
        if ('error' in auth) return auth.error;
        const { caller } = auth;

        try {
          assertNoMarkers(args.title, args.description, ...(args.tags || []));
          const buffer = Buffer.from(args.content_base64, 'base64');
          const { format, mimeType } = detectAssetFormat(args.filename);
          const kind = args.file_type || (format === 'svg' ? 'logo' : 'graphic');
          const tags = (args.tags || []).map((t) => t.trim().toLowerCase());

          // 1. Create asset and upload master in first committed transaction
          const asset = await withTenant(caller.orgId, async (tx) => {
            const newAsset = await tx.asset.create({
              data: {
                orgId: caller.orgId,
                uploaderId: caller.userId,
                title: args.title,
                description: args.description || null,
                format,
                kind,
                mimeType,
                fileName: args.filename,
                fileSizeBytes: BigInt(buffer.length),
                s3OriginalKey: '',
                isBrandAsset: args.is_brand_asset ?? false,
                namesPerson: args.names_person ?? false,
                tags,
                status: 'published',
              },
            });

            const originalKey = buildOriginalKey(caller.orgId, newAsset.id, args.filename);
            await putObject(originalKey, buffer, mimeType);

            await tx.asset.update({
              where: { id: newAsset.id },
              data: { s3OriginalKey: originalKey },
            });

            // If collection ID or name provided, link asset
            if (args.collection_id) {
              const col = await tx.collection.findFirst({
                where: {
                  orgId: caller.orgId,
                  OR: [
                    { id: args.collection_id },
                    { name: { contains: args.collection_id, mode: 'insensitive' } },
                  ],
                },
              });
              if (col) {
                await tx.collectionAsset.create({
                  data: { collectionId: col.id, assetId: newAsset.id },
                });
              }
            }

            return newAsset;
          });

          // 2. Process variants via sharp (asset is now committed in DB)
          const variantResult = await processAssetVariants(caller.orgId, asset.id);

          dispatchNotification(caller.orgId, 'asset.created', {
            asset: {
              id: asset.id,
              title: asset.title,
              format: asset.format,
              kind: asset.kind,
              fileName: asset.fileName,
              tags: asset.tags,
            },
            context: {
              channel: 'mcp_upload',
              userId: caller.userId,
            },
          }).catch(() => {});

          // 3. Record upload log
          await withTenant(caller.orgId, async (tx) => {
            await tx.assetUsageLog.create({
              data: {
                orgId: caller.orgId,
                assetId: asset.id,
                userId: caller.userId,
                channel: 'mcp_upload',
                canvaDesignTitle: `Uploaded via MCP tool: ${args.title}`,
              },
            });
          });

          return result({
            assetId: asset.id,
            ...assetTextView(asset),
            format: asset.format,
            kind: asset.kind,
            variantsGenerated: variantResult.variantsCount,
            dominantColors: variantResult.dominantColors,
          });
        } catch (err) {
          return errorResult(safeErrorMessage(err));
        }
      },
    );
  }

  // 7. valopankki_tag_asset [Requires: editor]
  if (userRank >= RIGHTS_LEVEL_RANK.editor) {
    server.registerTool(
      'valopankki_tag_asset',
      {
        description: '[Requires: editor] Add or remove tags and update description on an asset.',
        inputSchema: {
          asset_id: z.string().describe('Canonical UUID of the asset to update'),
          add_tags: z.array(z.string()).optional().describe('Tags to append'),
          remove_tags: z.array(z.string()).optional().describe('Tags to remove'),
          description: z.string().optional().describe('Updated description'),
          names_person: z
            .boolean()
            .optional()
            .describe(
              'Set to true when the photo shows a person: the AI then sees no title, description or tags of it. Clearing is not possible here.',
            ),
        },
      },
      async (args, extra) => {
        const auth = checkToolAuth(extra, 'editor', options);
        if ('error' in auth) return auth.error;
        const { caller } = auth;

        try {
          assertNoMarkers(...(args.add_tags || []), args.description);

          const updated = await withTenant(caller.orgId, async (tx) => {
            const asset = await tx.asset.findFirst({
              where: { id: args.asset_id, ...ownableAssetWhere(caller) },
            });
            if (!asset) throw new McpAppError(`Asset not found: ${args.asset_id}`);

            let newTags = [...asset.tags];
            if (args.add_tags) {
              const toAdd = args.add_tags.map((t) => t.trim().toLowerCase());
              newTags = Array.from(new Set([...newTags, ...toAdd]));
            }
            if (args.remove_tags) {
              const toRemove = new Set(args.remove_tags.map((t) => t.trim().toLowerCase()));
              newTags = newTags.filter((t) => !toRemove.has(t));
            }

            const data: Record<string, unknown> = { tags: newTags };
            if (args.description !== undefined) {
              data.description = args.description;
            }
            if (args.names_person !== undefined) {
              // The AI may only set the mark. Clearing it is for a signed-in person in the web app.
              if (args.names_person === false) {
                throw new McpAppError(
                  'The names-a-person mark can only be set here. A signed-in person clears it in the Valopankki web app.',
                );
              }
              data.namesPerson = true;
            }

            return tx.asset.update({
              where: { id: asset.id },
              data,
            });
          });

          return result({ assetId: updated.id, ...assetTextView(updated) });
        } catch (err) {
          return errorResult(safeErrorMessage(err));
        }
      },
    );

    // 8. valopankki_update_brand_kit [Requires: editor]
    server.registerTool(
      'valopankki_update_brand_kit',
      {
        description:
          '[Requires: editor] Update parish brand kit colors, typography, or guidelines.',
        inputSchema: {
          primary_font: z.string().optional().describe('Primary body font'),
          heading_font: z.string().optional().describe('Heading font'),
          guidelines: z.string().optional().describe('Brand identity guidelines'),
          colors: z
            .array(
              z.object({
                name: z.string(),
                hex: z.string(),
                role: z.string(),
              }),
            )
            .optional()
            .describe('Color palette array'),
        },
      },
      async (args, extra) => {
        const auth = checkToolAuth(extra, 'editor', options);
        if ('error' in auth) return auth.error;
        const { caller } = auth;

        try {
          assertNoMarkers(
            args.guidelines,
            args.primary_font,
            args.heading_font,
            ...(args.colors || []).flatMap((c) => [c.name, c.role]),
          );

          const updated = await withTenant(caller.orgId, async (tx) => {
            const existing = await tx.brandKit.findFirst({ where: { orgId: caller.orgId } });
            const primaryColors = args.colors
              ? args.colors.map((c) => c.hex)
              : existing?.primaryColors || ['#0D2C54', '#F4B942'];
            const fonts = [
              { name: 'Otsikot', family: args.heading_font || 'Playfair Display' },
              { name: 'Leipäteksti', family: args.primary_font || 'Inter' },
            ];

            if (existing) {
              const data: Record<string, unknown> = {
                primaryColors,
                guidelines: args.guidelines ?? existing.guidelines,
              };
              if (args.primary_font || args.heading_font) {
                data.fonts = fonts;
              }

              return tx.brandKit.update({
                where: { id: existing.id },
                data: data as unknown as Prisma.BrandKitUpdateInput,
              });
            } else {
              return tx.brandKit.create({
                data: {
                  orgId: caller.orgId,
                  name: `${parishSlug.toUpperCase()} Brand Kit`,
                  primaryColors,
                  fonts,
                  guidelines: args.guidelines || null,
                },
              });
            }
          });

          return result(brandKitView(updated, parishSlug));
        } catch (err) {
          return errorResult(safeErrorMessage(err));
        }
      },
    );
  }

  // 9. valopankki_delete_asset [Requires: admin]
  if (userRank >= RIGHTS_LEVEL_RANK.admin) {
    server.registerTool(
      'valopankki_delete_asset',
      {
        description: '[Requires: admin] Permanently delete an asset and its rendered variants.',
        inputSchema: {
          asset_id: z.string().describe('Canonical UUID of the asset to delete'),
        },
      },
      async (args, extra) => {
        const auth = checkToolAuth(extra, 'admin', options);
        if ('error' in auth) return auth.error;
        const { caller } = auth;

        try {
          await withTenant(caller.orgId, async (tx) => {
            const asset = await tx.asset.findFirst({
              where: { id: args.asset_id, ...ownableAssetWhere(caller) },
              include: { variants: true },
            });

            if (!asset) throw new McpAppError(`Asset not found: ${args.asset_id}`);

            for (const v of asset.variants) {
              await deleteObject(v.s3Key).catch(() => {});
            }
            await deleteObject(asset.s3OriginalKey).catch(() => {});

            await tx.asset.delete({ where: { id: asset.id } });
          });

          return result({ success: true, deletedId: args.asset_id });
        } catch (err) {
          return errorResult(safeErrorMessage(err));
        }
      },
    );
  }

  return server;
}
