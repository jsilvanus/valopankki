import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import { randomUUID } from 'node:crypto';
import { buildApp } from './app.js';
import { prisma } from './db.js';
import { ensureBucket } from './storage.js';

const OTHER = `Bearer mock:sub-cam-other-${Date.now()}:other@riihimaenseurakunta.fi:Kuvaaja Muu:parish/riihimaki/valopankki-all-uploader`;
const OWNER = `Bearer mock:sub-cam-owner-${Date.now()}:owner@riihimaenseurakunta.fi:Kuvaaja Oma:parish/riihimaki/valopankki-all-uploader`;

/** A multipart body with the parts in the given order, as a browser sends them. */
function multipart(
  parts: Array<
    { name: string; value: string } | { name: string; file: Buffer; filename: string; type: string }
  >,
) {
  const boundary = `----vp${randomUUID()}`;
  const chunks: Buffer[] = [];
  for (const part of parts) {
    if ('file' in part) {
      chunks.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${part.name}"; filename="${part.filename}"\r\nContent-Type: ${part.type}\r\n\r\n`,
        ),
        part.file,
        Buffer.from('\r\n'),
      );
    } else {
      chunks.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="${part.name}"\r\n\r\n${part.value}\r\n`,
        ),
      );
    }
  }
  chunks.push(Buffer.from(`--${boundary}--\r\n`));
  return { body: Buffer.concat(chunks), contentType: `multipart/form-data; boundary=${boundary}` };
}

describe('Camera photos and uploads against real object storage', { timeout: 60_000 }, () => {
  let app: FastifyInstance;
  let foreignGroupId: string;
  const createdAssetIds: string[] = [];
  const createdGroupIds: string[] = [];
  let phonePhoto: Buffer;

  beforeAll(async () => {
    await ensureBucket();
    app = await buildApp();
    await app.ready();
    // A phone-sized photo of several megabytes, with detail that does not compress well.
    const width = 4000;
    const height = 3000;
    const noise = Buffer.alloc(width * height * 3);
    for (let i = 0; i < noise.length; i += 1) noise[i] = (i * 2654435761) % 256;
    phonePhoto = await sharp(noise, { raw: { width, height, channels: 3 } })
      .jpeg({ quality: 95 })
      .toBuffer();
    // The photo must be several megabytes, as a phone's is.
    expect(phonePhoto.length).toBeGreaterThan(3_000_000);
    // Another person's folder, which the owner must never file a photo into.
    const other = await prisma.user.upsert({
      where: { sub: `sub-cam-other-${Date.now()}` },
      update: {},
      create: { sub: `sub-cam-other-${Date.now()}`, name: 'Muu' },
    });
    const group = await prisma.personalGroup.create({
      data: { userId: other.id, name: 'Toisen kansio', retentionHours: 72 },
    });
    foreignGroupId = group.id;
    createdGroupIds.push(group.id);
  });

  afterAll(async () => {
    if (createdAssetIds.length) {
      await prisma.assetVariant.deleteMany({ where: { assetId: { in: createdAssetIds } } });
      await prisma.asset.deleteMany({ where: { id: { in: createdAssetIds } } });
    }
    if (createdGroupIds.length) {
      await prisma.personalGroup.deleteMany({ where: { id: { in: createdGroupIds } } });
    }
    await prisma.user.deleteMany({ where: { sub: { startsWith: 'sub-cam-' } } });
    await app.close();
  });

  it('files a camera photo in the own folder, whatever folder was sent, and gives a preview that loads', async () => {
    // The file comes first and the camera marker last, as the page sends them.
    const { body, contentType } = multipart([
      { name: 'file', file: phonePhoto, filename: 'shutter.jpg', type: 'image/jpeg' },
      { name: 'title', value: 'Pikakuva #001' },
      { name: 'kind', value: 'photo' },
      { name: 'isPersonal', value: 'true' },
      { name: 'personalGroupId', value: foreignGroupId },
      { name: 'captureSource', value: 'camera' },
    ]);
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/assets/upload',
      headers: { authorization: OWNER, 'content-type': contentType },
      payload: body,
    });
    expect(res.statusCode).toBe(200);
    const asset = res.json();
    createdAssetIds.push(asset.id);
    createdGroupIds.push(asset.personalGroupId);

    expect(asset.isPersonal).toBe(true);
    expect(asset.personalGroupId).not.toBe(foreignGroupId);
    const own = await prisma.personalGroup.findUnique({ where: { id: asset.personalGroupId } });
    expect(own?.name).toBe('Oma kansio');

    // The preview is a real image, served through the API to its owner, not a placeholder.
    expect(asset.previewUrl).toBe(`/api/v1/assets/${asset.id}/preview`);
    const preview = await app.inject({
      method: 'GET',
      url: asset.previewUrl,
      headers: { authorization: OWNER },
    });
    expect(preview.statusCode).toBe(200);
    expect(preview.headers['content-type']).toMatch(/image\//);
    expect(preview.rawPayload.byteLength).toBeGreaterThan(0);

    // Another person cannot see the personal photo's preview.
    const other = await app.inject({
      method: 'GET',
      url: asset.previewUrl,
      headers: { authorization: OTHER },
    });
    expect(other.statusCode).toBe(404);
  });

  it("a personal upload that names another person's folder is not filed there", async () => {
    const { body, contentType } = multipart([
      { name: 'file', file: phonePhoto, filename: 'tiedosto.jpg', type: 'image/jpeg' },
      { name: 'title', value: 'Tiedosto' },
      { name: 'kind', value: 'photo' },
      { name: 'isPersonal', value: 'true' },
      { name: 'personalGroupId', value: foreignGroupId },
    ]);
    const res = await app.inject({
      method: 'POST',
      url: '/api/v1/assets/upload',
      headers: { authorization: OWNER, 'content-type': contentType },
      payload: body,
    });
    expect(res.statusCode).toBe(200);
    const asset = res.json();
    createdAssetIds.push(asset.id);
    expect(asset.personalGroupId).toBeNull();
  });

  it('the preview appears in the list response too', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/v1/assets?isPersonal=true',
      headers: { authorization: OWNER },
    });
    expect(res.statusCode).toBe(200);
    const items = res.json().items as Array<{ id: string; previewUrl: string | null }>;
    const mine = items.find((a) => a.id === createdAssetIds[0]);
    expect(mine?.previewUrl).toBeTruthy();
  });

  it('a user may take a camera photo and upload a file into their own folder, but not into another folder', async () => {
    const user =
      'Bearer mock:sub-cam-user:user@riihimaenseurakunta.fi:Kayttaja:parish/riihimaki/valopankki-all-user';
    const camera = multipart([
      { name: 'file', file: phonePhoto, filename: 'shutter.jpg', type: 'image/jpeg' },
      { name: 'title', value: 'Pikakuva user' },
      { name: 'kind', value: 'photo' },
      { name: 'isPersonal', value: 'true' },
      { name: 'personalGroupId', value: foreignGroupId },
      { name: 'captureSource', value: 'camera' },
    ]);
    const cameraRes = await app.inject({
      method: 'POST',
      url: '/api/v1/assets/upload',
      headers: { authorization: user, 'content-type': camera.contentType },
      payload: camera.body,
    });
    expect(cameraRes.statusCode).toBe(200);
    const asset = cameraRes.json();
    createdAssetIds.push(asset.id);
    createdGroupIds.push(asset.personalGroupId);
    expect(asset.personalGroupId).not.toBe(foreignGroupId);

    // An ordinary file goes into the own folder too, but not into someone else's.
    const file = multipart([
      { name: 'file', file: phonePhoto, filename: 'x.jpg', type: 'image/jpeg' },
      { name: 'title', value: 'Tiedosto user' },
      { name: 'isPersonal', value: 'true' },
    ]);
    const fileRes = await app.inject({
      method: 'POST',
      url: '/api/v1/assets/upload',
      headers: { authorization: user, 'content-type': file.contentType },
      payload: file.body,
    });
    expect(fileRes.statusCode).toBe(200);
    createdAssetIds.push(fileRes.json().id);
    createdGroupIds.push(fileRes.json().personalGroupId);
    expect(fileRes.json().personalGroupId).not.toBe(foreignGroupId);

    const foreign = multipart([
      { name: 'file', file: phonePhoto, filename: 'y.jpg', type: 'image/jpeg' },
      { name: 'title', value: 'Toisen kansioon user' },
      { name: 'isPersonal', value: 'true' },
      { name: 'personalGroupId', value: foreignGroupId },
    ]);
    const foreignRes = await app.inject({
      method: 'POST',
      url: '/api/v1/assets/upload',
      headers: { authorization: user, 'content-type': foreign.contentType },
      payload: foreign.body,
    });
    expect(foreignRes.statusCode).toBe(403);
    expect(foreignRes.json().code).toBe('INSUFFICIENT_RIGHTS');
  });

  it('a viewer may take a camera photo and upload a file into their own folder, and never a shared one', async () => {
    const viewer =
      'Bearer mock:sub-cam-viewer:viewer@riihimaenseurakunta.fi:Katselija:parish/riihimaki/valopankki-all-viewer';

    const camera = multipart([
      { name: 'file', file: phonePhoto, filename: 'shutter.jpg', type: 'image/jpeg' },
      { name: 'title', value: 'Pikakuva viewer' },
      { name: 'kind', value: 'photo' },
      { name: 'isPersonal', value: 'true' },
      { name: 'personalGroupId', value: foreignGroupId },
      { name: 'captureSource', value: 'camera' },
    ]);
    const cameraRes = await app.inject({
      method: 'POST',
      url: '/api/v1/assets/upload',
      headers: { authorization: viewer, 'content-type': camera.contentType },
      payload: camera.body,
    });
    expect(cameraRes.statusCode).toBe(200);
    const asset = cameraRes.json();
    createdAssetIds.push(asset.id);
    createdGroupIds.push(asset.personalGroupId);
    expect(asset.personalGroupId).not.toBe(foreignGroupId);

    const file = multipart([
      { name: 'file', file: phonePhoto, filename: 'x.jpg', type: 'image/jpeg' },
      { name: 'title', value: 'Tiedosto' },
      { name: 'isPersonal', value: 'true' },
    ]);
    const fileRes = await app.inject({
      method: 'POST',
      url: '/api/v1/assets/upload',
      headers: { authorization: viewer, 'content-type': file.contentType },
      payload: file.body,
    });
    expect(fileRes.statusCode).toBe(200);
    createdAssetIds.push(fileRes.json().id);
    createdGroupIds.push(fileRes.json().personalGroupId);
    expect(fileRes.json().personalGroupId).not.toBe(foreignGroupId);

    const shared = multipart([
      { name: 'file', file: phonePhoto, filename: 'y.jpg', type: 'image/jpeg' },
      { name: 'title', value: 'Yhteiseen kansioon' },
      { name: 'isPersonal', value: 'false' },
    ]);
    const sharedRes = await app.inject({
      method: 'POST',
      url: '/api/v1/assets/upload',
      headers: { authorization: viewer, 'content-type': shared.contentType },
      payload: shared.body,
    });
    expect(sharedRes.statusCode).toBe(200);
    createdAssetIds.push(sharedRes.json().id);
    createdGroupIds.push(sharedRes.json().personalGroupId);
    expect(sharedRes.json().isPersonal).toBe(true);
  });
});
