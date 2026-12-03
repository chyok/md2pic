import { expect, openApp, pasteMarkdown, test } from './helpers';

test.describe('first load', () => {
  test('shows the sample, the paste hint and the toolbar', async ({ page }) => {
    await openApp(page);
    await expect(page).toHaveTitle(/md2pic/);
    await expect(page.locator('#capture h1')).toHaveText('Welcome to md2pic');
    await expect(page.locator('#paste-hint')).toBeVisible();
    await expect(page.locator('#source')).toHaveValue(/# Welcome to md2pic/);
    await expect(page.getByRole('button', { name: /Copy image/ })).toBeEnabled();
    await expect(page.getByRole('button', { name: /Download PNG/ })).toBeEnabled();
  });

  test('labels shortcuts for the current platform', async ({ page }) => {
    await openApp(page);
    const isMac = await page.evaluate(() => navigator.userAgent.includes('Mac'));
    const copyShortcut = page.locator('#copy kbd');
    await expect(copyShortcut).toHaveText(isMac ? '⌘↵' : 'Ctrl+↵');
    await expect(page.locator('#copy')).toHaveAttribute(
      'title',
      isMac ? 'Copy image (⌘Enter)' : 'Copy image (Ctrl+Enter)',
    );
  });
});

test.describe('pasting', () => {
  test('pasting anywhere renders the Markdown and fills the editor', async ({ page }) => {
    await openApp(page);
    const intercepted = await pasteMarkdown(page, '# Pasted title\n\nSome **text**.');

    expect(intercepted).toBe(true);
    await expect(page.locator('#capture h1')).toHaveText('Pasted title');
    await expect(page.locator('#capture strong')).toHaveText('text');
    await expect(page.locator('#source')).toHaveValue('# Pasted title\n\nSome **text**.');
    await expect(page.locator('#paste-hint')).toBeHidden();
  });

  test('pasting replaces the previous content', async ({ page }) => {
    await openApp(page);
    await pasteMarkdown(page, '# First');
    await pasteMarkdown(page, '# Second');
    await expect(page.locator('#capture h1')).toHaveCount(1);
    await expect(page.locator('#capture h1')).toHaveText('Second');
  });

  test('pasting Windows line endings works', async ({ page }) => {
    await openApp(page);
    await pasteMarkdown(page, '# Title\r\n\r\n- a\r\n- b\r\n');
    await expect(page.locator('#capture li')).toHaveText(['a', 'b']);
    await expect(page.locator('#source')).toHaveValue('# Title\n\n- a\n- b\n');
  });

  test('empty clipboard text is ignored', async ({ page }) => {
    await openApp(page);
    const intercepted = await pasteMarkdown(page, '');
    expect(intercepted).toBe(false);
    await expect(page.locator('#capture h1')).toHaveText('Welcome to md2pic');
  });

  test('pasting inside the editor is left to the browser', async ({ page }) => {
    await openApp(page);
    const intercepted = await page.locator('#source').evaluate((textarea) => {
      const data = new DataTransfer();
      data.setData('text/plain', '# Ignored');
      const event = new ClipboardEvent('paste', {
        clipboardData: data,
        bubbles: true,
        cancelable: true,
      });
      textarea.dispatchEvent(event);
      return event.defaultPrevented;
    });
    expect(intercepted).toBe(false);
    await expect(page.locator('#capture h1')).toHaveText('Welcome to md2pic');
  });
});

test.describe('editing', () => {
  test('typing in the editor re-renders the preview', async ({ page }) => {
    await openApp(page);
    await page.locator('#source').fill('## Edited\n\n| A | B |\n| - | - |\n| 1 | 2 |');
    await expect(page.locator('#capture h2')).toHaveCount(1);
    await expect(page.locator('#capture h2')).toHaveText('Edited');
    await expect(page.locator('#capture td')).toHaveText(['1', '2']);
    await expect(page.locator('#paste-hint')).toBeHidden();
  });

  test('raw HTML in the source is shown as text', async ({ page }) => {
    await openApp(page);
    await pasteMarkdown(
      page,
      '<img src=x onerror="window.pwned = true">\n\n<script>window.pwned = true</script>',
    );
    await expect(page.locator('#capture p').first()).toContainText('<img src=x');
    await expect(page.locator('#capture img')).toHaveCount(0);
    expect(await page.evaluate(() => 'pwned' in window)).toBe(false);
  });

  test('the source pane can be hidden and shown again', async ({ page }) => {
    await openApp(page);
    const toggle = page.locator('#toggle-source');

    await toggle.click();
    await expect(page.locator('#source')).toBeHidden();
    await expect(toggle).toHaveText('Show source');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');

    await toggle.click();
    await expect(page.locator('#source')).toBeVisible();
    await expect(toggle).toHaveText('Hide source');
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('layout', () => {
  test('narrow screens stack the preview above the editor', async ({ page }) => {
    await page.setViewportSize({ width: 820, height: 1000 });
    await openApp(page);
    const preview = await page.locator('.preview-pane').boundingBox();
    const source = await page.locator('.source-pane').boundingBox();
    expect(preview).not.toBeNull();
    expect(source).not.toBeNull();
    expect(preview?.y ?? 0).toBeLessThan(source?.y ?? 0);
  });

  test('the capture area is 720px wide', async ({ page }) => {
    await openApp(page);
    const width = await page
      .locator('#capture')
      .evaluate((node) => node.getBoundingClientRect().width);
    expect(width).toBe(720);
  });
});
