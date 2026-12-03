import {
  captureHeight,
  expect,
  FIXTURES,
  openApp,
  pasteMarkdown,
  readFixture,
  test,
} from './helpers';

test.describe('fixtures render without overflow', () => {
  for (const name of FIXTURES) {
    test(`${name} fits inside the capture width`, async ({ page }) => {
      await openApp(page);
      await pasteMarkdown(page, readFixture(name));
      const overflow = await page.locator('#capture').evaluate((root) => {
        const limit = root.getBoundingClientRect().right + 0.5;
        // Inline boxes have no client width, so only block-level boxes can be checked for
        // hidden scrollable overflow; every element is checked against the right edge.
        const scrolls = (node: HTMLElement): boolean =>
          getComputedStyle(node).display !== 'inline' && node.scrollWidth > node.clientWidth + 1;
        return Array.from(root.querySelectorAll<HTMLElement>('*'))
          .filter((node) => node.getBoundingClientRect().right > limit || scrolls(node))
          .filter((node) => !node.closest('.katex'))
          .map((node) => node.tagName.toLowerCase());
      });
      expect(overflow).toEqual([]);
    });
  }
});

test('basic elements render as GitHub-style Markdown', async ({ page }) => {
  await openApp(page);
  await pasteMarkdown(page, readFixture('basics'));
  const capture = page.locator('#capture');
  await expect(capture.locator('h1')).toHaveText('Release notes');
  await expect(capture.locator('ul ul ol li')).toHaveCount(2);
  await expect(capture.locator('blockquote blockquote')).toHaveCount(1);
  await expect(capture.locator('input[type="checkbox"]')).toHaveCount(2);
  await expect(capture.locator('hr')).toHaveCount(1);
  await expect(capture.locator('h6')).toHaveText('Smallest heading');
});

test('wide tables wrap their cells', async ({ page }) => {
  await openApp(page);
  await pasteMarkdown(page, readFixture('table'));
  const table = page.locator('#capture table');
  await expect(table.locator('th')).toHaveCount(7);
  const tableWidth = await table.evaluate((node) => node.getBoundingClientRect().width);
  const contentWidth = await page
    .locator('#capture')
    .evaluate((node) => node.clientWidth - parseFloat(getComputedStyle(node).paddingLeft) * 2);
  expect(tableWidth).toBeLessThanOrEqual(contentWidth + 1);
  // The table is too wide for normal padding, so it switches to the compact style, which is
  // enough: short words never break mid-word and only the long identifier may.
  await expect(table).toHaveClass(/table-compact/);
  await expect(table).not.toHaveClass(/table-wrap-anywhere/);
  await expect(table.locator('.wrap-anywhere')).toHaveCount(1);
  const notesCell = table.locator('tbody tr').first().locator('td').nth(5);
  const lineHeight = await notesCell.evaluate((node) =>
    parseFloat(getComputedStyle(node).lineHeight),
  );
  expect((await notesCell.boundingBox())?.height ?? 0).toBeGreaterThan(lineHeight * 2);
});

test('code blocks are highlighted and long lines wrap', async ({ page }) => {
  await openApp(page);
  await pasteMarkdown(page, readFixture('code'));
  const blocks = page.locator('#capture pre');
  await expect(blocks).toHaveCount(4);
  for (const language of ['python', 'typescript', 'bash']) {
    await expect(
      page.locator(`#capture code.language-${language} .hljs-keyword`).first(),
    ).toBeVisible();
  }
  const longLine = page.locator('#capture code.language-python');
  await expect(longLine).toContainText('value_017');
  const wraps = await page
    .locator('#capture pre')
    .first()
    .evaluate((pre) => pre.scrollWidth <= pre.clientWidth);
  expect(wraps).toBe(true);
  await expect(page.locator('#capture pre').last()).toContainText('<b>not bold</b>');
});

test('every math delimiter style renders with KaTeX', async ({ page }) => {
  await openApp(page);
  await pasteMarkdown(page, readFixture('math'));
  const capture = page.locator('#capture');
  await expect(capture.locator('.katex-error')).toHaveCount(0);
  await expect(capture.locator('.katex-display')).toHaveCount(4);
  await expect(capture.locator('.katex')).toHaveCount(8);

  const leftovers = await capture.evaluate((root) => {
    const clone = root.cloneNode(true) as HTMLElement;
    clone.querySelectorAll('.katex').forEach((node) => {
      node.remove();
    });
    return clone.textContent;
  });
  expect(leftovers).not.toMatch(/\\[()[\]]/);
  expect(leftovers).not.toMatch(/\$\$/);
  expect(leftovers).toContain('$5 and $10');
});

test('<br> starts a new line inside a table cell', async ({ page }) => {
  await openApp(page, { example: false });
  await pasteMarkdown(page, '| Step | Detail |\n| --- | --- |\n| 1 | first line<br>second line |');
  const cell = page.locator('#capture td').nth(1);
  await expect(cell.locator('br')).toHaveCount(1);
  await expect(cell).not.toContainText('<br>');
  const lineHeight = await cell.evaluate((node) => parseFloat(getComputedStyle(node).lineHeight));
  expect((await cell.boundingBox())?.height ?? 0).toBeGreaterThan(lineHeight * 1.8);
});

test('a formula wider than the page is scaled down to fit', async ({ page }) => {
  await openApp(page, { example: false });
  const terms = Array.from({ length: 12 }, (_, index) => `a_{${index}} x^{${index}}`).join(' + ');
  await pasteMarkdown(page, `$$\nf(x) = ${terms}\n$$`);
  const display = page.locator('#capture .katex-display');
  await expect(display).toHaveCount(1);
  await expect
    .poll(() => display.evaluate((node) => node.scrollWidth - node.clientWidth))
    .toBeLessThanOrEqual(1);
  const fontSize = await display
    .locator(':scope > .katex')
    .evaluate((node) => (node as HTMLElement).style.fontSize);
  expect(parseFloat(fontSize)).toBeLessThan(1.21);
});

test('remote images show a placeholder until clicked', async ({ page }) => {
  await openApp(page, { example: false });
  await pasteMarkdown(page, '![Architecture](https://images.example.com/diagram.png)');
  const placeholder = page.locator('#capture .image-placeholder');
  await expect(placeholder).toContainText('Architecture');
  await expect(placeholder).toContainText('images.example.com');
  await expect(placeholder).toContainText('Click to load');
  await expect(page.locator('#capture img')).toHaveCount(0);
});

test('CJK text and emoji keep their characters', async ({ page }) => {
  await openApp(page);
  await pasteMarkdown(page, readFixture('cjk-emoji'));
  await expect(page.locator('#capture h1')).toContainText('\u4e2d\u6587');
  await expect(page.locator('#capture h1')).toContainText('\u{1F600}');
  await expect(page.locator('#capture strong')).toBeVisible();
});

test.describe('visual regression @visual', () => {
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'Baselines are kept for Chromium only',
  );

  for (const name of FIXTURES) {
    test(`${name} matches the baseline`, async ({ page }) => {
      await openApp(page);
      await pasteMarkdown(page, readFixture(name));
      await page.evaluate(() => document.fonts.ready);
      // The preview pane scrolls, so grow the viewport until the whole capture area is visible.
      const height = await captureHeight(page);
      await page.setViewportSize({ width: 1440, height: Math.ceil(height) + 200 });
      await expect(page.locator('#capture')).toHaveScreenshot(`${name}.png`);
    });
  }
});
