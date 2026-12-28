import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { prisma, withTenant } from './db.js';
import { ensureBucket } from './storage.js';
import {
  EMAIL_MARK,
  GENERIC_ERROR_MESSAGE,
  McpAppError,
  PHONE_MARK,
  assertNoMarkers,
  maskPersonalText,
  personReference,
  safeErrorMessage,
} from './mcp/personal.js';

// Personal values that must never reach the AI, whatever the role or the call.
const PERSONAL_VALUES = [
  'Maija Meikäläinen',
  'Pekka Designer',
  'maija.meikalainen@example.test',
  'Liisa Lähettäjä',
  'liisa.lahettaja@example.test',
  'maija@example.test',
  '040 123 4567',
  'Matti Mallikas',
];

const PERSON_REF = /person:[0-9A-HJKMNP-TV-Z]{8}/;

describe('Personal data stays away from the AI: pure helpers', () => {
  it('masks e-mail addresses and phone numbers in free text but leaves dates alone', () => {
    const masked = maskPersonalText(
      'Kuva: maija@example.test, puh. 040 123 4567 tai +358 40 123 4567, pvm 28.12.2026 klo 10:00',
    );
    expect(masked).toContain(EMAIL_MARK);
    expect(masked).toContain(PHONE_MARK);
    expect(masked).not.toContain('maija@example.test');
    expect(masked).not.toContain('040 123 4567');
    expect(masked).toContain('28.12.2026');
    expect(maskPersonalText(null)).toBeNull();
    expect(maskPersonalText('2026-12-28 10:00:00')).toBe('2026-12-28 10:00:00');
  });

  it('refuses text that holds a marker, so a masked copy never overwrites the real value', () => {
    expect(() => assertNoMarkers(`Kuvaaja ${EMAIL_MARK}`)).toThrow(McpAppError);
    expect(() => assertNoMarkers(undefined, `soitto ${PHONE_MARK}`)).toThrow(McpAppError);
    expect(() => assertNoMarkers('Kuvaaja Maija', null)).not.toThrow();
  });

  it('shows only the app’s own error messages to the AI', () => {
    expect(safeErrorMessage(new McpAppError('Asset not found'))).toBe('Asset not found');
    expect(safeErrorMessage(new Error('duplicate key: maija@example.test'))).toBe(
      GENERIC_ERROR_MESSAGE,
    );
    expect(safeErrorMessage('select * from users where email = ...')).toBe(GENERIC_ERROR_MESSAGE);
  });

  it('makes a stable person reference that depends on parish and person, and needs a secret', () => {
    const secret = '11'.repeat(32);
    const a = personReference(secret, 'riihimaki', 'user-1');
    expect(a).toMatch(PERSON_REF);
    expect(personReference(secret, 'riihimaki', 'user-1')).toBe(a);
    expect(personReference(secret, 'riihimaki', 'user-2')).not.toBe(a);
    expect(personReference(secret, 'tampere', 'user-1')).not.toBe(a);
    expect(personReference(undefined, 'riihimaki', 'user-1')).toBeNull();
  });
});

