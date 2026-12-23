import { test, expect } from '@playwright/test';

// Phone width with touch and Chromium's fake camera. The live camera opens as a full-screen layer.
test.use({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  launchOptions: {
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
  },
});

async function mockApi(page: import('@playwright/test').Page) {
  await page.route('**/api/**', async (route) => {
    const url = route.request().url();
    if (url.includes('/api/auth/userinfo')) {
      return route.fulfill({
        json: { sub: 'e2e', email: 'e2e@example.org', name: 'E2E Person', groups: [] },
      });
    }
    if (url.includes('/api/v1/me')) {
      return route.fulfill({
        json: {
          id: 'e2e',
          name: 'E2E Person',
          email: 'e2e@example.org',
          role: 'admin',
          isSuperAdmin: true,
          parishSlug: 'riihimaki',
          parishName: 'Riihimäen seurakunta',
        },
      });
    }
    return route.fulfill({ json: { items: [], total: 0 } });
  });
}

test('the live camera opens full-screen and closes', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await page.locator('.capture-shutter-btn').tap();

  const overlay = page.locator('.camera-modal-overlay');
  await expect(overlay).toBeVisible();
  const box = await overlay.boundingBox();
  expect(box?.y).toBe(0);
  expect(box?.height).toBe(844);

  await page.getByRole('button', { name: 'Sulje kamera' }).tap();
  await expect(overlay).toHaveCount(0);
});

test('a refused camera permission shows the banner with the device-camera fallback', async ({
  page,
}) => {
  await mockApi(page);
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException('denied', 'NotAllowedError');
    };
  });
  await page.goto('/');
  await page.locator('.capture-shutter-btn').tap();
  await expect(page.locator('.camera-error-banner')).toContainText('estetty');
  await expect(page.getByRole('button', { name: 'Käytä laitteen omaa kameraa' })).toBeVisible();
});

test('the header shows the signed-in person, not the sample user', async ({ page }) => {
  await mockApi(page);
  await page.goto('/');
  await expect(page.locator('.user-name').first()).toHaveText('E2E');
  await expect(page.locator('.user-name').first()).not.toHaveText('Antti');
});
