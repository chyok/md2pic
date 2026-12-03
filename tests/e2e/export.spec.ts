import type { Page } from '@playwright/test';
import {
  analyzePng,
  captureHeight,
  downloadBuffer,
  expect,
  longMarkdown,
  openApp,
  pasteMarkdown,
  pngInfo,
  readFixture,
  test,
} from './helpers';

const FILENAME = /^md2pic-\d{8}-\d{6}\.png$/;

test.describe('download', () => {
  test('the button downloads a 2x PNG with an opaque background', async ({ page }) => {
    await openApp(page);
    await pasteMarkdown(page, readFixture('basics'));
    const height = await captureHeight(page);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download PNG/ }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(FILENAME);
    const buffer = await downloadBuffer(download);
    const info = pngInfo(buffer);
    expect(info.width).toBe(1440);
    expect(info.height).toBe(Math.floor(height * 2));

    const pixels = await analyzePng(page, buffer);
    expect(pixels.cornerAlpha).toBe(255);
    expect(pixels.cornerColor).toEqual([255, 255, 255]);
    expect(pixels.inkRatio).toBeGreaterThan(0.01);
  });

  test('Ctrl/Cmd+S downloads instead of saving the page', async ({ page }) => {
    await openApp(page);
    const downloadPromise = page.waitForEvent('download');
    await page.keyboard.press('ControlOrMeta+s');
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(FILENAME);
  });

  test('buttons are disabled while an export is running', async ({ page }) => {
    await openApp(page);
    // Exports can finish within a frame, so record the state change instead of polling for it.
    await page.evaluate(() => {
      const copy = document.getElementById('copy');
      const seen: boolean[] = [];
      Object.assign(window, { disabledStates: seen });
      if (copy) {
        new MutationObserver(() => seen.push(copy.hasAttribute('disabled'))).observe(copy, {
          attributes: true,
          attributeFilter: ['disabled'],
        });
      }
    });

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download PNG/ }).click();
    await downloadPromise;

    await expect(page.locator('#copy')).toBeEnabled();
    const states = await page.evaluate(
      () => (window as unknown as { disabledStates: boolean[] }).disabledStates,
    );
    expect(states).toEqual([true, false]);
  });
});

test.describe('copy to clipboard', () => {
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'Clipboard permissions are Chromium-only in Playwright',
  );

  test.beforeEach(async ({ context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  });

  async function readClipboardImage(page: Page) {
    return page.evaluate(async () => {
      const items = await navigator.clipboard.read();
      const item = items.find((entry) => entry.types.includes('image/png'));
      if (!item) return null;
      const blob = await item.getType('image/png');
      const bitmap = await createImageBitmap(blob);
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d');
      context?.drawImage(bitmap, 0, 0);
      const corner = context?.getImageData(0, 0, 1, 1).data;
      return { width: bitmap.width, height: bitmap.height, alpha: corner?.[3] };
    });
  }

  test('the button copies a PNG and confirms it', async ({ page }) => {
    await openApp(page);
    await pasteMarkdown(page, readFixture('table'));
    const height = await captureHeight(page);

    await page.getByRole('button', { name: /Copy image/ }).click();
    await expect(page.locator('#copy .button-label')).toHaveText('Copied ✓');
    await expect(page.locator('#copy .button-label')).toHaveText('Copy image', { timeout: 3000 });

    const image = await readClipboardImage(page);
    expect(image).toEqual({ width: 1440, height: Math.floor(height * 2), alpha: 255 });
  });

  test('Ctrl/Cmd+Enter copies, even from inside the editor', async ({ page }) => {
    await openApp(page);
    await page.locator('#source').fill('# Shortcut');
    await expect(page.locator('#capture h1')).toHaveText('Shortcut');

    await page.locator('#source').press('ControlOrMeta+Enter');
    await expect(page.locator('#copy .button-label')).toHaveText('Copied ✓');
    await expect(page.locator('#source')).toHaveValue('# Shortcut');
    expect((await readClipboardImage(page))?.width).toBe(1440);
  });
  test('automatic copy, when turned on, copies right after a paste', async ({ page }) => {
    await openApp(page, { example: false });
    await page.getByText('Options').click();
    await page.getByLabel('Copy the image automatically after pasting').check();
    await page.locator('.empty-title').click();

    await pasteMarkdown(page, '# Auto copied');
    await expect(page.locator('#copy .button-label')).toHaveText('Copied ✓');
    expect((await readClipboardImage(page))?.width).toBe(1440);
  });

  test('pasting does not touch the clipboard by default', async ({ page }) => {
    await openApp(page, { example: false });
    await page.evaluate(() => navigator.clipboard.writeText('kept'));
    await pasteMarkdown(page, '# Not copied');
    await expect(page.locator('#capture h1')).toHaveText('Not copied');
    await expect(page.locator('#copy .button-label')).toHaveText('Copy image');
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('kept');
  });

  test('Paste & copy turns the clipboard text into an image', async ({ page }) => {
    await openApp(page);
    await page.evaluate(() => navigator.clipboard.writeText('# From the clipboard\n\nText'));
    await page.getByRole('button', { name: 'Paste & copy' }).click();

    await expect(page.locator('#capture h1')).toHaveText('From the clipboard');
    await expect(page.locator('#copy .button-label')).toHaveText('Copied ✓');
    const height = await captureHeight(page);
    expect(await readClipboardImage(page)).toEqual({
      width: 1440,
      height: Math.floor(height * 2),
      alpha: 255,
    });
  });
});

