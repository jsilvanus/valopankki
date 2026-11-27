import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import { buildApp } from './app.js';
import { prisma } from './db.js';
import { ensureBucket } from './storage.js';

const USER_A_AUTH =
  'Bearer mock:sub-user-a:user-a@riihimaenseurakunta.fi:Kuvaaja A:parish/riihimaki/valopankki-all-uploader';
const USER_B_AUTH =
  'Bearer mock:sub-user-b:user-b@riihimaenseurakunta.fi:Kuvaaja B:parish/riihimaki/valopankki-all-uploader';

// Minimal 1x1 PNG buffer
const TINY_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

describe('Personal Groups & Omat Capture Workspace', () => {
  let app: FastifyInstance;
  let createdGroupId: string | null = null;
  let createdAssetId: string | null = null;

  beforeAll(async () => {
    await ensureBucket();
    app = await buildApp();
    await app.ready();
  });

  afterAll(async () => {
    if (createdAssetId) {
      await prisma.asset.delete({ where: { id: createdAssetId } }).catch(() => {});
    }
    if (createdGroupId) {
      await prisma.personalGroup.delete({ where: { id: createdGroupId } }).catch(() => {});
    }
    await app.close();
  });

  it('creates and lists personal groups scoped to the authenticated user', async () => {
    const createRes = await app.inject({
      method: 'POST',
      url: '/api/v1/personal/groups',
      headers: { authorization: USER_A_AUTH },
      payload: { name: 'Konfirmaatio 2026', retentionHours: 48 },
    });

    expect(createRes.statusCode).toBe(201);
    const group = createRes.json();
    expect(group.name).toBe('Konfirmaatio 2026');
    expect(group.retentionHours).toBe(48);
    createdGroupId = group.id;

    const listARes = await app.inject({
      method: 'GET',
      url: '/api/v1/personal/groups',
      headers: { authorization: USER_A_AUTH },
    });
    expect(listARes.statusCode).toBe(200);
    expect(listARes.json().items.some((g: { id: string }) => g.id === createdGroupId)).toBe(true);

    // User B cannot see User A's personal group
    const listBRes = await app.inject({
      method: 'GET',
      url: '/api/v1/personal/groups',
      headers: { authorization: USER_B_AUTH },
    });
    expect(listBRes.statusCode).toBe(200);
    expect(listBRes.json().items.some((g: { id: string }) => g.id === createdGroupId)).toBe(false);
  });

  it('uploads a personal capture, hides it from shared library/Canva, and publishes it', async () => {
    const boundary = '----ValopankkiTestBoundary';
    const bodyParts = [
      `--${boundary}\r\nContent-Disposition: form-data; name="title"\r\n\r\nPikakuva konfirmaatiosta\r\n`,
      `--${boundary}\r\nContent-Disposition: form-data; name="kind"\r\n\r\nphoto\r\n`,
      `--${boundary}\r\nContent-Disposition: form-data; name="isPersonal"\r\n\r\ntrue\r\n`,
      `--${boundary}\r\nContent-Disposition: form-data; name="personalGroupId"\r\n\r\n${createdGroupId}\r\n`,
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="snap.png"\r\nContent-Type: image/png\r\n\r\n`,
    ];
    const payload = Buffer.concat([
      Buffer.from(bodyParts.join('')),
      TINY_PNG,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);

    const uploadRes = await app.inject({
      method: 'POST',
      url: '/api/v1/assets/upload',
      headers: {
        authorization: USER_A_AUTH,
        'content-type': `multipart/form-data; boundary=${boundary}`,
      },
      payload,
    });

    expect(uploadRes.statusCode).toBe(200);
    const uploaded = uploadRes.json();
    expect(uploaded.isPersonal).toBe(true);
    expect(uploaded.personalGroupId).toBe(createdGroupId);
    expect(uploaded.sequenceNumber).toBeTruthy();
    createdAssetId = uploaded.id;

    // Visible in User A's personal assets
    const personalList = await app.inject({
      method: 'GET',
      url: '/api/v1/assets?isPersonal=true',
      headers: { authorization: USER_A_AUTH },
    });
    expect(personalList.statusCode).toBe(200);
    expect(personalList.json().items.some((a: { id: string }) => a.id === createdAssetId)).toBe(
      true,
    );

    // Hidden from User B's personal assets, shared library, and Canva API
    const userBPersonal = await app.inject({
      method: 'GET',
      url: '/api/v1/assets?isPersonal=true',
      headers: { authorization: USER_B_AUTH },
    });
    expect(userBPersonal.json().items.some((a: { id: string }) => a.id === createdAssetId)).toBe(
      false,
    );

    const sharedList = await app.inject({
      method: 'GET',
      url: '/api/v1/assets?isPersonal=false',
      headers: { authorization: USER_B_AUTH },
    });
    expect(sharedList.json().items.some((a: { id: string }) => a.id === createdAssetId)).toBe(
      false,
    );

    const canvaList = await app.inject({
      method: 'GET',
      url: '/api/canva/v1/assets',
      headers: { authorization: USER_B_AUTH },
    });
    expect(canvaList.json().items.some((a: { id: string }) => a.id === createdAssetId)).toBe(false);

    // Publish to shared library
    const publishRes = await app.inject({
      method: 'POST',
      url: `/api/v1/assets/${createdAssetId}/publish`,
      headers: { authorization: USER_A_AUTH },
    });
    expect(publishRes.statusCode).toBe(200);
    expect(publishRes.json().isPersonal).toBe(false);

    // Now visible in shared library
    const sharedAfter = await app.inject({
      method: 'GET',
      url: '/api/v1/assets?isPersonal=false',
      headers: { authorization: USER_B_AUTH },
    });
    expect(sharedAfter.json().items.some((a: { id: string }) => a.id === createdAssetId)).toBe(
      true,
    );
  });
});
