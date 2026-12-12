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

    // An indefinite retention is represented explicitly as null.
    const indefiniteRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/personal/groups/${createdGroupId}`,
      headers: { authorization: USER_A_AUTH },
      payload: { retentionHours: null },
    });
    expect(indefiniteRes.statusCode).toBe(200);
    expect(indefiniteRes.json().retentionHours).toBeNull();

    const restoredRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/personal/groups/${createdGroupId}`,
      headers: { authorization: USER_A_AUTH },
      payload: { retentionHours: 48 },
    });
    expect(restoredRes.statusCode).toBe(200);
    expect(restoredRes.json().retentionHours).toBe(48);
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

  it('soft-deletes expired personal assets, hides them by default, and exposes them via includeDeleted/restore', async () => {
    // Update group default retention to 24h
    const patchRes = await app.inject({
      method: 'PATCH',
      url: `/api/v1/personal/groups/${createdGroupId}`,
      headers: { authorization: USER_A_AUTH },
      payload: { retentionHours: 24 },
    });
    expect(patchRes.statusCode).toBe(200);
    expect(patchRes.json().retentionHours).toBe(24);

    // Upload another personal capture (inherits 24h retention from group)
    const boundary = '----ValopankkiRetentionBoundary';
    const payload = Buffer.concat([
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="title"\r\n\r\nVanheneva kuva\r\n` +
          `--${boundary}\r\nContent-Disposition: form-data; name="kind"\r\n\r\nphoto\r\n` +
          `--${boundary}\r\nContent-Disposition: form-data; name="isPersonal"\r\n\r\ntrue\r\n` +
          `--${boundary}\r\nContent-Disposition: form-data; name="personalGroupId"\r\n\r\n${createdGroupId}\r\n` +
          `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="expire.png"\r\nContent-Type: image/png\r\n\r\n`,
      ),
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
    const expiredAsset = uploadRes.json();
    expect(expiredAsset.retentionHours).toBe(24);

    // Backdate createdAt by 48 hours so retention has elapsed
    await prisma.asset.update({
      where: { id: expiredAsset.id },
      data: { createdAt: new Date(Date.now() - 48 * 3600_000) },
    });

    try {
      // Default personal listing hides soft-deleted item
      const defaultList = await app.inject({
        method: 'GET',
        url: '/api/v1/assets?isPersonal=true',
        headers: { authorization: USER_A_AUTH },
      });
      expect(defaultList.statusCode).toBe(200);
      expect(defaultList.json().items.some((a: { id: string }) => a.id === expiredAsset.id)).toBe(
        false,
      );

      // Filter with includeDeleted=true finds it with status pending_deletion
      const deletedList = await app.inject({
        method: 'GET',
        url: '/api/v1/assets?isPersonal=true&includeDeleted=true',
        headers: { authorization: USER_A_AUTH },
      });
      expect(deletedList.statusCode).toBe(200);
      const found = deletedList.json().items.find((a: { id: string }) => a.id === expiredAsset.id);
      expect(found).toBeDefined();
      expect(found.status).toBe('pending_deletion');

      // Restore brings it back to published
      const restoreRes = await app.inject({
        method: 'POST',
        url: `/api/v1/assets/${expiredAsset.id}/restore`,
        headers: { authorization: USER_A_AUTH },
      });
      expect(restoreRes.statusCode).toBe(200);
      expect(restoreRes.json().status).toBe('published');

      const afterRestore = await app.inject({
        method: 'GET',
        url: '/api/v1/assets?isPersonal=true',
        headers: { authorization: USER_A_AUTH },
      });
      expect(afterRestore.json().items.some((a: { id: string }) => a.id === expiredAsset.id)).toBe(
        true,
      );
    } finally {
      await prisma.asset.delete({ where: { id: expiredAsset.id } }).catch(() => {});
    }
  });
});
