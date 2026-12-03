import { beforeAll, describe, expect, it } from 'vitest';
import {
  CHROMIUM_LIMITS,
  FIREFOX_LIMITS,
  WEBKIT_LIMITS,
  canvasLimitsFor,
  keepFontFormat,
  planScale,
  waitForAssets,
  type CanvasLimits,
} from '../../src/capture';

const USER_AGENTS = {
  chromeMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36',
  edgeWindows:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36 Edg/142.0.0.0',
  firefoxLinux: 'Mozilla/5.0 (X11; Linux x86_64; rv:145.0) Gecko/20100101 Firefox/145.0',
  safariMac:
    'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15',
  safariIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1',
  chromeIphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/142.0.0.0 Mobile/15E148 Safari/604.1',
  firefoxIpad:
    'Mozilla/5.0 (iPad; CPU OS 26_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/145.0 Mobile/15E148 Safari/605.1.15',
};

describe('canvasLimitsFor', () => {
  it.each([
    ['Chrome on macOS', USER_AGENTS.chromeMac, CHROMIUM_LIMITS],
    ['Edge on Windows', USER_AGENTS.edgeWindows, CHROMIUM_LIMITS],
    ['Firefox on Linux', USER_AGENTS.firefoxLinux, FIREFOX_LIMITS],
    ['Safari on macOS', USER_AGENTS.safariMac, WEBKIT_LIMITS],
    ['Safari on iPhone', USER_AGENTS.safariIphone, WEBKIT_LIMITS],
    ['Chrome on iPhone', USER_AGENTS.chromeIphone, WEBKIT_LIMITS],
    ['Firefox on iPad', USER_AGENTS.firefoxIpad, WEBKIT_LIMITS],
    ['an unknown browser', 'SomeBrowser/1.0', WEBKIT_LIMITS],
  ])('detects %s', (_name, userAgent, expected) => {
    expect(canvasLimitsFor(userAgent)).toBe(expected);
  });
});

function canvasFits(width: number, height: number, scale: number, limits: CanvasLimits): boolean {
  const w = Math.floor(width * scale);
  const h = Math.floor(height * scale);
  return w <= limits.maxSide && h <= limits.maxSide && w * h <= limits.maxArea;
}

describe('planScale', () => {
  it('keeps the preferred scale when the canvas fits', () => {
    expect(planScale(720, 3000, 2, CHROMIUM_LIMITS)).toEqual({
      scale: 2,
      reduced: false,
      fits: true,
    });
  });

  it('keeps 2x for 15000px of content on Chromium', () => {
    expect(planScale(720, 15_000, 2, CHROMIUM_LIMITS)).toEqual({
      scale: 2,
      reduced: false,
      fits: true,
    });
  });

  it('reduces the scale when the height exceeds the side limit', () => {
    const plan = planScale(720, 20_000, 2, CHROMIUM_LIMITS);
    expect(plan.reduced).toBe(true);
    expect(plan.fits).toBe(true);
    expect(plan.scale).toBeLessThan(2);
    expect(plan.scale).toBeGreaterThanOrEqual(1);
    expect(canvasFits(720, 20_000, plan.scale, CHROMIUM_LIMITS)).toBe(true);
  });

  it('allows about 5800px of content at 2x on WebKit', () => {
    expect(planScale(720, 5800, 2, WEBKIT_LIMITS).reduced).toBe(false);
    expect(planScale(720, 5900, 2, WEBKIT_LIMITS).reduced).toBe(true);
  });

  it('reduces the scale when the area exceeds the WebKit limit', () => {
    const plan = planScale(720, 15_000, 2, WEBKIT_LIMITS);
    expect(plan).toMatchObject({ reduced: true, fits: true });
    expect(plan.scale).toBeCloseTo(1.24, 2);
    expect(canvasFits(720, 15_000, plan.scale, WEBKIT_LIMITS)).toBe(true);
    expect(canvasFits(720, 15_000, plan.scale + 0.01, WEBKIT_LIMITS)).toBe(false);
  });

  it('reports content that does not fit even at 1x', () => {
    expect(planScale(720, 30_000, 2, WEBKIT_LIMITS)).toEqual({
      scale: 1,
      reduced: true,
      fits: false,
    });
    expect(planScale(720, 40_000, 2, CHROMIUM_LIMITS).fits).toBe(false);
  });

  it('honours a custom minimum scale', () => {
    expect(planScale(720, 30_000, 2, WEBKIT_LIMITS, 0.5)).toMatchObject({ fits: true });
  });

  it('never returns a canvas larger than the limits', () => {
    for (const limits of [CHROMIUM_LIMITS, FIREFOX_LIMITS, WEBKIT_LIMITS]) {
      for (let height = 500; height <= 40_000; height += 731) {
        for (const width of [400, 720, 960]) {
          const plan = planScale(width, height, 3, limits);
          if (plan.fits) {
            expect(canvasFits(width, height, plan.scale, limits)).toBe(true);
          }
        }
      }
    }
  });
});

describe('waitForAssets', () => {
  beforeAll(() => {
    // jsdom does not implement the CSS Font Loading API.
    if (!('fonts' in document)) {
      Object.defineProperty(document, 'fonts', { value: { ready: Promise.resolve() } });
    }
  });

  it('resolves when there are no images', async () => {
    const root = document.createElement('div');
    await expect(waitForAssets(root)).resolves.toBeUndefined();
  });

  it('waits for pending images to load or fail', async () => {
    const root = document.createElement('div');
    const loading = document.createElement('img');
    const failing = document.createElement('img');
    Object.defineProperty(loading, 'complete', { value: false });
    Object.defineProperty(failing, 'complete', { value: false });
    root.append(loading, failing);

    let settled = false;
    const done = waitForAssets(root).then(() => {
      settled = true;
    });

    await Promise.resolve();
    await Promise.resolve();
    expect(settled).toBe(false);

    loading.dispatchEvent(new Event('load'));
    failing.dispatchEvent(new Event('error'));
    await done;
    expect(settled).toBe(true);
  });
});

describe('keepFontFormat', () => {
  const rule = (src: string): string =>
    `@font-face { font-family: KaTeX_Main; src: ${src}; font-weight: 400; }`;

  it('keeps only the WOFF2 source', () => {
    const css = rule(
      'url("data:font/woff2;base64,AAAA") format("woff2"), url("/a.woff") format("woff"), url("/a.ttf") format("truetype")',
    );
    expect(keepFontFormat(css, 'woff2')).toBe(
      rule('url("data:font/woff2;base64,AAAA") format("woff2")'),
    );
  });

  it('finds the preferred format anywhere in the list', () => {
    const css = rule("url(/a.ttf) format('truetype'), url(/a.woff2) format('woff2')");
    expect(keepFontFormat(css, 'woff2')).toBe(rule("url(/a.woff2) format('woff2')"));
  });

  it('leaves rules without the preferred format unchanged', () => {
    const css = rule('url("/a.woff") format("woff"), url("/a.ttf") format("truetype")');
    expect(keepFontFormat(css, 'woff2')).toBe(css);
  });

  it('leaves single-source rules unchanged', () => {
    const css = rule('url("/a.woff2") format("woff2")');
    expect(keepFontFormat(css, 'woff2')).toBe(css);
  });
});
