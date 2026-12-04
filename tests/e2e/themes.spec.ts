import type { Page } from '@playwright/test';
import {
  analyzePng,
  captureBackground,
  chooseFromMenu,
  downloadBuffer,
  expect,
  FIXTURES,
  longMarkdown,
  openApp,
  overflowingElements,
  pasteMarkdown,
  pngInfo,
  readFixture,
  test,
} from './helpers';

const THEMES = [
  { label: 'Default', className: 'theme-default', background: [255, 255, 255] },
  { label: 'Dark', className: 'theme-dark', background: [13, 17, 23] },
  { label: 'Paper', className: 'theme-paper', background: [251, 247, 238] },
  { label: 'Academic', className: 'theme-academic', background: [255, 255, 255] },
  { label: 'Accent', className: 'theme-accent', background: [255, 255, 255] },
] as const;

function picker(page: Page) {
  return page.getByRole('group', { name: 'Theme' });
}

test.describe('theme picker', () => {
  test('appears with content, with the default theme selected', async ({ page }) => {
    await openApp(page, { example: false });
    await expect(picker(page)).toBeHidden();

    await pasteMarkdown(page, '# Themes');
    await expect(picker(page).getByRole('button')).toHaveText(THEMES.map((theme) => theme.label));
    await expect(picker(page).getByRole('button', { name: 'Default' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(page.locator('#capture')).toHaveClass(/theme-default/);
  });

  test('remembers the chosen theme', async ({ page }) => {
    await openApp(page);
    await picker(page).getByRole('button', { name: 'Paper' }).click();
    await page.reload();
    await page.getByRole('button', { name: 'Show an example' }).click();

    await expect(picker(page).getByRole('button', { name: 'Paper' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await expect(picker(page).getByRole('button', { name: 'Default' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await expect(page.locator('#capture')).toHaveClass(/theme-paper/);
    await expect(page.locator('#capture')).not.toHaveClass(/theme-default/);
  });

  test('fits in one row on phones and keeps the selected theme in view', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await openApp(page);
    await picker(page).getByRole('button', { name: 'Accent' }).click();
    await page.reload();
    await page.getByRole('button', { name: 'Show an example' }).click();

    const boxes = await picker(page)
      .getByRole('button')
      .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().top));
    expect(new Set(boxes).size).toBe(1);
    await expect(picker(page).getByRole('button', { name: 'Accent' })).toBeInViewport({
      ratio: 1,
    });
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(sideways).toBe(false);
  });

  test('is not part of the exported image', async ({ page }) => {
    await openApp(page);
    await expect(page.locator('#capture .theme-picker')).toHaveCount(0);
  });
});

for (const theme of THEMES) {
  test.describe(`${theme.label} theme`, () => {
    test('exports an image with the theme background', async ({ page }) => {
      await openApp(page);
      await picker(page).getByRole('button', { name: theme.label }).click();
      await expect(page.locator('#capture')).toHaveClass(new RegExp(theme.className));
      expect(await captureBackground(page)).toEqual(theme.background);

      const downloadPromise = page.waitForEvent('download');
      await chooseFromMenu(page, /Download PNG/);
      const buffer = await downloadBuffer(await downloadPromise);
      expect(pngInfo(buffer).width).toBe(1440);
      const pixels = await analyzePng(page, buffer);
      expect(pixels.cornerAlpha).toBe(255);
      for (const [index, channel] of pixels.cornerColor.entries()) {
        expect(Math.abs(channel - (theme.background[index] ?? 0))).toBeLessThanOrEqual(1);
      }
      expect(pixels.inkRatio).toBeGreaterThan(0.01);
    });

    test('every fixture fits inside the capture width', async ({ page }) => {
      await openApp(page);
      await picker(page).getByRole('button', { name: theme.label }).click();
      for (const name of FIXTURES) {
        await pasteMarkdown(page, readFixture(name));
        await page.evaluate(() => document.fonts.ready);
        expect(await overflowingElements(page), name).toEqual([]);
      }
    });
  });
}

test('split images keep the theme', async ({ page }) => {
  test.setTimeout(120_000);
  await openApp(page);
  await picker(page).getByRole('button', { name: 'Dark' }).click();
  await pasteMarkdown(page, longMarkdown(60));
  await page.getByRole('button', { name: 'Split into images' }).click();
  const first = page.locator('.page-item').first();
  await expect(first).toBeVisible({ timeout: 90_000 });

  const downloadPromise = page.waitForEvent('download');
  await first.getByRole('button', { name: /Download|Save/ }).click();
  const pixels = await analyzePng(page, await downloadBuffer(await downloadPromise));
  expect(pixels.cornerColor).toEqual([13, 17, 23]);
});

test.describe('theme baselines @visual', () => {
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'Baselines are kept for Chromium only',
  );

  for (const theme of THEMES.filter(({ label }) => label !== 'Default')) {
    test(`${theme.label} matches the baseline`, async ({ page }) => {
      await openApp(page);
      await picker(page).getByRole('button', { name: theme.label }).click();
      await pasteMarkdown(page, readFixture('basics'));
      await page.evaluate(() => document.fonts.ready);
      const height = await page
        .locator('#capture')
        .evaluate((node) => parseFloat(getComputedStyle(node).height));
      await page.setViewportSize({ width: 1440, height: Math.ceil(height) + 300 });
      await expect(page.locator('#capture')).toHaveScreenshot(
        `basics-${theme.className.replace('theme-', '')}.png`,
      );
    });
  }
});
