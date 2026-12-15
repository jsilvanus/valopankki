import type { FastifyInstance, FastifyPluginAsync } from 'fastify';
import { createHash } from 'node:crypto';
import { requireAuth } from '../auth.js';
import { withTenant } from '../db.js';
import {
  decryptResourceSpaceCredential,
  encryptResourceSpaceCredential,
  hashResourceSpacePassword,
  livePreviewCache,
  liveResourceSearchCache,
  ResourceSpaceClient,
  validateResourceSpaceUrl,
  type ResourceSpaceAuthType,
  type ResourceSpaceCredentials,
} from '../services/resourceSpace.js';
import { buildOriginalKey, detectAssetFormat, putObject } from '../storage.js';
import { processAssetVariants } from '../variants.js';
import {
  directoryConfigFromEnv,
  getProfile,
  listStaff,
  DirectoryError,
} from '../services/tunnusDirectory.js';

const DIRECTORY_OFF = {
  error: 'Staff directory is not configured',
  code: 'DIRECTORY_DISABLED',
};

function getResourceSpaceCredentials(connection: {
  authType: string;
  username: string | null;
  credentialCiphertext: string | null;
  credentialIv: string | null;
  credentialTag: string | null;
  passwordVerifier: string | null;
}): ResourceSpaceCredentials | undefined {
  if (connection.authType === 'public') return undefined;
  if (!connection.credentialCiphertext || !connection.credentialIv || !connection.credentialTag) {
    throw new Error('ResourceSpace credentials are missing');
  }
  const decrypted = decryptResourceSpaceCredential({
    ciphertext: connection.credentialCiphertext,
    iv: connection.credentialIv,
    tag: connection.credentialTag,
  });
  if (connection.authType === 'password') {
    const parsed = JSON.parse(decrypted) as { username?: string; password?: string };
    return {
      username: parsed.username ?? connection.username ?? undefined,
      secret: parsed.password ?? '',
    };
  }
  return {
    username: connection.username ?? undefined,
    secret: decrypted,
  };
}

