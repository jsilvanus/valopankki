import { expect, test } from '@playwright/test';

test.describe('Valopankki Brand Kit & Media Library E2E', () => {
  test('web shell loads header and parish branding', async ({ page }) => {
    await page.goto('/');

    // Check Header & Parish title
    await expect(page.getByRole('heading', { name: 'Valopankki' })).toBeVisible();
    await expect(page.getByText('Riihimäen seurakunta').first()).toBeVisible();

    // Check quick actions in header
    await expect(page.getByRole('button', { name: '+ Lataa uusi media' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'API & Canva -dokumentaatio' })).toBeVisible();
  });

  test('switches between Brändikitti, Mediakirjasto and Käyttöloki views', async ({ page }) => {
    await page.goto('/');

    // Default view: Brändikitti
    await expect(
      page.getByRole('heading', { name: 'Seurakunnan virallinen brändikitti' }),
    ).toBeVisible();
    await expect(page.getByText('Viralliset brändivärit')).toBeVisible();
    await expect(page.getByText('#0D2C54').first()).toBeVisible();

    // Switch to Mediakirjasto
    await page.getByRole('button', { name: /Mediakirjasto/ }).click();
    await expect(page.getByRole('heading', { name: 'Seurakunnan mediakirjasto' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Vektorit (SVG)' })).toBeVisible();
    await expect(page.getByPlaceholder(/Hae asetteja/)).toBeVisible();

    // Switch to Käyttöloki
    await page.getByRole('button', { name: /Käyttöloki/ }).click();
    await expect(page.getByRole('heading', { name: 'Käyttö- ja auditointiloki' })).toBeVisible();
    await expect(page.getByRole('cell', { name: 'Canva', exact: false }).first()).toBeVisible();
  });

  test('filters and searches assets in Mediakirjasto view', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Mediakirjasto/ }).click();

    // Live search for "adventti"
    const searchInput = page.getByPlaceholder(/Hae asetteja/);
    await searchInput.fill('adventti');

    await expect(page.getByText('Betlehemin tähti — Adventti ja Joulu')).toBeVisible();
    await expect(page.getByText('Riihimäen keskuskirkko syysillassa')).not.toBeVisible();

    // Clear search
    await searchInput.fill('');

    // Filter by Vektorit (SVG)
    await page.getByRole('button', { name: 'Vektorit (SVG)' }).click();
    await expect(page.getByText('Riihimäen seurakunta — Päälogo (Vaalea tausta)')).toBeVisible();
  });

  test('opens and closes Asset Detail Modal with metadata and Canva integration', async ({
    page,
  }) => {
    await page.goto('/');
    await page.getByRole('button', { name: /Mediakirjasto/ }).click();

    // Click first asset card
    await page.getByText('Riihimäen seurakunta — Päälogo (Vaalea tausta)').first().click();

    // Modal should be visible
    const modal = page.locator('.modal-container');
    await expect(
      modal.getByRole('heading', { name: 'Riihimäen seurakunta — Päälogo (Vaalea tausta)' }),
    ).toBeVisible();
    await expect(modal.getByText('Käytä Canvassa')).toBeVisible();
    await expect(modal.getByText('Lataa formaatit ja koot')).toBeVisible();
    await expect(modal.getByText('Alkuperäinen Master (SVG)')).toBeVisible();

    // Close modal
    await modal.getByRole('button', { name: 'Sulje ikkuna' }).click();
    await expect(modal).not.toBeVisible();
  });

  test('opens and closes Upload Modal', async ({ page }) => {
    await page.goto('/');

    // Click "+ Lataa uusi media"
    await page.getByRole('button', { name: '+ Lataa uusi media' }).click();

    await expect(
      page.getByRole('heading', { name: 'Lataa uusi media Valopankkiin' }),
    ).toBeVisible();
    await expect(page.getByText(/Pudota tiedosto tähän/)).toBeVisible();
    await expect(page.getByLabel('Otsikko *')).toBeVisible();
    await expect(page.getByLabel('Tyyppi')).toBeVisible();

    // Close modal
    await page.getByRole('button', { name: 'Peruuta' }).click();
    await expect(
      page.getByRole('heading', { name: 'Lataa uusi media Valopankkiin' }),
    ).not.toBeVisible();
  });
});