test.describe('clipboard fallback', () => {
  test('a rejected clipboard write downloads the PNG and explains why', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { write: () => Promise.reject(new DOMException('Denied', 'NotAllowedError')) },
      });
    });
    await openApp(page);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Copy image/ }).click();
    const download = await downloadPromise;

    expect(download.suggestedFilename()).toMatch(FILENAME);
    expect(pngInfo(await downloadBuffer(download)).width).toBe(1440);
    await expect(page.locator('#toast')).toHaveText(
      'Could not copy to the clipboard (the browser blocked clipboard access). Downloaded the PNG instead.',
    );
    await expect(page.locator('#toast')).toHaveAttribute('data-tone', 'error');
    await expect(page.locator('#copy .button-label')).toHaveText('Copy image');
  });

  test('browsers without ClipboardItem fall back to a download', async ({ page }) => {
    await page.addInitScript(() => {
      Reflect.deleteProperty(window, 'ClipboardItem');
    });
    await openApp(page);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Copy image/ }).click();
    await downloadPromise;
    await expect(page.locator('#toast')).toContainText('this browser cannot copy images');
  });
});

test.describe('long content', () => {
  test.setTimeout(120_000);

  test('about 15000px of content exports completely', async ({ page, browserName }) => {
    await openApp(page);
    await pasteMarkdown(page, longMarkdown(46));
    const height = await captureHeight(page);
    expect(height).toBeGreaterThan(14_000);
    expect(height).toBeLessThan(16_500);

    const downloadPromise = page.waitForEvent('download');
    await page.getByRole('button', { name: /Download PNG/ }).click();
    const buffer = await downloadBuffer(await downloadPromise);
    const info = pngInfo(buffer);

    if (browserName === 'webkit') {
      // Safari caps canvases at about 16.7 million pixels, so the scale drops below 2x.
      expect(info.width).toBeLessThan(1440);
      expect(info.width).toBeGreaterThanOrEqual(720);
      expect(info.width * info.height).toBeLessThanOrEqual(16_777_216);
      await expect(page.locator('#toast')).toContainText(/exported at 1\.\d+x instead of 2x/);
    } else {
      expect(info).toEqual({ width: 1440, height: Math.floor(height * 2) });
      await expect(page.locator('#toast')).toBeHidden();
    }

    const pixels = await analyzePng(page, buffer);
    expect(pixels.cornerAlpha).toBe(255);
    // Text all the way down: the bottom part of the image must not be blank.
    expect(pixels.inkRatio).toBeGreaterThan(0.01);
  });

  test('content too long for one image shows an error instead of a blank file', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'webkit', 'Only WebKit hits the limit at this length');
    await openApp(page);
    await pasteMarkdown(page, longMarkdown(100));
    expect(await captureHeight(page)).toBeGreaterThan(24_000);

    let downloaded = false;
    page.on('download', () => {
      downloaded = true;
    });
    await page.getByRole('button', { name: /Download PNG/ }).click();
    await expect(page.locator('#toast-text')).toHaveText(
      'This content is too long for one image in this browser.',
    );
    await expect(page.locator('#toast')).toHaveAttribute('data-tone', 'error');
    expect(downloaded).toBe(false);

    await page.locator('#toast-action').click();
    await expect(page.getByRole('dialog').locator('.page-item').first()).toBeVisible({
      timeout: 90_000,
    });
  });
});
