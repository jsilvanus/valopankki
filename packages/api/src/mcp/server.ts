import { Prisma } from '@prisma/client';
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { RequestHandlerExtra } from '@modelcontextprotocol/sdk/shared/protocol.js';
import {
  type ServerNotification,
  type ServerRequest,
  type CallToolResult,
} from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { withTenant } from '../db.js';
import {
  detectAssetFormat,
  buildOriginalKey,
  putObject,
  getPresignedDownloadUrl,
  deleteObject,
} from '../storage.js';
import { processAssetVariants } from '../variants.js';
import { dispatchNotification } from '../notifications/dispatcher.js';
import type { RightsLevel } from '../auth.js';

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

function checkToolAuth(
  extra: Extra,
  requiredLevel: RightsLevel,
  options: ValopankkiMcpOptions,
):
  | { ok: true; orgId: string; userId: string; rightsLevel: RightsLevel }
  | { error: CallToolResult } {
  const auth = extra.authInfo;
  const callerLevel = (auth?.extra?.rightsLevel as RightsLevel) || options.rightsLevel;
  const callerOrgId = (auth?.extra?.orgId as string) || options.orgId;
  const callerUserId = (auth?.extra?.userId as string) || options.userId;

  const reqRank = RIGHTS_LEVEL_RANK[requiredLevel] || 1;
  const callerRank = RIGHTS_LEVEL_RANK[callerLevel] || 1;

  if (callerRank < reqRank) {
    return {
      error: errorResult(
        `Insufficient permissions: tool requires '${requiredLevel}' rights, but caller has '${callerLevel}'.`,
      ),
    };
  }

  return {
    ok: true,
    orgId: callerOrgId,
    userId: callerUserId,
    rightsLevel: callerLevel,
  };
}

