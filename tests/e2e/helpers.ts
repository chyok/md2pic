import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { expect, test as base, type Download, type Page } from '@playwright/test';

export const FIXTURES = ['basics', 'table', 'code', 'math', 'cjk-emoji'] as const;
export type FixtureName = (typeof FIXTURES)[number];

export function readFixture(name: FixtureName): string {
  return readFileSync(fileURLToPath(new URL(`../fixtures/${name}.md`, import.meta.url)), 'utf8');
}

/** Fails the test on uncaught page errors or console errors. */
export const test = base.extend<{ pageErrors: string[] }>({
  pageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on('pageerror', (error) => errors.push(error.message));
      page.on('console', (message) => {
        if (message.type() === 'error') errors.push(message.text());
      });
      await use(errors);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

/**
 * Fires a paste event carrying `markdown` at `target` (the page body by default), like pressing
 * Ctrl/Cmd+V. Returns whether the app took over the paste.
 *
 * `clipboardData` is attached directly because Firefox ignores it in the `ClipboardEvent`
 * constructor for synthetic events.
 */
export async function pasteMarkdown(
  page: Page,
  markdown: string,
  target: 'body' | 'editor' = 'body',
): Promise<boolean> {
  return page.evaluate(
    ([text, where]) => {
      const data = new DataTransfer();
      data.setData('text/plain', text);
      const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true });
      Object.defineProperty(event, 'clipboardData', { value: data });
      const element = where === 'editor' ? document.getElementById('source') : document.body;
      element?.dispatchEvent(event);
      return event.defaultPrevented;
    },
    [markdown, target] as const,
  );
}

/** Opens the app and waits for the first render. */
export async function openApp(page: Page): Promise<void> {
  await page.goto('./');
  await expect(page.locator('#capture h1')).toBeVisible();
}

export interface PngInfo {
  width: number;
  height: number;
}

/** Reads the dimensions from a PNG header. */
export function pngInfo(buffer: Buffer): PngInfo {
  const signature = '89504e470d0a1a0a';
  expect(buffer.subarray(0, 8).toString('hex')).toBe(signature);
  expect(buffer.subarray(12, 16).toString('ascii')).toBe('IHDR');
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

export async function downloadBuffer(download: Download): Promise<Buffer> {
  const path = await download.path();
  return readFileSync(path);
}

export interface PixelStats {
  width: number;
  height: number;
  /** Alpha of the top-left pixel. */
  cornerAlpha: number;
  /** RGB of the top-left pixel. */
  cornerColor: [number, number, number];
  /** Share of sampled pixels that differ from the background colour. */
  inkRatio: number;
}

/** Decodes a PNG in the page and samples its pixels. */
export async function analyzePng(page: Page, buffer: Buffer): Promise<PixelStats> {
  return page.evaluate(async (base64) => {
    const bytes = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
    const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
    return sampleBitmap(bitmap);

    function sampleBitmap(image: ImageBitmap): PixelStats {
      const canvas = new OffscreenCanvas(image.width, image.height);
      const context = canvas.getContext('2d');
      if (!context) throw new Error('No 2D context');
      context.drawImage(image, 0, 0);
      const corner = context.getImageData(0, 0, 1, 1).data;
      let ink = 0;
      let samples = 0;
      const step = Math.max(1, Math.floor(image.height / 400));
      for (let y = 0; y < image.height; y += step) {
        const row = context.getImageData(0, y, image.width, 1).data;
        for (let x = 0; x < image.width; x += 8) {
          const offset = x * 4;
          samples += 1;
          if (
            Math.abs((row[offset] ?? 0) - (corner[0] ?? 0)) > 16 ||
            Math.abs((row[offset + 1] ?? 0) - (corner[1] ?? 0)) > 16 ||
            Math.abs((row[offset + 2] ?? 0) - (corner[2] ?? 0)) > 16
          ) {
            ink += 1;
          }
        }
      }
      return {
        width: image.width,
        height: image.height,
        cornerAlpha: corner[3] ?? 0,
        cornerColor: [corner[0] ?? 0, corner[1] ?? 0, corner[2] ?? 0],
        inkRatio: ink / samples,
      };
    }
  }, buffer.toString('base64'));
}

/** Markdown with `sections` repeated blocks; each adds roughly 330 CSS pixels of height. */
export function longMarkdown(sections: number): string {
  const parts: string[] = ['# Long answer'];
  for (let index = 1; index <= sections; index += 1) {
    parts.push(
      `## Section ${index}`,
      'Lorem ipsum dolor sit amet, consectetur adipiscing elit. Sed do eiusmod tempor incididunt ut labore et dolore magna aliqua. Ut enim ad minim veniam, quis nostrud exercitation ullamco laboris.',
      '- First point\n- Second point\n- Third point',
      '```ts\nconst answer = 42;\n```',
    );
  }
  return parts.join('\n\n');
}

/** Height of the capture area in CSS pixels. */
export async function captureHeight(page: Page): Promise<number> {
  return page.locator('#capture').evaluate((node) => node.getBoundingClientRect().height);
}
