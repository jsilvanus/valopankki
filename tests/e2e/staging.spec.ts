import { expect, test } from '@playwright/test';

test('staging shell does not have browser or asset failures', async ({ page }) => {
  const consoleMessages: string[] = [];
  const failedRequests: string[] = [];
  const badResponses: string[] = [];

  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') {
      consoleMessages.push(`${message.type()}: ${message.text()}`);
    }
  });
  page.on('pageerror', (error) => consoleMessages.push(`pageerror: ${error.message}`));
  page.on('requestfailed', (request) => {
    failedRequests.push(`${request.url()} - ${request.failure()?.errorText}`);
  });
  page.on('response', (response) => {
    if (response.status() >= 400) {
      badResponses.push(`${response.status()} ${response.url()}`);
    }
  });

  await page.goto('https://kehitys.riihimaenseurakunta.fi/valopankki', {
    waitUntil: 'networkidle',
  });

  await test.step('report browser diagnostics', async () => {
    console.log('STAGING_CONSOLE', JSON.stringify(consoleMessages));
    console.log('STAGING_FAILED_REQUESTS', JSON.stringify(failedRequests));
    console.log('STAGING_BAD_RESPONSES', JSON.stringify(badResponses));
    console.log(
      'STAGING_BODY',
      JSON.stringify((await page.locator('body').innerText()).slice(0, 5000)),
    );
    await test.info().attach('browser-console', {
      body: Buffer.from(consoleMessages.join('\n') || '(none)', 'utf8'),
      contentType: 'text/plain',
    });
    await test.info().attach('failed-requests', {
      body: Buffer.from(failedRequests.join('\n') || '(none)', 'utf8'),
      contentType: 'text/plain',
    });
    await test.info().attach('bad-responses', {
      body: Buffer.from(badResponses.join('\n') || '(none)', 'utf8'),
      contentType: 'text/plain',
    });
  });

  await test.info().attach('body-text', {
    body: Buffer.from((await page.locator('body').innerText()).slice(0, 5000), 'utf8'),
    contentType: 'text/plain',
  });
  await test.info().attach('html', {
    body: Buffer.from((await page.content()).slice(0, 10000), 'utf8'),
    contentType: 'text/html',
  });

  expect(failedRequests).toEqual([]);
  expect(
    badResponses.filter(
      (response) =>
        !response.startsWith(
          '401 https://kehitys.riihimaenseurakunta.fi/valopankki/api/auth/userinfo',
        ),
    ),
  ).toEqual([]);
  expect((await page.locator('body').innerText()).trim().length).toBeGreaterThan(0);
});
