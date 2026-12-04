import {
  expect,
  openApp,
  pasteMarkdown,
  sharedFiles,
  stubClipboardText,
  stubShareSheet,
  test,
} from './helpers';

const FILENAME = /^md2pic-\d{8}-\d{6}\.png$/;

test.use({ viewport: { width: 390, height: 844 } });

test.describe('phones with a share sheet', () => {
  test('Share image is the main action and shares one PNG', async ({ page }) => {
    await stubShareSheet(page);
    await openApp(page);

    await expect(page.locator('#copy')).toBeHidden();
    await page.getByRole('button', { name: 'Share image' }).click();

    await expect.poll(() => sharedFiles(page)).toHaveLength(1);
    const [files] = await sharedFiles(page);
    expect(files).toHaveLength(1);
    expect(files?.[0]?.name).toMatch(FILENAME);
    expect(files?.[0]?.type).toBe('image/png');
    expect(files?.[0]?.size).toBeGreaterThan(1000);
  });

  test('shares the latest text right after pasting', async ({ page }) => {
    await stubShareSheet(page);
    await openApp(page, { example: false });
    await pasteMarkdown(page, '# Short');
    await page.getByRole('button', { name: 'Share image' }).click();
    await expect.poll(() => sharedFiles(page)).toHaveLength(1);
    const short = (await sharedFiles(page))[0]?.[0]?.size ?? 0;

    await pasteMarkdown(page, `# Longer\n\n${'Many more words in this paragraph. '.repeat(40)}`);
    await page.getByRole('button', { name: 'Share image' }).click();
    await expect.poll(() => sharedFiles(page)).toHaveLength(2);
    expect((await sharedFiles(page))[1]?.[0]?.size ?? 0).toBeGreaterThan(short);
  });

  test('offers a new tap when the share sheet refuses a late call', async ({ page }) => {
    await stubShareSheet(page, { failFirst: true });
    await openApp(page);

    await page.getByRole('button', { name: 'Share image' }).click();
    await expect(page.locator('#toast-text')).toHaveText('The image is ready.');
    await page.locator('#toast-action').click();

    await expect.poll(() => sharedFiles(page)).toHaveLength(1);
    await expect(page.locator('#toast')).toBeHidden();
  });

  test('a failed clipboard copy opens the share sheet instead of downloading', async ({ page }) => {
    await stubShareSheet(page);
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: { write: () => Promise.reject(new DOMException('Denied', 'NotAllowedError')) },
      });
    });
    await openApp(page);

    let downloaded = false;
    page.on('download', () => {
      downloaded = true;
    });
    await page.keyboard.press('ControlOrMeta+Enter');

    await expect.poll(() => sharedFiles(page)).toHaveLength(1);
    expect(downloaded).toBe(false);
  });
});

test.describe('phones with a share sheet, empty editor', () => {
  test('Paste is the only main action, then Share image', async ({ page }) => {
    await stubShareSheet(page);
    await stubClipboardText(page, { text: '# From the phone' });
    await openApp(page, { example: false });

    await expect(page.getByRole('button', { name: 'Share image' })).toBeHidden();
    await expect(page.getByRole('button', { name: 'Paste & copy image' })).toBeHidden();
    await page.getByRole('button', { name: 'Paste', exact: true }).click();

    await expect(page.locator('#capture h1')).toHaveText('From the phone');
    await expect(page.getByRole('tab', { name: 'Preview' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    // Paste stays in the toolbar next to Share for the next answer.
    await expect(page.locator('.toolbar .button:visible')).toHaveText(['', 'Paste', 'Share image']);
    await expect(page.locator('.button-primary:visible')).toHaveText(['Share image']);
    await page.getByRole('button', { name: 'Share image' }).click();
    await expect.poll(() => sharedFiles(page)).toHaveLength(1);
  });
});

test.describe('phones without a share sheet', () => {
  test('keep Copy image as the main action', async ({ page }) => {
    await openApp(page);
    await expect(page.locator('#copy')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Share image' })).toBeHidden();
  });
});
