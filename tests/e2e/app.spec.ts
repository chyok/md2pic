import {
  captureHeight,
  chooseFromMenu,
  downloadBuffer,
  expect,
  openApp,
  openMenu,
  pasteMarkdown,
  pngInfo,
  readFixture,
  stubClipboardText,
  test,
} from './helpers';

test.describe('first load', () => {
  test('starts empty, with one main action', async ({ page }) => {
    await openApp(page, { example: false });
    await expect(page).toHaveTitle(/md2pic/);
    await expect(page.locator('#source')).toHaveValue('');
    await expect(page.locator('#empty-state')).toBeVisible();
    await expect(page.locator('#empty-state')).toContainText('Paste Markdown, get an image');
    await expect(page.locator('#capture')).toBeHidden();
    await expect(page.locator('.button-primary:visible')).toHaveText(['Paste & copy image']);
  });

  test('export actions appear once there is something to export', async ({ page }) => {
    await openApp(page, { example: false });
    await expect(page.locator('#copy')).toBeHidden();
    await openMenu(page);
    await expect(page.locator('#more').getByRole('button')).toHaveCount(0);

    await pasteMarkdown(page, '# Ready');
    await expect(page.locator('.toolbar .button:visible')).toHaveText([
      '',
      'Copy image',
      'Paste & copy',
    ]);
    await expect(page.locator('.button-primary:visible')).toHaveText(['Paste & copy']);
    await openMenu(page);
    await expect(page.locator('#more').getByRole('button')).toHaveText([/Download PNG/, 'Clear']);
  });

  test('the hint explains what the keyboard shortcut does', async ({ page }) => {
    await openApp(page, { example: false });
    await expect(page.locator('#paste-hint')).toHaveText(/to paste and preview first\.$/);
    await openMenu(page);
    await page.getByLabel('Copy the image automatically after pasting').check();
    await expect(page.locator('#paste-hint')).toHaveText(/anywhere on the page\.$/);
  });

  test('the example is only loaded on request', async ({ page }) => {
    await openApp(page, { example: false });
    await page.getByRole('button', { name: 'Show an example' }).click();
    await expect(page.locator('#capture h1')).toHaveText('Welcome to md2pic');
    await expect(page.locator('#source')).toHaveValue(/# Welcome to md2pic/);
    await expect(page.locator('#empty-state')).toBeHidden();
  });

  test('labels shortcuts for the current platform', async ({ page }) => {
    await openApp(page, { example: false });
    const isMac = await page.evaluate(() => navigator.userAgent.includes('Mac'));
    await expect(page.locator('#download kbd')).toHaveText(isMac ? '⌘S' : 'Ctrl+S');
    await expect(page.locator('#copy')).toHaveAttribute(
      'title',
      isMac ? 'Copy image (⌘Enter)' : 'Copy image (Ctrl+Enter)',
    );
  });
});

test.describe('pasting on the page', () => {
  test('renders the Markdown and fills the editor', async ({ page }) => {
    await openApp(page, { example: false });
    const intercepted = await pasteMarkdown(page, '# Pasted title\n\nSome **text**.');

    expect(intercepted).toBe(true);
    await expect(page.locator('#capture h1')).toHaveText('Pasted title');
    await expect(page.locator('#capture strong')).toHaveText('text');
    await expect(page.locator('#source')).toHaveValue('# Pasted title\n\nSome **text**.');
    await expect(page.locator('#empty-state')).toBeHidden();
  });

  test('replaces the previous content', async ({ page }) => {
    await openApp(page);
    await pasteMarkdown(page, '# First');
    await pasteMarkdown(page, '# Second');
    await expect(page.locator('#capture h1')).toHaveCount(1);
    await expect(page.locator('#capture h1')).toHaveText('Second');
  });

  test('normalizes Windows line endings', async ({ page }) => {
    await openApp(page, { example: false });
    await pasteMarkdown(page, '# Title\r\n\r\n- a\r\n- b\r\n');
    await expect(page.locator('#capture li')).toHaveText(['a', 'b']);
    await expect(page.locator('#source')).toHaveValue('# Title\n\n- a\n- b\n');
  });

  test('ignores an empty clipboard', async ({ page }) => {
    await openApp(page);
    const intercepted = await pasteMarkdown(page, '');
    expect(intercepted).toBe(false);
    await expect(page.locator('#capture h1')).toHaveText('Welcome to md2pic');
  });

  test('leaves pasting inside the editor to the browser', async ({ page }) => {
    await openApp(page);
    const intercepted = await pasteMarkdown(page, '# Ignored', 'editor');
    expect(intercepted).toBe(false);
    await expect(page.locator('#capture h1')).toHaveText('Welcome to md2pic');
  });
});

test.describe('Paste & copy and Clear', () => {
  test('the main button pastes the clipboard', async ({ page }) => {
    await stubClipboardText(page, { text: '# From the clipboard\r\n\r\nBody' });
    await openApp(page, { example: false });
    await page.getByRole('button', { name: 'Paste & copy image' }).click();
    await expect(page.locator('#capture h1')).toHaveText('From the clipboard');
    await expect(page.locator('#source')).toHaveValue('# From the clipboard\n\nBody');
  });

  test('the toolbar button replaces existing text with the clipboard', async ({ page }) => {
    await stubClipboardText(page, { text: '# Replaced' });
    await openApp(page);
    await page.getByRole('button', { name: 'Paste & copy', exact: true }).click();
    await expect(page.locator('#capture h1')).toHaveText('Replaced');
  });

  test('explains what to do when the clipboard cannot be read', async ({ page }) => {
    await stubClipboardText(page, { error: 'Denied' });
    await openApp(page);
    await page.getByRole('button', { name: 'Paste & copy', exact: true }).click();
    await expect(page.locator('#toast')).toContainText('Could not read the clipboard. Press');
    await expect(page.locator('#toast')).toHaveAttribute('data-tone', 'error');
    await expect(page.locator('#capture h1')).toHaveText('Welcome to md2pic');
  });

  test('reports an empty clipboard', async ({ page }) => {
    await stubClipboardText(page, { text: '   ' });
    await openApp(page);
    await page.getByRole('button', { name: 'Paste & copy', exact: true }).click();
    await expect(page.locator('#toast')).toHaveText('The clipboard has no text to paste.');
    await expect(page.locator('#capture h1')).toHaveText('Welcome to md2pic');
  });

  test('Clear empties the editor and focuses it', async ({ page }) => {
    await openApp(page);
    await chooseFromMenu(page, 'Clear');
    await expect(page.locator('#source')).toHaveValue('');
    await expect(page.locator('#source')).toBeFocused();
    await expect(page.locator('#empty-state')).toBeVisible();
    await expect(page.locator('#copy')).toBeHidden();
  });
});

test.describe('editing', () => {
  test('typing in the editor re-renders the preview', async ({ page }) => {
    await openApp(page, { example: false });
    await page.locator('#source').fill('## Edited\n\n| A | B |\n| - | - |\n| 1 | 2 |');
    await expect(page.locator('#capture h2')).toHaveText('Edited');
    await expect(page.locator('#capture td')).toHaveText(['1', '2']);
  });

  test('exporting right after typing uses the latest text', async ({ page }) => {
    await openApp(page);
    const downloadPromise = page.waitForEvent('download');
    // Fill and export in one step, well inside the 150 ms render delay.
    await page.locator('#source').evaluate((textarea: HTMLTextAreaElement) => {
      textarea.value = '# Just typed';
      textarea.dispatchEvent(new InputEvent('input', { bubbles: true }));
      document.getElementById('download')?.click();
    });
    const download = await downloadPromise;

    await expect(page.locator('#capture h1')).toHaveText('Just typed');
    const height = await captureHeight(page);
    expect(pngInfo(await downloadBuffer(download)).height).toBe(Math.floor(height * 2));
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
});

test.describe('options', () => {
  test('automatic copy is off by default and remembered when turned on', async ({ page }) => {
    await openApp(page, { example: false });
    const autoCopy = page.getByLabel('Copy the image automatically after pasting');

    await openMenu(page);
    await expect(autoCopy).not.toBeChecked();
    await autoCopy.check();

    await page.reload();
    await openMenu(page);
    await expect(autoCopy).toBeChecked();
  });

  test('the source pane can be hidden, and that is remembered', async ({ page }) => {
    await openApp(page);
    await openMenu(page);
    await page.getByLabel('Show the Markdown source').uncheck();
    await expect(page.locator('#source')).toBeHidden();

    await page.reload();
    await expect(page.locator('#source')).toBeHidden();
    await openMenu(page);
    await page.getByLabel('Show the Markdown source').check();
    await expect(page.locator('#source')).toBeVisible();
  });

  test('the menu closes when clicking elsewhere', async ({ page }) => {
    await openApp(page);
    await openMenu(page);
    await expect(page.getByLabel('Show the Markdown source')).toBeVisible();
    await page.locator('#source').click();
    await expect(page.getByLabel('Show the Markdown source')).toBeHidden();
  });

  test('Escape closes the menu', async ({ page }) => {
    await openApp(page);
    await openMenu(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('#more .menu-panel')).toBeHidden();
    await expect(page.getByTitle('More actions')).toBeFocused();
  });
});

test.describe('layout', () => {
  test('the capture area is 720px wide on desktop', async ({ page }) => {
    await openApp(page);
    const width = await page
      .locator('#capture')
      .evaluate((node) => node.getBoundingClientRect().width);
    expect(width).toBe(720);
  });

  test('a narrow window scales the preview instead of scrolling sideways', async ({ page }) => {
    await page.setViewportSize({ width: 900, height: 900 });
    await openApp(page);
    await pasteMarkdown(page, readFixture('table'));
    const box = await page.locator('#capture').boundingBox();
    const pane = await page.locator('#preview-pane').boundingBox();
    expect(box?.width ?? 0).toBeLessThan(720);
    expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(
      (pane?.x ?? 0) + (pane?.width ?? 0),
    );
    const layoutWidth = await page
      .locator('#capture')
      .evaluate((node) => getComputedStyle(node).width);
    expect(layoutWidth).toBe('720px');
  });
});

test.describe('phone layout', () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test('opens on the editor with one paste button above it', async ({ page }) => {
    await openApp(page, { example: false });
    await expect(page.locator('.button-primary:visible')).toHaveText(['Paste & copy image']);
    await expect(page.getByRole('tab', { name: 'Edit' })).toBeHidden();
    const prompt = await page.getByRole('button', { name: 'Paste & copy image' }).boundingBox();
    const editor = await page.locator('#source').boundingBox();
    expect(prompt?.y ?? 1000).toBeLessThan(120);
    expect(editor?.y ?? 1000).toBeLessThan(260);
    expect((editor?.y ?? 0) + (editor?.height ?? 0)).toBeGreaterThanOrEqual(843);
    await expect(page.locator('#preview-pane')).not.toBeInViewport();
  });

  test('pasting switches to a preview that fits the screen', async ({ page }) => {
    await openApp(page, { example: false });
    await pasteMarkdown(page, readFixture('table'));

    await expect(page.getByRole('tab', { name: 'Preview' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await expect(page.locator('#capture')).toBeInViewport();
    const box = await page.locator('#capture').boundingBox();
    expect(box?.width ?? 0).toBeLessThanOrEqual(390);
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(sideways).toBe(false);

    await page.getByRole('tab', { name: 'Edit' }).click();
    await expect(page.locator('#source')).toBeInViewport();
    await expect(page.locator('#source')).toHaveValue(readFixture('table'));
  });

  test('the toolbar fits on small phones', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await openApp(page);
    await expect(page.getByRole('button', { name: 'Paste & copy', exact: true })).toBeInViewport({
      ratio: 1,
    });
    const sideways = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    expect(sideways).toBe(false);
  });

  test('exports full-size images from either tab', async ({ page }) => {
    await openApp(page);
    await page.getByRole('tab', { name: 'Edit' }).click();

    const downloadPromise = page.waitForEvent('download');
    await chooseFromMenu(page, 'Download PNG');
    const info = pngInfo(await downloadBuffer(await downloadPromise));
    expect(info.width).toBe(1440);
  });
});