export function createValopankkiMcpServer(options: ValopankkiMcpOptions): McpServer {
  const { publicUrl, orgId, parishSlug, rightsLevel } = options;
  const userRank = RIGHTS_LEVEL_RANK[rightsLevel] || 1;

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
    async (uri) => {
      const data = await withTenant(orgId, async (tx) => {
        const brandKit = await tx.brandKit.findFirst({ where: { orgId } });
        const logos = await tx.asset.findMany({
          where: { orgId, isBrandAsset: true, status: 'published' },
          take: 10,
          include: { variants: true },
        });

        return {
          brandKit: brandKit || {
            name: `${parishSlug.toUpperCase()} Brand Kit`,
            colors: [
              { name: 'Kirkonsininen', hex: '#0D2C54', role: 'primary' },
              { name: 'Kultakeltainen', hex: '#F4B942', role: 'accent' },
            ],
            primaryFont: 'Inter',
            headingFont: 'Playfair Display',
            guidelines: 'Käytä virallisia seurakunnan värejä ja logoja.',
          },
          logos: logos.map((l) => ({
            id: l.id,
            title: l.title,
            format: l.format,
            variants: l.variants.map((v) => ({ type: v.variantType, format: v.format })),
          })),
        };
      });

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
      const collections = await withTenant(orgId, async (tx) => {
        return tx.collection.findMany({
          where: { orgId },
          include: { _count: { select: { assets: true } } },
        });
      });

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify(
              collections.map((c) => ({
                id: c.id,
                name: c.name,
                type: c.type,
                description: c.description,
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
    async (uri, variables) => {
      const assetId = String(variables.asset_id);
      const asset = await withTenant(orgId, async (tx) => {
        return tx.asset.findUnique({
          where: { id: assetId },
          include: { variants: true },
        });
      });

      if (!asset) throw new Error(`Asset not found: ${assetId}`);

      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify(
              {
                id: asset.id,
                title: asset.title,
                description: asset.description,
                format: asset.format,
                kind: asset.kind,
                dominantColors: asset.dominantColors,
                tags: asset.tags,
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

      try {
        const data = await withTenant(auth.orgId, async (tx) => {
          const where: Record<string, unknown> = {
            orgId: auth.orgId,
            status: 'published',
          };

          if (args.query) {
            where.OR = [
              { title: { contains: args.query, mode: 'insensitive' } },
              { description: { contains: args.query, mode: 'insensitive' } },
              { tags: { has: args.query.toLowerCase() } },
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
            title: a.title,
            format: a.format,
            kind: a.kind,
            isBrandAsset: a.isBrandAsset,
            dominantColors: a.dominantColors,
            tags: a.tags,
            variants: a.variants.map((v) => ({
              type: v.variantType,
              format: v.format,
              width: v.width,
              height: v.height,
            })),
            thumbnailUrl: `${publicUrl}/api/v1/assets/${a.id}/download-start?variant=thumb_320`,
          }));
        });

        return result({ items: data, count: data.length });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : String(err));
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

      try {
        const data = await withTenant(auth.orgId, async (tx) => {
          const brandKit = await tx.brandKit.findFirst({ where: { orgId: auth.orgId } });
          const logos = await tx.asset.findMany({
            where: { orgId: auth.orgId, isBrandAsset: true, status: 'published' },
            take: 10,
            include: { variants: true },
          });

          return {
            brandKit: brandKit || {
              name: `${parishSlug.toUpperCase()} Brand Kit`,
              colors: [
                { name: 'Kirkonsininen', hex: '#0D2C54', role: 'primary' },
                { name: 'Kultakeltainen', hex: '#F4B942', role: 'accent' },
                { name: 'Puhdas Valkoinen', hex: '#FFFFFF', role: 'background' },
              ],
              primaryFont: 'Inter',
              headingFont: 'Playfair Display',
              guidelines: 'Käytä virallisia seurakunnan värejä ja logoja.',
            },
            logos: logos.map((l) => ({
              id: l.id,
              title: l.title,
              format: l.format,
              downloadUrl: `${publicUrl}/api/v1/assets/${l.id}/download-start?variant=thumb_320`,
            })),
          };
        });

        return result(data);
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : String(err));
      }
    },
  );

  // 3. valopankki_get_asset_download_url [Requires: viewer/user]
  // MANDATORY: Automatically logs to AssetUsageLog. Viewer is restricted to smaller preview versions (thumb_320)
  server.registerTool(
    'valopankki_get_asset_download_url',
    {
      description:
        "[Requires: viewer/user] Issue a 1-hour presigned S3 download URL for an asset variant. Note: 'viewer' rights are for browsing only and restricted to smaller preview versions (thumb_320); 'user' rights or higher can download all sizes including original full-resolution master. Automatically records usage log.",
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
        tracked_download: z
          .boolean()
          .default(true)
          .optional()
          .describe('Return tracked proxy redirect URL (default: true)'),
      },
    },
    async (args, extra) => {
      const auth = checkToolAuth(extra, 'viewer', options);
      if ('error' in auth) return auth.error;

      const variantType = args.variant || 'preview_1080p';
      const callerRank = RIGHTS_LEVEL_RANK[auth.rightsLevel] || 1;

      // Restrict viewer to smaller px versions (thumb_320) only:
      if (callerRank < RIGHTS_LEVEL_RANK.user && variantType !== 'thumb_320') {
        return errorResult(
          `Restricted: 'viewer' rights are for browsing only and may only download smaller preview variants (thumb_320). Downloading '${variantType}' or original masters requires 'user' rights or higher.`,
        );
      }

      try {
        const data = await withTenant(auth.orgId, async (tx) => {
          const asset = await tx.asset.findUnique({
            where: { id: args.asset_id },
            include: { variants: true },
          });

          if (!asset) throw new Error(`Asset not found: ${args.asset_id}`);

          let s3Key = asset.s3OriginalKey;
          let matchedFormat = asset.format;
          let matchedWidth = asset.width;
          let matchedHeight = asset.height;

          if (variantType !== 'original') {
            const v = asset.variants.find((item) => item.variantType === variantType);
            if (v) {
              s3Key = v.s3Key;
              matchedFormat = v.format;
              matchedWidth = v.width;
              matchedHeight = v.height;
            }
          }

          // MANDATORY USAGE LOG: Record download_url_issued
          const log = await tx.assetUsageLog.create({
            data: {
              orgId: auth.orgId,
              assetId: asset.id,
              userId: auth.userId,
              channel: 'mcp_download_url',
              canvaDesignTitle: args.purpose || `Download URL issued via MCP (${variantType})`,
            },
          });

          const directS3Url = await getPresignedDownloadUrl(s3Key, 3600);
          const trackedUrl = `${publicUrl}/api/v1/assets/${asset.id}/download-start?variant=${variantType}&purpose=${encodeURIComponent(args.purpose || 'MCP')}`;

          dispatchNotification(auth.orgId, 'asset.used', {
            asset: {
              id: asset.id,
              title: asset.title,
              format: asset.format,
              kind: asset.kind,
            },
            context: {
              channel: 'mcp_download_url',
              userId: auth.userId,
              canvaDesignTitle: args.purpose || `Download URL issued via MCP (${variantType})`,
            },
          }).catch(() => {});

          return {
            url: args.tracked_download !== false ? trackedUrl : directS3Url,
            directS3Url,
            usageLogId: log.id,
            assetId: asset.id,
            assetTitle: asset.title,
            variant: variantType,
            format: matchedFormat,
            width: matchedWidth,
            height: matchedHeight,
            expiresInSeconds: 3600,
          };
        });

        return result(data);
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : String(err));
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
          "[Requires: user] Request asset for insertion/publication in an AI workflow or creative design tool, logging explicit usage details. Requires 'user' rights or higher (not allowed for browsing-only viewer).",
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

        try {
          const variantType = args.variant || 'original';

          const data = await withTenant(auth.orgId, async (tx) => {
            const asset = await tx.asset.findUnique({
              where: { id: args.asset_id },
              include: { variants: true },
            });

            if (!asset || asset.status === 'withdrawn') {
              throw new Error(`Asset not found or withdrawn: ${args.asset_id}`);
            }

            let s3Key = asset.s3OriginalKey;
            if (variantType !== 'original') {
              const v = asset.variants.find((item) => item.variantType === variantType);
              if (v) s3Key = v.s3Key;
            }

            // Record immutable usage log
            const log = await tx.assetUsageLog.create({
              data: {
                orgId: auth.orgId,
                assetId: asset.id,
                userId: auth.userId,
                channel: 'mcp',
                canvaDesignTitle: `[${args.agent_name} -> ${args.target_platform || 'mcp-agent'}] ${args.purpose}`,
              },
            });

            const downloadUrl = await getPresignedDownloadUrl(s3Key, 3600);

            dispatchNotification(auth.orgId, 'asset.used', {
              asset: {
                id: asset.id,
                title: asset.title,
                format: asset.format,
                kind: asset.kind,
              },
              context: {
                channel: 'mcp',
                userId: auth.userId,
                canvaDesignTitle: `[${args.agent_name} -> ${args.target_platform || 'mcp-agent'}] ${args.purpose}`,
              },
            }).catch(() => {});

            return {
              usageLogId: log.id,
              asset: {
                id: asset.id,
                title: asset.title,
                format: asset.format,
                variant: variantType,
                downloadUrl,
              },
              recordedAt: log.timestamp.toISOString(),
            };
          });

          return result(data);
        } catch (err) {
          return errorResult(err instanceof Error ? err.message : String(err));
        }
      },
    );
  }

  // 5. valopankki_list_recent_usage [Requires: viewer]
  server.registerTool(
    'valopankki_list_recent_usage',
    {
      description:
        '[Requires: viewer] Audit recent asset usage logs across Canva, MCP agents, and web downloads.',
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

      try {
        const data = await withTenant(auth.orgId, async (tx) => {
          const where: Record<string, unknown> = { orgId: auth.orgId };
          if (args.asset_id) where.assetId = args.asset_id;

          const logs = await tx.assetUsageLog.findMany({
            where,
            take: args.limit ?? 20,
            orderBy: { timestamp: 'desc' },
            include: { asset: { select: { title: true, format: true } } },
          });

          return logs.map((l) => ({
            id: l.id,
            assetId: l.assetId,
            assetTitle: l.asset.title,
            format: l.asset.format,
            channel: l.channel,
            context: l.canvaDesignTitle,
            timestamp: l.timestamp.toISOString(),
          }));
        });

        return result({ logs: data, count: data.length });
      } catch (err) {
        return errorResult(err instanceof Error ? err.message : String(err));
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
        },
      },
      async (args, extra) => {
        const auth = checkToolAuth(extra, 'uploader', options);
        if ('error' in auth) return auth.error;

        try {
          const buffer = Buffer.from(args.content_base64, 'base64');
          const { format, mimeType } = detectAssetFormat(args.filename);
          const kind = args.file_type || (format === 'svg' ? 'logo' : 'graphic');
          const tags = (args.tags || []).map((t) => t.trim().toLowerCase());

          // 1. Create asset and upload master in first committed transaction
          const asset = await withTenant(auth.orgId, async (tx) => {
            const newAsset = await tx.asset.create({
              data: {
                orgId: auth.orgId,
                uploaderId: auth.userId,
                title: args.title,
                description: args.description || null,
                format,
                kind,
                mimeType,
                fileName: args.filename,
                fileSizeBytes: BigInt(buffer.length),
                s3OriginalKey: '',
                isBrandAsset: args.is_brand_asset ?? false,
                tags,
                status: 'published',
              },
            });

            const originalKey = buildOriginalKey(auth.orgId, newAsset.id, args.filename);
            await putObject(originalKey, buffer, mimeType);

            await tx.asset.update({
              where: { id: newAsset.id },
              data: { s3OriginalKey: originalKey },
            });

            // If collection ID or name provided, link asset
            if (args.collection_id) {
              const col = await tx.collection.findFirst({
                where: {
                  orgId: auth.orgId,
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
          const variantResult = await processAssetVariants(auth.orgId, asset.id);

          dispatchNotification(auth.orgId, 'asset.created', {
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
              userId: auth.userId,
            },
          }).catch(() => {});

          // 3. Record upload log
          await withTenant(auth.orgId, async (tx) => {
            await tx.assetUsageLog.create({
              data: {
                orgId: auth.orgId,
                assetId: asset.id,
                userId: auth.userId,
                channel: 'mcp_upload',
                canvaDesignTitle: `Uploaded via MCP tool: ${args.title}`,
              },
            });
          });

          return result({
            assetId: asset.id,
            title: asset.title,
            format: asset.format,
            kind: asset.kind,
            variantsGenerated: variantResult.variantsCount,
            dominantColors: variantResult.dominantColors,
          });
        } catch (err) {
          return errorResult(err instanceof Error ? err.message : String(err));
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
        },
      },
      async (args, extra) => {
        const auth = checkToolAuth(extra, 'editor', options);
        if ('error' in auth) return auth.error;

        try {
          const updated = await withTenant(auth.orgId, async (tx) => {
            const asset = await tx.asset.findUnique({ where: { id: args.asset_id } });
            if (!asset) throw new Error(`Asset not found: ${args.asset_id}`);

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

            return tx.asset.update({
              where: { id: args.asset_id },
              data,
            });
          });

          return result({
            assetId: updated.id,
            title: updated.title,
            tags: updated.tags,
            description: updated.description,
          });
        } catch (err) {
          return errorResult(err instanceof Error ? err.message : String(err));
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

        try {
          const updated = await withTenant(auth.orgId, async (tx) => {
            const existing = await tx.brandKit.findFirst({ where: { orgId: auth.orgId } });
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
                  orgId: auth.orgId,
                  name: `${parishSlug.toUpperCase()} Brand Kit`,
                  primaryColors,
                  fonts,
                  guidelines: args.guidelines || null,
                },
              });
            }
          });

          return result(updated);
        } catch (err) {
          return errorResult(err instanceof Error ? err.message : String(err));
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

        try {
          await withTenant(auth.orgId, async (tx) => {
            const asset = await tx.asset.findUnique({
              where: { id: args.asset_id },
              include: { variants: true },
            });

            if (!asset) throw new Error(`Asset not found: ${args.asset_id}`);

            for (const v of asset.variants) {
              await deleteObject(v.s3Key).catch(() => {});
            }
            await deleteObject(asset.s3OriginalKey).catch(() => {});

            await tx.asset.delete({ where: { id: args.asset_id } });
          });

          return result({ success: true, deletedId: args.asset_id });
        } catch (err) {
          return errorResult(err instanceof Error ? err.message : String(err));
        }
      },
    );
  }

  return server;
}
