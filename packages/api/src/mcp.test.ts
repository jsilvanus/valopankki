import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { prisma, withTenant } from './db.js';
import { ensureBucket, putObject } from './storage.js';

describe('Valopankki Model Context Protocol (MCP) Server & Streamable HTTP Transport', () => {
  let app: FastifyInstance;
  let orgId: string;
  let sampleAssetId: string;

  const viewerToken =
    'mock:sub-mcp-viewer:viewer@riihimaenseurakunta.fi:Viewer Agent:parish/riihimaki/valopankki-all-viewer';
  const userToken =
    'mock:sub-mcp-user:user@riihimaenseurakunta.fi:Standard User Agent:parish/riihimaki/valopankki-all-user';
  const uploaderToken =
    'mock:sub-mcp-uploader:uploader@riihimaenseurakunta.fi:Uploader Agent:parish/riihimaki/valopankki-all-uploader';
  const editorToken =
    'mock:sub-mcp-editor:editor@riihimaenseurakunta.fi:Editor Agent:parish/riihimaki/valopankki-all-editor';
  const adminToken =
    'mock:sub-mcp-admin:admin@riihimaenseurakunta.fi:Admin Agent:parish/riihimaki/valopankki-all-admin';
  const unauthorizedParishToken =
    'mock:sub-mcp-other:other@tampereenseurakunta.fi:Other Parish:parish/tampere/valopankki-all-viewer';

  beforeAll(async () => {
    await ensureBucket();
    app = await buildApp();

    // Ensure parish org
    const org = await prisma.organization.upsert({
      where: { slug: 'riihimaki' },
      create: { name: 'Riihimäen seurakunta', slug: 'riihimaki' },
      update: {},
    });
    orgId = org.id;

    // Create active brand kit
    await withTenant(orgId, async (tx) => {
      const existing = await tx.brandKit.findFirst({ where: { orgId } });
      if (!existing) {
        await tx.brandKit.create({
          data: {
            orgId,
            name: 'Riihimäen Brändi',
            primaryColors: ['#0D2C54', '#F4B942', '#FFFFFF'],
            fonts: [
              { name: 'Otsikot', family: 'Playfair Display' },
              { name: 'Leipäteksti', family: 'Inter' },
            ],
            guidelines: 'Käytä aina virallista sinistä ja kultakeltaista.',
          },
        });
      }
    });

    // Create a sample published asset
    const key = `${orgId}/assets/mcp-cross/original.svg`;
    const svgContent =
      '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300"><circle cx="150" cy="150" r="100" fill="#0D2C54"/></svg>';
    await putObject(key, svgContent, 'image/svg+xml');

    const asset = await withTenant(orgId, async (tx) => {
      return await tx.asset.create({
        data: {
          orgId,
          title: 'Kirkon Pyöreä Logo',
          description: 'Virallinen vektorigrafiikka pyöreästä kirkkologosta',
          format: 'svg',
          kind: 'logo',
          mimeType: 'image/svg+xml',
          s3OriginalKey: key,
          fileName: 'church-round.svg',
          fileSizeBytes: BigInt(svgContent.length),
          isBrandAsset: true,
          tags: ['logo', 'vektori', 'sininen'],
          status: 'published',
        },
      });
    });
    sampleAssetId = asset.id;
  });

  afterAll(async () => {
    await app.close();
  });

  // Helper to extract JSON-RPC response from SSE stream or JSON
  function parseMcpResponse(body: string) {
    const dataLine = body.split('\n').find((l) => l.startsWith('data: '));
    if (dataLine) {
      return JSON.parse(dataLine.slice(6));
    }
    return JSON.parse(body);
  }

  // 1. Discovery & Protocol Handshake
  describe('Protocol Discovery & Authentication', () => {
    it('serves RFC 9728 protected resource metadata at /.well-known/oauth-protected-resource/mcp', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/.well-known/oauth-protected-resource/mcp',
      });

      expect(res.statusCode).toBe(200);
      const json = res.json();
      expect(json.resource).toContain('/mcp');
      expect(json.scopes_supported).toEqual(['viewer', 'uploader', 'editor', 'admin', 'mcp']);
      expect(json.authorization_servers).toBeDefined();
    });

    it('serves RFC 8414 authorization server metadata at /.well-known/oauth-authorization-server', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/.well-known/oauth-authorization-server',
      });

      expect(res.statusCode).toBe(200);
      const json = res.json();
      expect(json.authorization_endpoint).toContain('/oauth/authorize');
      expect(json.token_endpoint).toContain('/oauth/token');
      expect(json.code_challenge_methods_supported).toContain('S256');
    });

    it('relays GET /oauth/authorize to Tunnus OIDC preserving PKCE parameters and adding resource', async () => {
      const res = await app.inject({
        method: 'GET',
        url: '/oauth/authorize?response_type=code&client_id=valopankki-mcp-client&redirect_uri=http%3A%2F%2Flocalhost%3A9999%2Fcallback&code_challenge=xyz789&code_challenge_method=S256&state=state_abc&scope=viewer',
      });

      expect(res.statusCode).toBe(302);
      const targetUrl = new URL(res.headers.location as string);
      expect(targetUrl.pathname).toBe('/auth');
      expect(targetUrl.searchParams.get('client_id')).toBe('valopankki-mcp-client');
      expect(targetUrl.searchParams.get('redirect_uri')).toBe('http://localhost:9999/callback');
      expect(targetUrl.searchParams.get('code_challenge')).toBe('xyz789');
      expect(targetUrl.searchParams.get('code_challenge_method')).toBe('S256');
      expect(targetUrl.searchParams.get('state')).toBe('state_abc');
      expect(targetUrl.searchParams.get('resource')).toContain('/mcp');
    });

    it('responds to HEAD /mcp with 200 OK', async () => {
      const res = await app.inject({
        method: 'HEAD',
        url: '/mcp',
      });
      expect(res.statusCode).toBe(200);
    });

    it('rejects GET /mcp and DELETE /mcp with 405 Method Not Allowed', async () => {
      const getRes = await app.inject({ method: 'GET', url: '/mcp' });
      expect(getRes.statusCode).toBe(405);

      const delRes = await app.inject({ method: 'DELETE', url: '/mcp' });
      expect(delRes.statusCode).toBe(405);
    });

    it('rejects unauthenticated POST /mcp with 401 and WWW-Authenticate RFC 9728 challenge', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/mcp',
        payload: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
      });

      expect(res.statusCode).toBe(401);
      const authHeader = res.headers['www-authenticate'] as string;
      expect(authHeader).toContain('Bearer resource_metadata=');
      expect(authHeader).toContain('error="invalid_token"');
    });

    it('rejects token for unauthorized parish with 403 Forbidden', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/mcp',
        headers: {
          authorization: `Bearer ${unauthorizedParishToken}`,
          'x-parish-slug': 'riihimaki',
        },
        payload: { jsonrpc: '2.0', id: 1, method: 'tools/list' },
      });

      expect(res.statusCode).toBe(403);
      const authHeader = res.headers['www-authenticate'] as string;
      expect(authHeader).toContain('insufficient_scope');
    });
  });

  // 2. Viewer Tools & Mandatory Usage Logging
  describe('Viewer Rights & Mandatory Usage Logging', () => {
    it('lists viewer tools and omits or restricts higher-level mutation tools', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/mcp',
        headers: {
          authorization: `Bearer ${viewerToken}`,
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        payload: {
          jsonrpc: '2.0',
          id: 1,
          method: 'tools/list',
          params: {},
        },
      });

      expect(res.statusCode).toBe(200);
      const msg = parseMcpResponse(res.body);
      expect(msg.result).toBeDefined();

      const toolNames = msg.result.tools.map((t: { name: string }) => t.name);
      expect(toolNames).toContain('valopankki_search_assets');
      expect(toolNames).toContain('valopankki_get_brand_kit');
      expect(toolNames).toContain('valopankki_get_asset_download_url');
      expect(toolNames).toContain('valopankki_list_recent_usage');
      // Viewer is for browsing only: should NOT have use_asset, upload or delete tools
      expect(toolNames).not.toContain('valopankki_use_asset');
      expect(toolNames).not.toContain('valopankki_upload_asset');
      expect(toolNames).not.toContain('valopankki_delete_asset');
    });

    it('restricts viewer from downloading original full masters via valopankki_get_asset_download_url', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/mcp',
        headers: {
          authorization: `Bearer ${viewerToken}`,
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        payload: {
          jsonrpc: '2.0',
          id: 4,
          method: 'tools/call',
          params: {
            name: 'valopankki_get_asset_download_url',
            arguments: {
              asset_id: sampleAssetId,
              variant: 'original',
              purpose: 'Unauthorized Full Master Attempt',
            },
          },
        },
      });

      expect(res.statusCode).toBe(200);
      const msg = parseMcpResponse(res.body);
      expect(msg.result.isError).toBe(true);
      expect(msg.result.content[0].text).toContain(
        'browsing only and may only download smaller preview variants (thumb_320)',
      );
    });

    it('allows viewer to download smaller thumb_320 preview and logs to AssetUsageLog', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/mcp',
        headers: {
          authorization: `Bearer ${viewerToken}`,
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        payload: {
          jsonrpc: '2.0',
          id: 5,
          method: 'tools/call',
          params: {
            name: 'valopankki_get_asset_download_url',
            arguments: {
              asset_id: sampleAssetId,
              variant: 'thumb_320',
              purpose: 'Browsing thumbnail preview',
              tracked_download: true,
            },
          },
        },
      });

      expect(res.statusCode).toBe(200);
      const msg = parseMcpResponse(res.body);
      const toolResult = JSON.parse(msg.result.content[0].text);

      expect(toolResult.url).toBeDefined();
      expect(toolResult.variant).toBe('thumb_320');
      expect(toolResult.usageLogId).toBeDefined();

      // Verify that AssetUsageLog was written to DB
      const logInDb = await withTenant(orgId, async (tx) => {
        return tx.assetUsageLog.findUnique({
          where: { id: toolResult.usageLogId },
        });
      });

      expect(logInDb).not.toBeNull();
      expect(logInDb?.channel).toBe('mcp_download_url');
      expect(logInDb?.canvaDesignTitle).toContain('Browsing thumbnail preview');
    });
  });

  // 3. User Rights (Between Uploader and Viewer)
  describe('Standard User Rights (valopankki-*-user)', () => {
    it('lists user tools including valopankki_use_asset, but omits valopankki_upload_asset', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/mcp',
        headers: {
          authorization: `Bearer ${userToken}`,
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        payload: {
          jsonrpc: '2.0',
          id: 10,
          method: 'tools/list',
          params: {},
        },
      });

      expect(res.statusCode).toBe(200);
      const msg = parseMcpResponse(res.body);
      const toolNames = msg.result.tools.map((t: { name: string }) => t.name);

      expect(toolNames).toContain('valopankki_use_asset');
      expect(toolNames).toContain('valopankki_get_asset_download_url');
      expect(toolNames).not.toContain('valopankki_upload_asset');
    });

    it('allows user to download full-resolution original master via valopankki_get_asset_download_url', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/mcp',
        headers: {
          authorization: `Bearer ${userToken}`,
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        payload: {
          jsonrpc: '2.0',
          id: 11,
          method: 'tools/call',
          params: {
            name: 'valopankki_get_asset_download_url',
            arguments: {
              asset_id: sampleAssetId,
              variant: 'original',
              purpose: 'AI Bulletin Header Full Resolution',
              tracked_download: true,
            },
          },
        },
      });

      expect(res.statusCode).toBe(200);
      const msg = parseMcpResponse(res.body);
      const toolResult = JSON.parse(msg.result.content[0].text);

      expect(toolResult.url).toBeDefined();
      expect(toolResult.variant).toBe('original');
      expect(toolResult.usageLogId).toBeDefined();
    });

    it('allows user to execute valopankki_use_asset with explicit AI agent attribution and logging', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/mcp',
        headers: {
          authorization: `Bearer ${userToken}`,
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        payload: {
          jsonrpc: '2.0',
          id: 12,
          method: 'tools/call',
          params: {
            name: 'valopankki_use_asset',
            arguments: {
              asset_id: sampleAssetId,
              agent_name: 'Antigravity Creative Assistant',
              purpose: 'Sunday Liturgy Leaflet Cover in Canva',
              target_platform: 'Canva',
            },
          },
        },
      });

      expect(res.statusCode).toBe(200);
      const msg = parseMcpResponse(res.body);
      const toolResult = JSON.parse(msg.result.content[0].text);

      expect(toolResult.usageLogId).toBeDefined();
      expect(toolResult.asset.downloadUrl).toBeDefined();

      // Verify log in DB
      const logInDb = await withTenant(orgId, async (tx) => {
        return tx.assetUsageLog.findUnique({
          where: { id: toolResult.usageLogId },
        });
      });

      expect(logInDb).not.toBeNull();
      expect(logInDb?.channel).toBe('mcp');
      expect(logInDb?.canvaDesignTitle).toContain('[Antigravity Creative Assistant -> Canva]');
    });
  });

  // 3. Uploader Tools & Automated Sharp Variant Pipeline
  describe('Uploader Rights & Binary Processing', () => {
    it('executes valopankki_upload_asset under uploader rights and triggers sharp variants', async () => {
      // 100x100 PNG buffer base64
      const pngBase64 =
        'iVBORw0KGgoAAAANSUhEUgAAAGQAAABkCAYAAABw4pVUAAAACXBIWXMAAAPoAAAD6AG1e1JrAAABkElEQVR4nO3YMRHEQBDEQBNYJoJj/lT8LF4TKJjcpT4n+xzv196ZBo/9Ae0N5IYfQn8IPkIg+OEDwY8dCH7gQPCjBoIfMhD8eIHgBwsEP1Ig+GECGYhxA+t0go8QCH74QPBjB4IfOBD8qIHghwwEP14g+MECwY8UCH6YQAZi3MA6neAjBIIfPhD82IHgBw4EP2og+CEDwY8XCH6wQPAjBYIfJpCBGDewTif4CIHghw8EP3Yg+IEDwY8aCH7IQPDjBYIfLBD8SIHghwlkIMYNrNMJPkIg+OEDwY8dCH7gQPCjBoIfMhD8eIHgBwsEP1Ig+GECGYhxA+t0go8QCH74QPBjB4IfOBD8qIHghwwEP14g+MECwY8UCH6YQAZi3MA6neAjBIIfPhD82IHgBw4EP2og+CEDwY8XCH6wQPAjBYIfJpCBGDewTif4CIHghw8EP3Yg+IEDwY8aCH7IQPDjBYIfLBD8SIHghwlkIMYNrNMJPkIg+OEDwY8dCH7gQPCjBoIfMhD8eIHgBwsEP9I/9wPZXHBFSAAWbgAAAABJRU5ErkJggg==';

      const res = await app.inject({
        method: 'POST',
        url: '/mcp',
        headers: {
          authorization: `Bearer ${uploaderToken}`,
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        payload: {
          jsonrpc: '2.0',
          id: 6,
          method: 'tools/call',
          params: {
            name: 'valopankki_upload_asset',
            arguments: {
              title: 'Nuorten Ilta Banneri',
              file_type: 'graphic',
              filename: 'youth-banner.png',
              content_base64: pngBase64,
              description: 'AI Generated youth night banner',
              tags: ['nuoret', 'banneri'],
            },
          },
        },
      });

      expect(res.statusCode).toBe(200);
      const msg = parseMcpResponse(res.body);
      const toolResult = JSON.parse(msg.result.content[0].text);

      expect(toolResult.assetId).toBeDefined();
      expect(toolResult.variantsGenerated).toBeGreaterThanOrEqual(1);

      // Verify variants exist in DB
      const assetWithVariants = await withTenant(orgId, async (tx) => {
        return tx.asset.findUnique({
          where: { id: toolResult.assetId },
          include: { variants: true },
        });
      });

      expect(assetWithVariants).not.toBeNull();
      expect(assetWithVariants?.variants.length).toBeGreaterThan(0);
      expect(assetWithVariants?.variants.some((v) => v.variantType === 'thumb_320')).toBe(true);
    });
  });

  // 4. Editor & Admin Tools
  describe('Editor & Admin RBAC Enforcement', () => {
    it('allows editor to tag an asset with valopankki_tag_asset', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/mcp',
        headers: {
          authorization: `Bearer ${editorToken}`,
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        payload: {
          jsonrpc: '2.0',
          id: 7,
          method: 'tools/call',
          params: {
            name: 'valopankki_tag_asset',
            arguments: {
              asset_id: sampleAssetId,
              add_tags: ['pääsiäinen', 'kevät'],
              description: 'Päivitetty kuvaus kirkkologosta',
            },
          },
        },
      });

      expect(res.statusCode).toBe(200);
      const msg = parseMcpResponse(res.body);
      const toolResult = JSON.parse(msg.result.content[0].text);
      expect(toolResult.tags).toContain('pääsiäinen');
      expect(toolResult.description).toBe('Päivitetty kuvaus kirkkologosta');
    });

    it('allows admin to delete an asset with valopankki_delete_asset', async () => {
      // First create a throwaway asset to delete
      const throwawayKey = `${orgId}/assets/throwaway/original.png`;
      await putObject(throwawayKey, 'dummy', 'image/png');
      const throwaway = await withTenant(orgId, async (tx) => {
        return tx.asset.create({
          data: {
            orgId,
            title: 'Poistettava kuva',
            format: 'png',
            kind: 'graphic',
            mimeType: 'image/png',
            s3OriginalKey: throwawayKey,
            fileName: 'del.png',
            fileSizeBytes: BigInt(5),
            status: 'published',
          },
        });
      });

      const res = await app.inject({
        method: 'POST',
        url: '/mcp',
        headers: {
          authorization: `Bearer ${adminToken}`,
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        payload: {
          jsonrpc: '2.0',
          id: 8,
          method: 'tools/call',
          params: {
            name: 'valopankki_delete_asset',
            arguments: { asset_id: throwaway.id },
          },
        },
      });

      expect(res.statusCode).toBe(200);
      const msg = parseMcpResponse(res.body);
      const toolResult = JSON.parse(msg.result.content[0].text);
      expect(toolResult.success).toBe(true);

      // Verify gone from DB
      const check = await withTenant(orgId, async (tx) => {
        return tx.asset.findUnique({ where: { id: throwaway.id } });
      });
      expect(check).toBeNull();
    });
  });

  // 6. Download Start Redirect Endpoint
  describe('Download Start Endpoint Tracking', () => {
    it('rejects viewer from downloading original master with 403 Forbidden', async () => {
      const res = await app.inject({
        method: 'GET',
        url: `/api/v1/assets/${sampleAssetId}/download-start?variant=original&purpose=Viewer%20Attempt`,
        headers: {
          authorization: `Bearer ${viewerToken}`,
        },
      });

      expect(res.statusCode).toBe(403);
      expect(res.json().code).toBe('INSUFFICIENT_RIGHTS');
    });

    it('allows viewer to download smaller thumb_320 preview via download-start and redirects', async () => {
      const res = await app.inject({
        method: 'GET',
        url: `/api/v1/assets/${sampleAssetId}/download-start?variant=thumb_320&purpose=Viewer%20Preview`,
        headers: {
          authorization: `Bearer ${viewerToken}`,
        },
      });

      expect(res.statusCode).toBe(302);
      expect(res.headers.location).toBeDefined();
    });

    it('allows user to download original master, records download_started in AssetUsageLog and redirects (302)', async () => {
      const res = await app.inject({
        method: 'GET',
        url: `/api/v1/assets/${sampleAssetId}/download-start?variant=original&purpose=E2E%20User%20Download`,
        headers: {
          authorization: `Bearer ${userToken}`,
        },
      });

      expect(res.statusCode).toBe(302);
      expect(res.headers.location).toBeDefined();

      // Verify download_started log in database
      const logs = await withTenant(orgId, async (tx) => {
        return tx.assetUsageLog.findMany({
          where: { assetId: sampleAssetId, channel: 'mcp_download' },
          orderBy: { timestamp: 'desc' },
          take: 1,
        });
      });

      expect(logs.length).toBe(1);
      expect(logs[0]?.canvaDesignTitle).toContain('E2E User Download');
    });
  });
});
