import type { Download } from '@playwright/test';
import {
  downloadBuffer,
  expect,
  longMarkdown,
  openApp,
  pasteMarkdown,
  pngInfo,
  stubShareSheet,
  test,
} from './helpers';

const PAGE_FILENAME = /^md2pic-\d{8}-\d{6}-\d+\.png$/;

/** About 20000px tall: more than one 2x image holds in every browser. */
const TOO_LONG = longMarkdown(60);

test.describe('splitting long content', () => {
  test.setTimeout(120_000);

  test('short content needs no split', async ({ page }) => {
    await openApp(page);
    await expect(page.locator('#split-notice')).toBeHidden();
  });

  test('long content offers to split into several images', async ({ page }) => {
    await openApp(page);
    await pasteMarkdown(page, TOO_LONG);
    await expect(page.locator('#split-notice')).toBeVisible();
    await expect(page.locator('#split-notice-text')).toHaveText(
      /Too long for one sharp image in this browser\. It fits in \d+ images\./,
    );
    // The notice is not part of the exported image.
    await expect(page.locator('#capture #split-notice')).toHaveCount(0);
  });

  test('every image can be saved, together or one at a time', async ({ page, browserName }) => {
    await openApp(page);
    await pasteMarkdown(page, TOO_LONG);
    const noticeCount = Number(
      /(\d+) images/.exec((await page.locator('#split-notice-text').textContent()) ?? '')?.[1],
    );
    expect(noticeCount).toBeGreaterThanOrEqual(2);

    await page.getByRole('button', { name: 'Split into images' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('#pages-status')).toHaveText(
      'Split between sections. Each image can be copied or saved on its own.',
      { timeout: 90_000 },
    );
    await expect(dialog.locator('#pages-title')).toHaveText(`${noticeCount} images`);
    const items = dialog.locator('.page-item');
    await expect(items).toHaveCount(noticeCount);
    await expect(items.first().locator('.page-bar span')).toHaveText(`1 / ${noticeCount}`);

    const downloads: Download[] = [];
    page.on('download', (download) => downloads.push(download));
    await dialog.getByRole('button', { name: 'Download all' }).click();
    await expect.poll(() => downloads.length).toBe(noticeCount);

    const names: string[] = [];
    for (const download of downloads) {
      names.push(download.suggestedFilename());
      const info = pngInfo(await downloadBuffer(download));
      expect(info.width).toBe(1440);
      expect(info.height).toBeLessThanOrEqual(32_767);
      if (browserName === 'webkit')
        expect(info.width * info.height).toBeLessThanOrEqual(16_777_216);
    }
    for (const name of names) expect(name).toMatch(PAGE_FILENAME);
    expect(names.map((name) => /-(\d+)\.png$/.exec(name)?.[1])).toEqual(
      Array.from({ length: noticeCount }, (_, index) => String(index + 1)),
    );

    const single = page.waitForEvent('download');
    await items.nth(1).getByRole('button', { name: 'Download' }).click();
    expect((await single).suggestedFilename()).toMatch(/-2\.png$/);

    await dialog.getByRole('button', { name: 'Close' }).click();
    await expect(dialog).toBeHidden();
    await expect(page.locator('.page-render-host')).toHaveCount(0);
  });

  test('a single image can be copied from the list', async ({ page, browserName, context }) => {
    test.skip(browserName !== 'chromium', 'Clipboard permissions are Chromium-only in Playwright');
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await openApp(page);
    await pasteMarkdown(page, TOO_LONG);
    await page.getByRole('button', { name: 'Split into images' }).click();
    const first = page.locator('.page-item').first();
    await first.getByRole('button', { name: 'Copy' }).click({ timeout: 90_000 });
    await expect(first.getByRole('button', { name: 'Copied ✓' })).toBeVisible();

    const height = await page.evaluate(async () => {
      const [item] = await navigator.clipboard.read();
      const blob = await item?.getType('image/png');
      return blob ? (await createImageBitmap(blob)).height : 0;
    });
    expect(height).toBeGreaterThan(1000);
  });

  test('phones share all images at once', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await stubShareSheet(page);
    await openApp(page);
    await pasteMarkdown(page, TOO_LONG);
    await page.getByRole('button', { name: 'Split into images' }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.locator('.page-item').first()).toBeVisible({ timeout: 90_000 });
    const count = await dialog.locator('.page-item').count();

    await dialog.getByRole('button', { name: 'Share all' }).click();
    await expect
      .poll(() =>
        page.evaluate(
          () => (window as unknown as { sharedFiles: unknown[][] }).sharedFiles[0]?.length,
        ),
      )
      .toBe(count);
  });
});
