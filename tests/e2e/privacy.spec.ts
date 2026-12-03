import {
  downloadBuffer,
  expect,
  FIXTURES,
  openApp,
  pasteMarkdown,
  pngInfo,
  readFixture,
  test,
} from './helpers';

/** A 1x1 transparent PNG. */
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
);

test('no request ever leaves the local origin', async ({ page, baseURL }) => {
  const origin = new URL(baseURL ?? 'http://localhost').origin;
  const external: string[] = [];
  page.on('request', (request) => {
    const url = request.url();
    if (!url.startsWith(origin) && !url.startsWith('data:') && !url.startsWith('blob:')) {
      external.push(url);
    }
  });

  await openApp(page);
  for (const name of FIXTURES) {
    await pasteMarkdown(page, readFixture(name));
  }

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Download PNG/ }).click();
  await downloadPromise;

  expect(external).toEqual([]);
});

test('the page works offline once loaded', async ({ page, context }) => {
  await openApp(page);
  await context.setOffline(true);
  await pasteMarkdown(page, readFixture('math'));
  await expect(page.locator('#capture .katex').first()).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Download PNG/ }).click();
  expect((await downloadPromise).suggestedFilename()).toMatch(/\.png$/);
  await context.setOffline(false);
});

test.describe('remote images', () => {
  const IMAGE = 'https://images.example.com/chart.png';

  test('are not requested until the user clicks them', async ({ page }) => {
    const requested: string[] = [];
    await page.route('https://images.example.com/**', (route) => {
      requested.push(route.request().url());
      return route.fulfill({
        contentType: 'image/png',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: PIXEL,
      });
    });
    await openApp(page, { example: false });
    await pasteMarkdown(page, `# Chart\n\n![Chart](${IMAGE})`);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download PNG/ }).click();
    expect(pngInfo(await downloadBuffer(await downloadPromise)).width).toBe(1440);
    expect(requested).toEqual([]);

    await page.getByRole('button', { name: /Chart/ }).click();
    await expect(page.locator('#capture img')).toHaveAttribute('src', IMAGE);
    expect(requested).toContain(IMAGE);
    // The choice survives edits to the text.
    await page.locator('#source').fill(`# Edited\n\n![Chart](${IMAGE})`);
    await expect(page.locator('#capture h1')).toHaveText('Edited');
    await expect(page.locator('#capture img')).toHaveAttribute('src', IMAGE);
  });

  test('that fail to load are shown as a labelled box', async ({ page, pageErrors }) => {
    await page.route('https://images.example.com/**', (route) => route.abort());
    await openApp(page, { example: false });
    await pasteMarkdown(page, `![Chart](${IMAGE})`);
    await page.getByRole('button', { name: /Chart/ }).click();

    await expect(page.locator('#capture .image-failed')).toHaveText(
      'Image could not be loaded: Chart',
    );
    await expect(page.locator('#capture img')).toHaveCount(0);
    // The browser logs the failed request itself; nothing else may have gone wrong.
    expect(pageErrors.every((message) => message.includes('Failed to load resource'))).toBe(true);
    pageErrors.length = 0;
  });
});