export const collectionRoutes: FastifyPluginAsync = async (app: FastifyInstance) => {
  app.post(
    '/resource-space/connections',
    {
      preHandler: [requireAuth('all', 'admin')],
      schema: {
        description: 'Create a tenant ResourceSpace connection',
        tags: ['ResourceSpace'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const body = request.body as {
        name?: string;
        baseUrl?: string;
        authType?: ResourceSpaceAuthType;
        username?: string;
        secret?: string;
      };
      const name = body.name?.trim();
      if (!name || !body.baseUrl) {
        return reply.status(400).send({
          error: 'Name and baseUrl are required',
          code: 'INVALID_RESOURCE_SPACE_CONNECTION',
        });
      }
      const authType = body.authType ?? 'public';
      if (!['public', 'api_key', 'password'].includes(authType)) {
        return reply.status(400).send({
          error: 'Unsupported ResourceSpace authentication type',
          code: 'INVALID_RESOURCE_SPACE_AUTH',
        });
      }
      if (authType !== 'public' && (!body.username?.trim() || !body.secret)) {
        return reply.status(400).send({
          error: 'Username and secret are required for authenticated connections',
          code: 'RESOURCE_SPACE_CREDENTIALS_REQUIRED',
        });
      }

      let baseUrl: URL;
      try {
        baseUrl = validateResourceSpaceUrl(body.baseUrl);
      } catch (error) {
        return reply.status(400).send({
          error: error instanceof Error ? error.message : 'Invalid ResourceSpace URL',
          code: 'INVALID_RESOURCE_SPACE_URL',
        });
      }

      let credential: {
        ciphertext: string;
        iv: string;
        tag: string;
      } | null = null;
      let passwordVerifier: string | null = null;
      if (authType === 'api_key') {
        const encrypted = encryptResourceSpaceCredential(body.secret!);
        credential = encrypted;
      } else if (authType === 'password') {
        const encrypted = encryptResourceSpaceCredential(
          JSON.stringify({
            username: body.username!.trim(),
            password: body.secret!,
          }),
        );
        credential = encrypted;
        passwordVerifier = hashResourceSpacePassword(body.secret!);
      }

      return await withTenant(auth.orgId, async (tx) => {
        const created = await tx.resourceSpaceConnection.create({
          data: {
            orgId: auth.orgId,
            name,
            baseUrl: baseUrl.href.replace(/\/$/, ''),
            authType,
            username: authType === 'public' ? null : body.username!.trim(),
            credentialCiphertext: credential?.ciphertext ?? null,
            credentialIv: credential?.iv ?? null,
            credentialTag: credential?.tag ?? null,
            passwordVerifier,
          },
        });

        return {
          id: created.id,
          name: created.name,
          baseUrl: created.baseUrl,
          authType: created.authType,
          username: created.username,
          verifiedAt: created.verifiedAt,
          createdAt: created.createdAt,
        };
      });
    },
  );

  app.get(
    '/resource-space/connections',
    {
      preHandler: [requireAuth('all', 'admin')],
      schema: { description: 'List tenant ResourceSpace connections', tags: ['ResourceSpace'] },
    },
    async (request) => {
      const auth = request.auth!;
      return await withTenant(auth.orgId, async (tx) => {
        const connections = await tx.resourceSpaceConnection.findMany({
          orderBy: { createdAt: 'asc' },
        });
        return connections.map((connection) => ({
          id: connection.id,
          name: connection.name,
          baseUrl: connection.baseUrl,
          authType: connection.authType,
          username: connection.username,
          verifiedAt: connection.verifiedAt,
          createdAt: connection.createdAt,
        }));
      });
    },
  );

  app.post(
    '/resource-space/connections/:id/test',
    {
      preHandler: [requireAuth('all', 'admin')],
      schema: { description: 'Test a ResourceSpace connection', tags: ['ResourceSpace'] },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };
      try {
        return await withTenant(auth.orgId, async (tx) => {
          const connection = await tx.resourceSpaceConnection.findFirst({ where: { id } });
          if (!connection) {
            return reply.status(404).send({ error: 'ResourceSpace connection not found' });
          }
          const credentials = getResourceSpaceCredentials(connection);
          const client = new ResourceSpaceClient(
            validateResourceSpaceUrl(connection.baseUrl),
            connection.authType as ResourceSpaceAuthType,
            credentials,
          );
          await client.testConnection();
          await tx.resourceSpaceConnection.update({
            where: { id },
            data: { verifiedAt: new Date() },
          });
          return { success: true, verifiedAt: new Date().toISOString() };
        });
      } catch (error) {
        return reply.status(502).send({
          error: error instanceof Error ? error.message : 'ResourceSpace connection failed',
          code: 'RESOURCE_SPACE_CONNECTION_FAILED',
        });
      }
    },
  );

  app.get(
    '/resource-space/connections/:id/collections',
    {
      preHandler: [requireAuth('all', 'admin')],
      schema: {
        description: 'Browse collections from a ResourceSpace connection',
        tags: ['ResourceSpace'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };
      const query = request.query as { search?: string };
      try {
        return await withTenant(auth.orgId, async (tx) => {
          const connection = await tx.resourceSpaceConnection.findFirst({ where: { id } });
          if (!connection) {
            return reply.status(404).send({ error: 'ResourceSpace connection not found' });
          }
          const client = new ResourceSpaceClient(
            validateResourceSpaceUrl(connection.baseUrl),
            connection.authType as ResourceSpaceAuthType,
            getResourceSpaceCredentials(connection),
          );
          const collections = await client.getCollections();
          const search = query.search?.trim().toLowerCase();
          return search
            ? collections.filter((collection) =>
                `${collection.name} ${collection.description ?? ''}`.toLowerCase().includes(search),
              )
            : collections;
        });
      } catch (error) {
        return reply.status(502).send({
          error: error instanceof Error ? error.message : 'ResourceSpace browse failed',
          code: 'RESOURCE_SPACE_BROWSE_FAILED',
        });
      }
    },
  );

  app.get(
    '/resource-space/connections/:id/collections/:ref/resources',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description: 'Browse resources in a linked ResourceSpace collection',
        tags: ['ResourceSpace'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id, ref } = request.params as { id: string; ref: string };
      const query = request.query as { search?: string; start?: string; rows?: string };
      try {
        return await withTenant(auth.orgId, async (tx) => {
          const connection = await tx.resourceSpaceConnection.findFirst({ where: { id } });
          if (!connection) {
            return reply.status(404).send({ error: 'ResourceSpace connection not found' });
          }
          const client = new ResourceSpaceClient(
            validateResourceSpaceUrl(connection.baseUrl),
            connection.authType as ResourceSpaceAuthType,
            getResourceSpaceCredentials(connection),
          );
          const start = Math.max(0, Number(query.start ?? 0) || 0);
          const rows = Math.min(100, Math.max(1, Number(query.rows ?? 100) || 100));
          return await client.searchCollection(ref, query.search ?? '', start, rows);
        });
      } catch (error) {
        return reply.status(502).send({
          error: error instanceof Error ? error.message : 'ResourceSpace resource browse failed',
          code: 'RESOURCE_SPACE_RESOURCE_BROWSE_FAILED',
        });
      }
    },
  );

  app.post(
    '/resource-space/links',
    {
      preHandler: [requireAuth('all', 'admin')],
      schema: {
        description: 'Link a Valopankki collection to a ResourceSpace collection',
        tags: ['ResourceSpace'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const body = request.body as {
        collectionId?: string;
        connectionId?: string;
        remoteCollectionRef?: string;
        remoteCollectionName?: string;
        mode?: 'snapshot' | 'live';
      };
      if (
        !body.collectionId ||
        !body.connectionId ||
        !body.remoteCollectionRef ||
        !body.remoteCollectionName ||
        !['snapshot', 'live'].includes(body.mode ?? '')
      ) {
        return reply.status(400).send({
          error: 'Collection, connection, remote collection and mode are required',
          code: 'INVALID_RESOURCE_SPACE_LINK',
        });
      }
      const collectionId = body.collectionId;
      const connectionId = body.connectionId;
      const remoteCollectionRef = body.remoteCollectionRef;
      const remoteCollectionName = body.remoteCollectionName;
      const mode: 'snapshot' | 'live' = body.mode === 'live' ? 'live' : 'snapshot';
      return await withTenant(auth.orgId, async (tx) => {
        const [collection, connection] = await Promise.all([
          tx.collection.findFirst({ where: { id: collectionId } }),
          tx.resourceSpaceConnection.findFirst({ where: { id: connectionId } }),
        ]);
        if (!collection) {
          return reply.status(404).send({ error: 'Valopankki collection not found' });
        }
        if (!connection) {
          return reply.status(404).send({ error: 'ResourceSpace connection not found' });
        }
        if (mode === 'live') {
          const [localAssetCount, snapshotLinkCount] = await Promise.all([
            tx.collectionAsset.count({ where: { collectionId: collection.id } }),
            tx.resourceSpaceLink.count({
              where: { collectionId: collection.id, mode: 'snapshot' },
            }),
          ]);
          if (localAssetCount > 0 || snapshotLinkCount > 0) {
            return reply.status(409).send({
              error: 'Live-link collections cannot contain local or snapshot assets',
              code: 'LIVE_COLLECTION_NOT_EMPTY',
            });
          }
        }
        return await tx.resourceSpaceLink.create({
          data: {
            orgId: auth.orgId,
            collectionId: collection.id,
            connectionId: connection.id,
            remoteCollectionRef,
            remoteCollectionName,
            mode,
          },
        });
      });
    },
  );

  app.get(
    '/resource-space/links',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: { description: 'List ResourceSpace links for the tenant', tags: ['ResourceSpace'] },
    },
    async (request) => {
      const auth = request.auth!;
      return await withTenant(auth.orgId, async (tx) =>
        tx.resourceSpaceLink.findMany({
          orderBy: { createdAt: 'asc' },
          include: {
            collection: { select: { id: true, name: true } },
            connection: { select: { id: true, name: true, baseUrl: true, authType: true } },
          },
        }),
      );
    },
  );

  app.post(
    '/resource-space/links/:id/sync',
    {
      preHandler: [requireAuth('all', 'editor')],
      schema: {
        description: 'Fetch an updated snapshot from a linked ResourceSpace collection',
        tags: ['ResourceSpace'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };

      try {
        const result = await withTenant(auth.orgId, async (tx) => {
          const link = await tx.resourceSpaceLink.findFirst({
            where: { id },
            include: { connection: true, collection: true },
          });
          if (!link) return null;
          if (link.mode !== 'snapshot') {
            throw new Error('Live links are proxied and cannot be synchronised');
          }

          await tx.resourceSpaceLink.update({
            where: { id: link.id },
            data: { syncStatus: 'syncing', syncError: null },
          });

          const client = new ResourceSpaceClient(
            validateResourceSpaceUrl(link.connection.baseUrl),
            link.connection.authType as ResourceSpaceAuthType,
            getResourceSpaceCredentials(link.connection),
          );

          const resources = await client.searchCollection(link.remoteCollectionRef, '', 0, 100);
          const currentRefs = new Set<string>();
          let imported = 0;
          let updated = 0;

          for (const resource of resources) {
            currentRefs.add(resource.ref);
            const fetched = await client.fetchResource(resource.ref, '', 25 * 1024 * 1024);
            if (!fetched) continue;

            const checksum = createHash('sha256').update(fetched.buffer).digest('hex');
            const ext =
              resource.fileExtension ||
              fetched.contentType.split('/')[1]?.split(';')[0]?.replace('jpeg', 'jpg') ||
              'bin';
            const fileName = `${resource.title || `Resource ${resource.ref}`}.${ext}`.replace(
              /[/\\]+/g,
              '-',
            );
            const { format, mimeType } = detectAssetFormat(fileName, fetched.contentType);
            const kind =
              format === 'svg'
                ? 'logo'
                : /piktogram|symbol|icon/i.test(`${resource.title} ${fileName}`)
                  ? 'symbol'
                  : /tausta|background/i.test(`${resource.title} ${fileName}`)
                    ? 'graphic'
                    : fetched.contentType.startsWith('image/')
                      ? 'photo'
                      : 'graphic';

            const existing = await tx.asset.findFirst({
              where: {
                orgId: auth.orgId,
                resourceSpaceLinkId: link.id,
                resourceSpaceRef: resource.ref,
              },
            });

            if (existing && existing.resourceSpaceChecksum === checksum) {
              await tx.asset.update({
                where: { id: existing.id },
                data: { status: 'published', deletedAt: null },
              });
              await tx.collectionAsset.upsert({
                where: {
                  collectionId_assetId: {
                    collectionId: link.collectionId,
                    assetId: existing.id,
                  },
                },
                create: { collectionId: link.collectionId, assetId: existing.id },
                update: {},
              });
              continue;
            }

            const asset = existing
              ? await tx.asset.update({
                  where: { id: existing.id },
                  data: {
                    title: resource.title,
                    description: `Tuotu ResourceSpace-järjestelmästä: ${link.remoteCollectionName}`,
                    format,
                    kind,
                    mimeType,
                    fileName,
                    fileSizeBytes: BigInt(fetched.buffer.length),
                    isBrandAsset: true,
                    isPersonal: false,
                    photographer: 'Suomen ev.lut. kirkko',
                    tags: ['resourcespace', link.remoteCollectionName],
                    status: 'published',
                    deletedAt: null,
                    resourceSpaceChecksum: checksum,
                    resourceSpaceUpdatedAt: new Date(),
                  },
                })
              : await tx.asset.create({
                  data: {
                    orgId: auth.orgId,
                    uploaderId: auth.userId,
                    title: resource.title,
                    description: `Tuotu ResourceSpace-järjestelmästä: ${link.remoteCollectionName}`,
                    format,
                    kind,
                    mimeType,
                    fileName,
                    fileSizeBytes: BigInt(fetched.buffer.length),
                    s3OriginalKey: '',
                    isBrandAsset: true,
                    isPersonal: false,
                    photographer: 'Suomen ev.lut. kirkko',
                    tags: ['resourcespace', link.remoteCollectionName],
                    status: 'published',
                    resourceSpaceRef: resource.ref,
                    resourceSpaceChecksum: checksum,
                    resourceSpaceUpdatedAt: new Date(),
                    resourceSpaceLinkId: link.id,
                  },
                });

            const originalKey = buildOriginalKey(auth.orgId, asset.id, fileName);
            await putObject(originalKey, fetched.buffer, mimeType);
            await tx.asset.update({
              where: { id: asset.id },
              data: { s3OriginalKey: originalKey },
            });
            await tx.collectionAsset.upsert({
              where: {
                collectionId_assetId: {
                  collectionId: link.collectionId,
                  assetId: asset.id,
                },
              },
              create: { collectionId: link.collectionId, assetId: asset.id },
              update: {},
            });

            if (existing) updated += 1;
            else imported += 1;
          }

          const staleAssets = await tx.asset.findMany({
            where: {
              orgId: auth.orgId,
              resourceSpaceLinkId: link.id,
              status: 'published',
            },
            select: { id: true, resourceSpaceRef: true },
          });
          let archived = 0;
          for (const asset of staleAssets) {
            if (asset.resourceSpaceRef && !currentRefs.has(asset.resourceSpaceRef)) {
              await tx.asset.update({
                where: { id: asset.id },
                data: { status: 'archived', deletedAt: new Date() },
              });
              await tx.collectionAsset.deleteMany({
                where: { collectionId: link.collectionId, assetId: asset.id },
              });
              archived += 1;
            }
          }

          await tx.resourceSpaceLink.update({
            where: { id: link.id },
            data: {
              syncStatus: 'success',
              syncError: null,
              lastSyncAt: new Date(),
            },
          });

          return { imported, updated, archived, remoteCount: resources.length };
        });

        if (!result) {
          return reply.status(404).send({ error: 'ResourceSpace link not found' });
        }

        await Promise.all(
          (
            await withTenant(auth.orgId, async (tx) =>
              tx.asset.findMany({
                where: {
                  orgId: auth.orgId,
                  resourceSpaceLinkId: id,
                  status: 'published',
                },
                select: { id: true },
              }),
            )
          ).map((asset) => processAssetVariants(auth.orgId, asset.id).catch(() => null)),
        );

        return { success: true, ...result };
      } catch (error) {
        await withTenant(auth.orgId, async (tx) =>
          tx.resourceSpaceLink.update({
            where: { id },
            data: {
              syncStatus: 'failed',
              syncError: error instanceof Error ? error.message : 'Sync failed',
            },
          }),
        ).catch(() => {});
        return reply.status(502).send({
          error: error instanceof Error ? error.message : 'ResourceSpace sync failed',
          code: 'RESOURCE_SPACE_SYNC_FAILED',
        });
      }
    },
  );

  app.get(
    '/resource-space/live/:linkId/resources',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description: 'Search resources in a live ResourceSpace collection',
        tags: ['ResourceSpace'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { linkId } = request.params as { linkId: string };
      const query = request.query as { search?: string; start?: string; rows?: string };
      try {
        return await withTenant(auth.orgId, async (tx) => {
          const link = await tx.resourceSpaceLink.findFirst({
            where: { id: linkId, mode: 'live', enabled: true },
            include: { connection: true },
          });
          if (!link) {
            return reply.status(404).send({ error: 'Live ResourceSpace link not found' });
          }
          const client = new ResourceSpaceClient(
            validateResourceSpaceUrl(link.connection.baseUrl),
            link.connection.authType as ResourceSpaceAuthType,
            getResourceSpaceCredentials(link.connection),
          );
          const start = Math.max(0, Number(query.start ?? 0) || 0);
          const rows = Math.min(24, Math.max(1, Number(query.rows ?? 24) || 24));
          const searchKey = [
            auth.orgId,
            link.id,
            link.remoteCollectionRef,
            query.search?.trim() ?? '',
            start,
            rows,
          ].join(':');
          let resources = liveResourceSearchCache.get(searchKey);
          if (!resources) {
            resources = (
              await client.searchCollection(
                link.remoteCollectionRef,
                query.search ?? '',
                start,
                rows,
              )
            ).map((resource) => ({
              ...resource,
              previewUrl: `/api/v1/collections/resource-space/live/${link.id}/resources/${resource.ref}/preview`,
            }));
            liveResourceSearchCache.set(searchKey, resources);
          }
          reply.header('Cache-Control', 'private, max-age=60');
          return {
            items: resources,
            start,
            rows,
          };
        });
      } catch (error) {
        return reply.status(502).send({
          error: error instanceof Error ? error.message : 'Live ResourceSpace search failed',
          code: 'RESOURCE_SPACE_LIVE_SEARCH_FAILED',
        });
      }
    },
  );

  app.get(
    '/resource-space/live/:linkId/resources/:resourceRef/preview',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description: 'Proxy a live ResourceSpace preview',
        tags: ['ResourceSpace'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { linkId, resourceRef } = request.params as {
        linkId: string;
        resourceRef: string;
      };
      try {
        return await withTenant(auth.orgId, async (tx) => {
          const link = await tx.resourceSpaceLink.findFirst({
            where: { id: linkId, mode: 'live', enabled: true },
            include: { connection: true },
          });
          if (!link) {
            return reply.status(404).send({ error: 'Live ResourceSpace link not found' });
          }
          const client = new ResourceSpaceClient(
            validateResourceSpaceUrl(link.connection.baseUrl),
            link.connection.authType as ResourceSpaceAuthType,
            getResourceSpaceCredentials(link.connection),
          );
          const cacheKey = `${auth.orgId}:${link.id}:${resourceRef}:scr`;
          let cached = livePreviewCache.get(cacheKey);
          if (!cached) {
            const fetched = await client.fetchResource(resourceRef, 'scr', 10 * 1024 * 1024);
            if (!fetched) {
              return reply.status(404).send({ error: 'Resource not found in ResourceSpace' });
            }
            cached = { buffer: fetched.buffer, contentType: fetched.contentType };
            livePreviewCache.set(cacheKey, cached, fetched.buffer.byteLength);
          }
          reply.header('Content-Type', cached.contentType);
          reply.header('Cache-Control', 'private, max-age=300, stale-while-revalidate=300');
          return reply.send(cached.buffer);
        });
      } catch (error) {
        return reply.status(502).send({
          error: error instanceof Error ? error.message : 'Live preview proxy failed',
          code: 'RESOURCE_SPACE_LIVE_PROXY_FAILED',
        });
      }
    },
  );

  app.get(
    '/resource-space/live/:linkId/resources/:resourceRef/download',
    {
      preHandler: [requireAuth('all', 'user')],
      schema: {
        description: 'Proxy a live ResourceSpace original download',
        tags: ['ResourceSpace'],
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { linkId, resourceRef } = request.params as {
        linkId: string;
        resourceRef: string;
      };
      try {
        return await withTenant(auth.orgId, async (tx) => {
          const link = await tx.resourceSpaceLink.findFirst({
            where: { id: linkId, mode: 'live', enabled: true },
            include: { connection: true },
          });
          if (!link) {
            return reply.status(404).send({ error: 'Live ResourceSpace link not found' });
          }
          const client = new ResourceSpaceClient(
            validateResourceSpaceUrl(link.connection.baseUrl),
            link.connection.authType as ResourceSpaceAuthType,
            getResourceSpaceCredentials(link.connection),
          );
          const fetched = await client.fetchResource(resourceRef, '', 100 * 1024 * 1024);
          if (!fetched) {
            return reply.status(404).send({ error: 'Resource not found in ResourceSpace' });
          }
          reply.header('Content-Type', fetched.contentType);
          reply.header('Content-Disposition', `inline; filename="resourcespace-${resourceRef}"`);
          reply.header('Cache-Control', 'private, no-store');
          return reply.send(fetched.buffer);
        });
      } catch (error) {
        return reply.status(502).send({
          error: error instanceof Error ? error.message : 'Live download proxy failed',
          code: 'RESOURCE_SPACE_LIVE_PROXY_FAILED',
        });
      }
    },
  );

  app.delete(
    '/resource-space/links/:id',
    {
      preHandler: [requireAuth('all', 'admin')],
      schema: { description: 'Remove a ResourceSpace collection link', tags: ['ResourceSpace'] },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };
      return await withTenant(auth.orgId, async (tx) => {
        const existing = await tx.resourceSpaceLink.findFirst({ where: { id } });
        if (!existing) {
          return reply.status(404).send({ error: 'ResourceSpace link not found' });
        }
        await tx.resourceSpaceLink.delete({ where: { id } });
        return { success: true, deletedId: id };
      });
    },
  );

  app.delete(
    '/resource-space/connections/:id',
    {
      preHandler: [requireAuth('all', 'admin')],
      schema: { description: 'Delete a ResourceSpace connection', tags: ['ResourceSpace'] },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { id } = request.params as { id: string };
      return await withTenant(auth.orgId, async (tx) => {
        const existing = await tx.resourceSpaceConnection.findFirst({ where: { id } });
        if (!existing) {
          return reply.status(404).send({ error: 'ResourceSpace connection not found' });
        }
        await tx.resourceSpaceConnection.delete({ where: { id } });
        return { success: true, deletedId: id };
      });
    },
  );

  const resourceSpaceUrl = process.env.RESOURCESPACE_URL?.trim();

  app.get(
    '/resources/status',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description: 'Report whether the church ResourceSpace integration is configured',
        tags: ['Collections'],
      },
    },
    async () => ({
      configured: Boolean(resourceSpaceUrl),
      provider: 'ResourceSpace',
    }),
  );

  app.post(
    '/resources/sync',
    {
      preHandler: [requireAuth('all', 'editor')],
      schema: {
        description: 'Check and fetch official church assets from the configured ResourceSpace',
        tags: ['Collections'],
      },
    },
    async (_request, reply) => {
      if (!resourceSpaceUrl) {
        return reply.status(503).send({
          error: 'ResourceSpace is not configured',
          code: 'RESOURCESPACE_NOT_CONFIGURED',
        });
      }

      const apiUser = process.env.RESOURCESPACE_API_USER?.trim();
      const apiKey = process.env.RESOURCESPACE_API_KEY?.trim();
      const endpoint = new URL('/api/search.php', resourceSpaceUrl);
      endpoint.searchParams.set('search', '');
      endpoint.searchParams.set('archive', '0');
      endpoint.searchParams.set('per_page', '100');
      endpoint.searchParams.set('get_data', 'true');
      if (apiUser) endpoint.searchParams.set('user', apiUser);
      if (apiKey) endpoint.searchParams.set('private_key', apiKey);

      try {
        const response = await fetch(endpoint, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(15_000),
        });
        if (!response.ok) {
          return reply.status(502).send({
            error: `ResourceSpace returned HTTP ${response.status}`,
            code: 'RESOURCESPACE_FETCH_FAILED',
          });
        }

        const payload: unknown = await response.json().catch(() => null);
        const count = Array.isArray(payload) ? payload.length : null;
        return {
          success: true,
          provider: 'ResourceSpace',
          resourceCount: count,
        };
      } catch (error) {
        return reply.status(502).send({
          error: error instanceof Error ? error.message : 'ResourceSpace fetch failed',
          code: 'RESOURCESPACE_FETCH_FAILED',
        });
      }
    },
  );

  // GET collections
  app.get(
    '/',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description: 'List collections and graphic bundles',
        tags: ['Collections'],
      },
    },
    async (request) => {
      const auth = request.auth!;
      return await withTenant(auth.orgId, async (tx) => {
        const collections = await tx.collection.findMany({
          where: { orgId: auth.orgId },
          include: {
            _count: { select: { assets: true } },
            owner: { select: { sub: true, name: true } },
          },
        });

        return collections.map(({ owner, ...c }) => ({
          ...c,
          assetCount: c._count.assets,
          ownerSub: owner?.sub ?? null,
          ownerName: owner?.name ?? null,
        }));
      });
    },
  );

  // POST create collection. Shared collections need the editor right; a private one
  // (isPrivate: true) is visible only to its creator and needs only viewer.
  app.post(
    '/',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description:
          'Create a new collection. isPrivate true makes it visible only to the caller; shared collections need the editor right.',
        tags: ['Collections'],
        body: {
          type: 'object',
          required: ['name'],
          properties: {
            name: { type: 'string' },
            type: { type: 'string', default: 'curated' },
            description: { type: 'string' },
            isPrivate: { type: 'boolean', default: false },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const body = request.body as {
        name: string;
        type?: string;
        description?: string;
        isPrivate?: boolean;
      };
      const isPrivate = body.isPrivate === true;
      if (!isPrivate && !auth.canAccess('all', 'editor')) {
        return reply.status(403).send({
          error: 'Shared collections need the editor right in this parish',
          code: 'INSUFFICIENT_RIGHTS',
        });
      }

      return await withTenant(auth.orgId, async (tx) => {
        return await tx.collection.create({
          data: {
            orgId: auth.orgId,
            ownerId: auth.userId,
            name: body.name,
            type: body.type || 'curated',
            isPrivate,
            description: body.description || null,
          },
        });
      });
    },
  );

  // GET staff members of the parish, for the owner picker (Tunnus staff directory).
  app.get(
    '/members',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: { description: 'List parish staff from the Tunnus directory', tags: ['Collections'] },
    },
    async (_request, reply) => {
      const config = directoryConfigFromEnv();
      if (!config) return reply.status(503).send(DIRECTORY_OFF);
      try {
        const staff = await listStaff(config);
        return staff.map((m) => ({ sub: m.sub, name: m.name, title: m.title ?? null }));
      } catch (error) {
        return reply.status(502).send({
          error: error instanceof Error ? error.message : 'Directory lookup failed',
          code: 'DIRECTORY_UNAVAILABLE',
        });
      }
    },
  );

  // GET profile card of one person from the Tunnus directory.
  app.get(
    '/profiles/:sub',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: { description: 'Profile card of a parish staff member', tags: ['Collections'] },
    },
    async (request, reply) => {
      const config = directoryConfigFromEnv();
      if (!config) return reply.status(503).send(DIRECTORY_OFF);
      const { sub } = request.params as { sub: string };
      try {
        const profile = await getProfile(config, sub);
        if (!profile) return reply.status(404).send({ error: 'Profile not found' });
        return profile;
      } catch (error) {
        return reply.status(502).send({
          error: error instanceof Error ? error.message : 'Directory lookup failed',
          code: 'DIRECTORY_UNAVAILABLE',
        });
      }
    },
  );

  // PATCH change the owner of a shared collection to a staff member. Admins and the current owner only.
  app.patch(
    '/:collectionId/owner',
    {
      preHandler: [requireAuth('all', 'viewer')],
      schema: {
        description:
          'Change the owner of a shared collection. Admins and the current owner only. The new owner must be in the staff directory group.',
        tags: ['Collections'],
        body: {
          type: 'object',
          required: ['sub'],
          properties: { sub: { type: 'string' } },
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { collectionId } = request.params as { collectionId: string };
      const { sub } = request.body as { sub: string };
      const config = directoryConfigFromEnv();
      if (!config) return reply.status(503).send(DIRECTORY_OFF);

      return await withTenant(auth.orgId, async (tx) => {
        const collection = await tx.collection.findFirst({ where: { id: collectionId } });
        if (!collection) return reply.status(404).send({ error: 'Collection not found' });
        if (collection.isPrivate) {
          return reply.status(400).send({
            error: 'Private collections belong to their creator',
            code: 'PRIVATE_COLLECTION_OWNER_FIXED',
          });
        }
        const isOwner = collection.ownerId === auth.userId;
        if (!isOwner && !auth.canAccess('all', 'admin')) {
          return reply.status(403).send({
            error: 'Only an admin or the current owner can change the owner',
            code: 'INSUFFICIENT_RIGHTS',
          });
        }

        let profile;
        try {
          const staff = await listStaff(config);
          if (!staff.some((m) => m.sub === sub)) {
            return reply.status(400).send({
              error: 'The new owner must be a parish staff member',
              code: 'OWNER_NOT_STAFF',
            });
          }
          profile = await getProfile(config, sub);
        } catch (error) {
          return reply.status(502).send({
            error: error instanceof Error ? error.message : 'Directory lookup failed',
            code: 'DIRECTORY_UNAVAILABLE',
          });
        }
        if (!profile) {
          return reply.status(400).send({ error: 'Profile not found', code: 'OWNER_NOT_STAFF' });
        }

        // Owners are Valopankki users; create the row from the directory on first use.
        const owner = await tx.user.upsert({
          where: { sub },
          create: { sub, email: profile.email ?? '', name: profile.name },
          update: { name: profile.name },
        });
        const updated = await tx.collection.update({
          where: { id: collection.id },
          data: { ownerId: owner.id },
          select: { id: true, name: true, ownerId: true, isPrivate: true },
        });
        return { ...updated, ownerSub: sub, ownerName: owner.name };
      });
    },
  );

  // POST add asset to collection
  app.post(
    '/:collectionId/assets/:assetId',
    {
      preHandler: [requireAuth('all', 'editor')],
      schema: {
        description: 'Add an asset to a collection',
        tags: ['Collections'],
        params: {
          type: 'object',
          required: ['collectionId', 'assetId'],
          properties: {
            collectionId: { type: 'string' },
            assetId: { type: 'string' },
          },
        },
      },
    },
    async (request, reply) => {
      const auth = request.auth!;
      const { collectionId, assetId } = request.params as { collectionId: string; assetId: string };

      return await withTenant(auth.orgId, async (tx) => {
        const liveLink = await tx.resourceSpaceLink.findFirst({
          where: { collectionId, mode: 'live', enabled: true },
          select: { id: true },
        });
        if (liveLink) {
          return reply.status(409).send({
            error: 'Live ResourceSpace collections cannot contain local assets',
            code: 'LIVE_COLLECTION_NOT_EMPTY',
          });
        }
        return await tx.collectionAsset.upsert({
          where: {
            collectionId_assetId: {
              collectionId,
              assetId,
            },
          },
          create: {
            collectionId,
            assetId,
          },
          update: {},
        });
      });
    },
  );
};
