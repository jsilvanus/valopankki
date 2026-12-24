import { test, expect, type Page } from '@playwright/test';

// From the camera button to the photo in the folder, at phone width with a fake camera. The API
// is mocked and stateful: it records what the page sends and returns what was saved.
test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  launchOptions: {
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
});

type Fake = {
  groups: {
    id: string;
    name: string;
    retentionHours: number;
    itemCount: number;
    createdAt: string;
  }[];
  assets: Record<string, unknown>[];
  uploadStatus: number;
  uploads: { body: string }[];
};

async function mockApi(page: Page, state: Fake) {
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = req.url();
    const json = (body: unknown, status = 200) => route.fulfill({ status, json: body });
    if (url.includes('/api/auth/userinfo')) {
      return json({ sub: 'e2e', email: 'e2e@example.org', name: 'E2E Person', groups: [] });
    }
    if (url.includes('/api/v1/me')) {
      return json({
        id: 'e2e',
        name: 'E2E Person',
        email: 'e2e@example.org',
        role: 'uploader',
        isSuperAdmin: false,
        parishSlug: 'riihimaki',
        parishName: 'Riihimäen seurakunta',
      });
    }
    if (url.includes('/api/v1/personal/groups') && req.method() === 'GET') {
      return json({ items: state.groups });
    }
    if (url.includes('/api/v1/personal/groups') && req.method() === 'POST') {
      const body = req.postDataJSON() as { name: string; retentionHours: number };
      const group = {
        id: `grp-${state.groups.length + 1}`,
        name: body.name,
        retentionHours: body.retentionHours,
        itemCount: 0,
        createdAt: new Date().toISOString(),
      };
      state.groups.push(group);
      return json(group, 201);
    }
    if (url.includes('/api/v1/assets/upload') && req.method() === 'POST') {
      const body = req.postData() ?? '';
      state.uploads.push({ body });
      if (state.uploadStatus !== 201) {
        return json({ statusCode: state.uploadStatus, message: 'nope' }, state.uploadStatus);
      }
      // The server files a camera photo in the person's first folder, as the real API does.
      const folder = state.groups[0];
      const asset = {
        id: `asset-${state.assets.length + 1}`,
        title: 'Pikakuva #001',
        format: 'jpeg',
        kind: 'photo',
        mimeType: 'image/jpeg',
        fileName: 'shutter.jpg',
        fileSizeBytes: '1000',
        width: 1280,
        height: 720,
        isBrandAsset: false,
        isPersonal: true,
        personalGroupId: folder.id,
        photographer: 'E2E Person',
        tags: [],
        status: 'published',
        createdAt: new Date().toISOString(),
        previewUrl: 'https://example.org/none.jpg',
      };
      state.assets.push(asset);
      folder.itemCount += 1;
      return json(asset, 201);
    }
    if (url.includes('/api/v1/assets') && req.method() === 'GET') {
      const isPersonal = url.includes('isPersonal=true');
      return json({
        items: isPersonal ? state.assets : [],
        total: isPersonal ? state.assets.length : 0,
      });
    }
    return json({ items: [], total: 0 });
  });
}

test('a camera photo goes to the own folder, the folder is named, and the photo is listed', async ({
  page,
}) => {
  const state: Fake = { groups: [], assets: [], uploadStatus: 201, uploads: [] };
  await mockApi(page, state);
  await page.goto('/');
  await page.locator('.capture-shutter-btn').tap();
  await expect(page.locator('.camera-modal-overlay')).toBeVisible();
  // Wait for the first frame, or the shutter has nothing to take.
  await page.waitForFunction(() => (document.querySelector('video')?.videoWidth ?? 0) > 0);
  await page.locator('.camera-shutter-trigger').tap();

  // The page says where the photo went.
  await expect(page.getByRole('status')).toContainText('Kuva tallennettu kansioon "Oma kansio"');

  // The server received the camera marker, and no folder chosen by the page.
  expect(state.uploads).toHaveLength(1);
  expect(state.uploads[0].body).toContain('name="captureSource"');
  expect(state.uploads[0].body).toContain('camera');
  expect(state.uploads[0].body).not.toContain('name="personalGroupId"');

  // The folder was created on the first photo, and the photo is listed in it under Omat.
  expect(state.groups.map((g) => g.name)).toEqual(['Oma kansio']);
  await page.locator('.nav-link', { hasText: 'Omat' }).tap();
  await expect(page.getByText('Pikakuva #001').first()).toBeVisible();
});

test('a refused upload says why, and no local copy is shown as saved', async ({ page }) => {
  const state: Fake = { groups: [], assets: [], uploadStatus: 403, uploads: [] };
  await mockApi(page, state);
  await page.goto('/');
  await page.locator('.capture-shutter-btn').tap();
  await page.waitForFunction(() => (document.querySelector('video')?.videoWidth ?? 0) > 0);
  await page.locator('.camera-shutter-trigger').tap();

  await expect(page.getByRole('status')).toContainText('ei ole oikeutta');
  expect(state.assets).toHaveLength(0);
  await expect(page.getByText('Pikakuva #001')).toHaveCount(0);
});

test('the name stays visible in the header on a phone', async ({ page }) => {
  const state: Fake = { groups: [], assets: [], uploadStatus: 201, uploads: [] };
  await mockApi(page, state);
  await page.goto('/');
  await expect(page.locator('.user-name').first()).toBeVisible();
  await expect(page.locator('.user-name').first()).toHaveText('E2E');
});
