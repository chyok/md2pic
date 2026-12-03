import { domToBlob } from 'modern-screenshot';

/** Largest canvas the current browser can reliably allocate. */
export interface CanvasLimits {
  /** Maximum width or height in pixels. */
  maxSide: number;
  /** Maximum width × height in pixels. */
  maxArea: number;
}

/** Chromium-based browsers (Chrome, Edge, Opera, ...). */
export const CHROMIUM_LIMITS: CanvasLimits = { maxSide: 32_767, maxArea: 268_435_456 };
/** Firefox on desktop and Android. */
export const FIREFOX_LIMITS: CanvasLimits = { maxSide: 32_767, maxArea: 124_992_400 };
/** Safari and every browser on iOS / iPadOS, which all run on WebKit. */
export const WEBKIT_LIMITS: CanvasLimits = { maxSide: 32_767, maxArea: 16_777_216 };

/**
 * Picks canvas limits from a user agent string. Unknown engines get the most conservative
 * limits, since a canvas that is too large silently produces a blank image.
 */
export function canvasLimitsFor(userAgent: string): CanvasLimits {
  if (/iPhone|iPad|iPod/.test(userAgent)) {
    return WEBKIT_LIMITS;
  }
  if (userAgent.includes('Firefox/')) {
    return FIREFOX_LIMITS;
  }
  if (/Chrome\/|Chromium\/|Edg\//.test(userAgent)) {
    return CHROMIUM_LIMITS;
  }
  return WEBKIT_LIMITS;
}

export interface ScalePlan {
  /** Pixel ratio to export with. */
  scale: number;
  /** True when the scale had to be lowered below the preferred value. */
  reduced: boolean;
  /** False when even the minimum scale exceeds the canvas limits. */
  fits: boolean;
}

/**
 * Chooses the highest export scale, up to `preferred`, whose canvas stays within `limits`.
 * The scale is rounded down to two decimals and never drops below `minimum`.
 */
export function planScale(
  width: number,
  height: number,
  preferred: number,
  limits: CanvasLimits,
  minimum = 1,
): ScalePlan {
  const fitsAt = (scale: number): boolean => {
    const pixelWidth = Math.floor(width * scale);
    const pixelHeight = Math.floor(height * scale);
    return (
      pixelWidth <= limits.maxSide &&
      pixelHeight <= limits.maxSide &&
      pixelWidth * pixelHeight <= limits.maxArea
    );
  };

  if (fitsAt(preferred)) {
    return { scale: preferred, reduced: false, fits: true };
  }

  const bySide = limits.maxSide / Math.max(width, height);
  const byArea = Math.sqrt(limits.maxArea / (width * height));
  let scale = Math.floor(Math.min(preferred, bySide, byArea) * 100) / 100;
  while (scale > minimum && !fitsAt(scale)) {
    scale = Math.round((scale - 0.01) * 100) / 100;
  }

  if (scale < minimum || !fitsAt(scale)) {
    return { scale: minimum, reduced: true, fits: false };
  }
  return { scale, reduced: true, fits: true };
}

/** Thrown when the content is too tall to export even at the minimum scale. */
export class ImageTooLargeError extends Error {
  constructor(
    readonly width: number,
    readonly height: number,
  ) {
    super(`The content is too large to export as a single image (${width} × ${height} px).`);
    this.name = 'ImageTooLargeError';
  }
}

export interface CaptureOptions {
  /** Preferred pixel ratio; lowered automatically when the browser cannot allocate it. */
  preferredScale: number;
  limits: CanvasLimits;
}

export interface CaptureResult {
  blob: Blob;
  plan: ScalePlan;
}

/** Elements with this class appear in the preview but are left out of exported images. */
export const SCREEN_ONLY_CLASS = 'screen-only';

/**
 * Drawn in place of images that cannot be fetched for the export (for example a server that does
 * not allow cross-origin reads), so one broken image neither fails the export nor leaves a blank.
 */
export const UNAVAILABLE_IMAGE =
  'data:image/svg+xml,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="64" viewBox="0 0 320 64">' +
      '<rect x="0.5" y="0.5" width="319" height="63" rx="6" fill="#f6f8fa" stroke="#d1d9e0"/>' +
      '<text x="160" y="37" text-anchor="middle" font-family="-apple-system, Segoe UI, sans-serif" ' +
      'font-size="14" fill="#59636e">Image unavailable</text></svg>',
  );

