import { expect, FIXTURES, openApp, pasteMarkdown, readFixture, test } from './helpers';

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