describe('Personal data stays away from the AI: MCP server', () => {
  let app: FastifyInstance;
  let orgId: string;
  let sharedAssetId: string;
  let personalAssetId: string;
  let draftAssetId: string;
  let namesPersonAssetId: string;
  let requestId = 0;

  const tokens = {
    viewer:
      'mock:sub-mcp-viewer:viewer@riihimaenseurakunta.fi:Viewer Agent:parish/riihimaki/valopankki-all-viewer',
    user: 'mock:sub-mcp-user:user@riihimaenseurakunta.fi:Standard User Agent:parish/riihimaki/valopankki-all-user',
    uploader:
      'mock:sub-mcp-uploader:uploader@riihimaenseurakunta.fi:Uploader Agent:parish/riihimaki/valopankki-all-uploader',
    editor:
      'mock:sub-mcp-editor:editor@riihimaenseurakunta.fi:Editor Agent:parish/riihimaki/valopankki-all-editor',
    admin:
      'mock:sub-mcp-admin:admin@riihimaenseurakunta.fi:Admin Agent:parish/riihimaki/valopankki-all-admin',
  } as const;

  // Every response body seen during the test, for the leak check.
  const seen: string[] = [];

  async function rpc(token: string, method: string, params: Record<string, unknown>) {
    requestId += 1;
    const res = await app.inject({
      method: 'POST',
      url: '/mcp',
      headers: {
        authorization: `Bearer ${token}`,
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
      },
      payload: { jsonrpc: '2.0', id: requestId, method, params },
    });
    seen.push(res.body);
    const dataLine = res.body.split('\n').find((l) => l.startsWith('data: '));
    const msg = JSON.parse(dataLine ? dataLine.slice(6) : res.body);
    return { status: res.statusCode, msg };
  }

  const callTool = (token: string, name: string, args: Record<string, unknown>) =>
    rpc(token, 'tools/call', { name, arguments: args });

  const readResource = (token: string, uri: string) => rpc(token, 'resources/read', { uri });

  beforeAll(async () => {
    process.env.RESOURCE_SPACE_CREDENTIAL_KEY ??= '11'.repeat(32);
    await ensureBucket();
    app = await buildApp();

    // Other test files run in parallel on the same database, so create-or-find without upsert races.
    const org =
      (await prisma.organization.findUnique({ where: { slug: 'riihimaki' } })) ??
      (await prisma.organization
        .create({ data: { name: 'Riihimäen seurakunta', slug: 'riihimaki' } })
        .catch(() => prisma.organization.findUniqueOrThrow({ where: { slug: 'riihimaki' } })));
    orgId = org.id;

    // The uploader's person row: the same row the MCP sign-in finds by sub.
    const uploaderData = {
      sub: 'sub-mcp-uploader',
      name: 'Liisa Lähettäjä',
      email: 'liisa.lahettaja@example.test',
    };
    const uploader =
      (await prisma.user.findUnique({ where: { sub: uploaderData.sub } })) ??
      (await prisma.user
        .create({ data: uploaderData })
        .catch(() => prisma.user.findUniqueOrThrow({ where: { sub: uploaderData.sub } })));

    const base = {
      orgId,
      format: 'svg',
      kind: 'graphic',
      mimeType: 'image/svg+xml',
      fileName: 'leak-test.svg',
      fileSizeBytes: BigInt(10),
      s3OriginalKey: `${orgId}/assets/personal-data-test/original.svg`,
    };

    // Shared picture with every personal field filled. Free text holds an address and a phone number.
    const shared = await withTenant(orgId, (tx) =>
      tx.asset.create({
        data: {
          ...base,
          title: 'Syksyn kirkkokuva',
          description: 'Kuvaaja puh. 040 123 4567, maija@example.test',
          tags: ['maija@example.test', 'kirkko'],
          status: 'published',
          uploaderId: uploader.id,
          photographer: 'Maija Meikäläinen',
          designerName: 'Pekka Designer',
          creatorEmail: 'maija.meikalainen@example.test',
        },
      }),
    );
    sharedAssetId = shared.id;

    // Another person's own picture, and a draft.
    const personal = await withTenant(orgId, (tx) =>
      tx.asset.create({
        data: {
          ...base,
          title: 'Oma kuva',
          status: 'published',
          isPersonal: true,
          uploaderId: uploader.id,
          photographer: 'Maija Meikäläinen',
        },
      }),
    );
    personalAssetId = personal.id;

    const draft = await withTenant(orgId, (tx) =>
      tx.asset.create({
        data: {
          ...base,
          title: 'Luonnos',
          status: 'draft',
          uploaderId: uploader.id,
          designerName: 'Pekka Designer',
        },
      }),
    );
    draftAssetId = draft.id;

    // A photo that shows a person: marked, so the AI sees no text of it.
    const marked = await withTenant(orgId, (tx) =>
      tx.asset.create({
        data: {
          ...base,
          title: 'Matti Mallikas alttarilla',
          description: 'Matti Mallikas puhuu',
          tags: ['Matti Mallikas'],
          status: 'published',
          uploaderId: uploader.id,
          namesPerson: true,
        },
      }),
    );
    namesPersonAssetId = marked.id;
  });

  afterAll(async () => {
    await app.close();
  });

  it('keeps every personal value out of every tool and resource, in every role', async () => {
    const svg = Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="#0D2C54"/></svg>',
    ).toString('base64');

    // Each role calls every tool it has, and every resource.
    for (const token of [
      tokens.viewer,
      tokens.user,
      tokens.uploader,
      tokens.editor,
      tokens.admin,
    ]) {
      await rpc(token, 'tools/list', {});
      await callTool(token, 'valopankki_search_assets', { limit: 100 });
      await callTool(token, 'valopankki_get_brand_kit', {});
      await callTool(token, 'valopankki_get_asset_download_url', {
        asset_id: sharedAssetId,
        variant: 'thumb_320',
        purpose: 'Maija Meikäläinen leaflet',
      });
      await callTool(token, 'valopankki_get_asset_download_url', {
        asset_id: personalAssetId,
        variant: 'thumb_320',
      });
      await callTool(token, 'valopankki_get_asset_download_url', {
        asset_id: draftAssetId,
        variant: 'thumb_320',
      });
      await callTool(token, 'valopankki_use_asset', {
        asset_id: sharedAssetId,
        agent_name: 'Test Agent',
        purpose: 'Maija Meikäläinen cover',
      });
      await callTool(token, 'valopankki_list_recent_usage', { limit: 100 });
      await callTool(token, 'valopankki_upload_asset', {
        title: 'Lähetetty kuva',
        file_type: 'svg',
        content_base64: svg,
        filename: 'leak-upload.svg',
        description: 'Kuvaaja maija@example.test, 040 123 4567',
      });
      await callTool(token, 'valopankki_tag_asset', {
        asset_id: sharedAssetId,
        add_tags: ['kuvaaja'],
        description: 'Kuvaaja puh. 040 123 4567',
      });
      await callTool(token, 'valopankki_update_brand_kit', {
        guidelines: `Yhteys ${EMAIL_MARK}`,
      });
      await callTool(token, 'valopankki_delete_asset', { asset_id: personalAssetId });
      await readResource(token, 'valopankki://brand-kit');
      await readResource(token, 'valopankki://collections');
      await readResource(token, `valopankki://assets/${sharedAssetId}`);
      await readResource(token, `valopankki://assets/${personalAssetId}`);
      await readResource(token, `valopankki://assets/${draftAssetId}`);
      await readResource(token, `valopankki://assets/${namesPersonAssetId}`);
      await callTool(token, 'valopankki_search_assets', { query: 'Matti', limit: 100 });
      await callTool(token, 'valopankki_search_assets', { tags: ['Matti Mallikas'], limit: 100 });
      await callTool(token, 'valopankki_get_asset_download_url', {
        asset_id: namesPersonAssetId,
        variant: 'thumb_320',
      });
    }

    const everything = seen.join('\n');
    for (const value of PERSONAL_VALUES) {
      expect(everything, `personal value leaked: ${value}`).not.toContain(value);
    }
    // No direct storage link may leave the app.
    expect(everything).not.toContain('X-Amz-');
  });

  it('masks e-mail addresses and phone numbers in what the AI sees', async () => {
    const detail = await readResource(tokens.user, `valopankki://assets/${sharedAssetId}`);
    const text = detail.msg.result.contents[0].text as string;
    expect(text).toContain(EMAIL_MARK);
    expect(text).toContain(PHONE_MARK);
  });

  it('gives an app address, not a storage link, and keeps the purpose out of it', async () => {
    const res = await callTool(tokens.user, 'valopankki_get_asset_download_url', {
      asset_id: sharedAssetId,
      variant: 'thumb_320',
      purpose: 'Sunday leaflet',
    });
    const body = JSON.parse(res.msg.result.content[0].text);
    expect(body.url).toContain(`/api/v1/assets/${sharedAssetId}/download-start?variant=thumb_320`);
    expect(body.url).not.toContain('purpose');
    expect(body.directS3Url).toBeUndefined();
  });

  it('shows another person’s own pictures and drafts to nobody', async () => {
    for (const token of [tokens.viewer, tokens.editor, tokens.admin]) {
      const detail = await readResource(token, `valopankki://assets/${personalAssetId}`);
      expect(detail.msg.error).toBeDefined();
      const draft = await readResource(token, `valopankki://assets/${draftAssetId}`);
      expect(draft.msg.error).toBeDefined();
    }
    const owner = await readResource(tokens.uploader, `valopankki://assets/${personalAssetId}`);
    expect(owner.msg.result).toBeDefined();
  });

  it('hides text of a photo marked as naming a person, and leaves it out of text search', async () => {
    const search = await callTool(tokens.viewer, 'valopankki_search_assets', {
      query: 'Matti',
      limit: 100,
    });
    const items = JSON.parse(search.msg.result.content[0].text).items as Array<{ id: string }>;
    expect(items.find((i) => i.id === namesPersonAssetId)).toBeUndefined();

    const detail = await readResource(tokens.user, `valopankki://assets/${namesPersonAssetId}`);
    const body = JSON.parse(detail.msg.result.contents[0].text);
    expect(body.title).toBe('[hidden: names a person]');
    expect(body.description).toBeNull();
    expect(body.tags).toEqual([]);
  });

  it('lets the AI set the names-a-person mark but not clear it', async () => {
    const cleared = await callTool(tokens.admin, 'valopankki_tag_asset', {
      asset_id: namesPersonAssetId,
      names_person: false,
    });
    expect(cleared.msg.result.isError).toBe(true);
    const row = await withTenant(orgId, (tx) =>
      tx.asset.findUnique({ where: { id: namesPersonAssetId }, select: { namesPerson: true } }),
    );
    expect(row?.namesPerson).toBe(true);

    const set = await callTool(tokens.editor, 'valopankki_tag_asset', {
      asset_id: sharedAssetId,
      names_person: true,
    });
    expect(set.msg.result.isError).toBeUndefined();
    const sharedRow = await withTenant(orgId, (tx) =>
      tx.asset.findUnique({ where: { id: sharedAssetId }, select: { namesPerson: true } }),
    );
    expect(sharedRow?.namesPerson).toBe(true);
  });

  it('refuses masked text written back, so a masked copy never overwrites a real value', async () => {
    const res = await callTool(tokens.editor, 'valopankki_tag_asset', {
      asset_id: sharedAssetId,
      description: `Kuvaaja ${EMAIL_MARK}`,
    });
    expect(res.msg.result.isError).toBe(true);
    expect(res.msg.result.content[0].text).toContain('masked marker');
  });

  it('refers to a user only by a person reference in the usage list', async () => {
    const res = await callTool(tokens.viewer, 'valopankki_list_recent_usage', { limit: 100 });
    const logs = JSON.parse(res.msg.result.content[0].text).logs as Array<{
      user: string | null;
      context?: unknown;
    }>;
    expect(logs.length).toBeGreaterThan(0);
    for (const log of logs) {
      expect(log.context).toBeUndefined();
      if (log.user !== null) expect(log.user).toMatch(PERSON_REF);
    }
  });
});