/** Size of an element's layout box, ignoring CSS transforms such as the mobile preview zoom. */
export function layoutSize(element: HTMLElement): { width: number; height: number } {
  const style = getComputedStyle(element);
  const width = parseFloat(style.width);
  const height = parseFloat(style.height);
  return {
    width: Number.isFinite(width) ? width : element.offsetWidth,
    height: Number.isFinite(height) ? height : element.offsetHeight,
  };
}

/** Renders an element to a PNG once its fonts and images have settled. */
export async function captureElement(
  element: HTMLElement,
  options: CaptureOptions,
): Promise<CaptureResult> {
  await waitForAssets(element);

  // The library measures with getBoundingClientRect(), which a scaled preview would shrink.
  const { width, height } = layoutSize(element);
  const plan = planScale(width, height, options.preferredScale, options.limits);
  if (!plan.fits) {
    throw new ImageTooLargeError(Math.round(width), Math.round(height));
  }

  const blob = await domToBlob(element, {
    width,
    height,
    scale: plan.scale,
    type: 'image/png',
    // Without an explicit background the PNG is transparent and unreadable on dark chat themes.
    backgroundColor: getComputedStyle(element).backgroundColor,
    // The preview card's rounded corners, shadow and zoom are page chrome, not part of the image.
    style: { borderRadius: '0', boxShadow: 'none', margin: '0', transform: 'none' },
    filter: (node) => !(node instanceof Element && node.classList.contains(SCREEN_ONLY_CLASS)),
    fetch: { placeholderImage: UNAVAILABLE_IMAGE },
    font: { cssText: embeddableFontCss() },
  });
  return { blob, plan };
}

const FONT_SOURCE = /url\((?:"[^"]*"|'[^']*'|[^)]*)\)\s*format\(\s*["']?([\w-]+)["']?\s*\)/g;

/**
 * Reduces the `src` list of a single `@font-face` rule to the entry with the given format.
 * Rules without that format are returned unchanged.
 */
export function keepFontFormat(fontFaceCss: string, format: string): string {
  const sources = Array.from(fontFaceCss.matchAll(FONT_SOURCE));
  const preferred = sources.find((source) => source[1] === format);
  const first = sources[0];
  const last = sources.at(-1);
  if (!preferred || !first || !last || sources.length < 2) {
    return fontFaceCss;
  }
  return (
    fontFaceCss.slice(0, first.index) +
    preferred[0] +
    fontFaceCss.slice(last.index + last[0].length)
  );
}

let fontCssCache: string | undefined;

/**
 * Collects the page's `@font-face` rules, keeping only their WOFF2 sources.
 *
 * The build inlines KaTeX's WOFF2 files as data URLs. Handing the screenshot library this CSS
 * stops it from downloading the WOFF and TTF fallbacks on every export, so exports make no
 * network requests and work offline.
 */
function embeddableFontCss(): string {
  if (fontCssCache === undefined) {
    const rules: string[] = [];
    for (const sheet of Array.from(document.styleSheets)) {
      let cssRules: CSSRuleList;
      try {
        cssRules = sheet.cssRules;
      } catch {
        continue; // Cross-origin style sheets cannot be read.
      }
      for (const rule of Array.from(cssRules)) {
        if (rule instanceof CSSFontFaceRule) {
          rules.push(keepFontFormat(rule.cssText, 'woff2'));
        }
      }
    }
    fontCssCache = rules.join('\n');
  }
  return fontCssCache;
}

/** Resolves once web fonts are ready and every image inside `root` has loaded or failed. */
export async function waitForAssets(root: ParentNode): Promise<void> {
  await document.fonts.ready;
  const pending = Array.from(root.querySelectorAll('img'))
    .filter((image) => !image.complete)
    .map(
      (image) =>
        new Promise<void>((resolve) => {
          image.addEventListener('load', () => {
            resolve();
          });
          image.addEventListener('error', () => {
            resolve();
          });
        }),
    );
  await Promise.all(pending);
}
