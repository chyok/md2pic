import { captureElement, layoutSize, type CanvasLimits, type CaptureResult } from './capture';

/** Vertical extent of one top-level block, in CSS pixels from the top of the content. */
export interface BlockBox {
  top: number;
  bottom: number;
  /** Headings are preferred page starts and never end a page. */
  heading: boolean;
}

/** A page holds the top-level blocks with indices in `[start, end)`. */
export interface PageRange {
  start: number;
  end: number;
}

/** Breaking before a heading is preferred when the page is at least this full. */
const HEADING_BREAK_FILL = 0.6;

/**
 * Splits a list of blocks into pages no taller than `maxHeight`, breaking only between blocks.
 *
 * Breaks prefer to fall before a heading when that still fills most of the page, and a page
 * never ends with a heading, which would separate it from its content. A single block taller
 * than `maxHeight` gets a page of its own.
 */
export function planPages(blocks: readonly BlockBox[], maxHeight: number): PageRange[] {
  const pages: PageRange[] = [];
  let start = 0;

  while (start < blocks.length) {
    const pageTop = blocks[start]?.top ?? 0;
    let end = start + 1;
    while (end < blocks.length && (blocks[end]?.bottom ?? 0) - pageTop <= maxHeight) {
      end += 1;
    }

    if (end < blocks.length) {
      for (let index = end - 1; index > start; index -= 1) {
        const block = blocks[index];
        if (block?.heading && block.top - pageTop >= maxHeight * HEADING_BREAK_FILL) {
          end = index;
          break;
        }
      }
      while (end - 1 > start && blocks[end - 1]?.heading) {
        end -= 1;
      }
    }

    pages.push({ start, end });
    start = end;
  }

  return pages;
}

/**
 * Tallest content, in CSS pixels, that still exports at `scale` within the browser's canvas
 * limits for an image `width` pixels wide.
 */
export function maxPageHeight(width: number, scale: number, limits: CanvasLimits): number {
  const pixelWidth = Math.floor(width * scale);
  const pixelHeight = Math.min(limits.maxSide, Math.floor(limits.maxArea / pixelWidth));
  return Math.floor(pixelHeight / scale);
}

const HEADING = /^H[1-6]$/;

/** Measures the top-level blocks of a rendered document. */
export function measureBlocks(root: HTMLElement): BlockBox[] {
  return Array.from(root.children, (child) => {
    const element = child as HTMLElement;
    const style = getComputedStyle(element);
    const top = element.offsetTop - parseFloat(style.marginTop || '0');
    const bottom = element.offsetTop + element.offsetHeight + parseFloat(style.marginBottom || '0');
    return { top, bottom, heading: HEADING.test(element.tagName) };
  });
}

/** Vertical padding of an element, which every page repeats around its content. */
function verticalPadding(element: HTMLElement): number {
  const style = getComputedStyle(element);
  return parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
}

/**
 * Plans how to split a rendered document into images that each export at `scale`. Returns a
 * single page when everything fits in one image.
 */
export function planDocumentPages(
  root: HTMLElement,
  scale: number,
  limits: CanvasLimits,
): PageRange[] {
  const { width, height } = layoutSize(root);
  const limit = maxPageHeight(width, scale, limits);
  if (height <= limit || root.children.length === 0) {
    return [{ start: 0, end: root.children.length }];
  }
  return planPages(measureBlocks(root), limit - verticalPadding(root));
}

export interface PageCaptureOptions {
  preferredScale: number;
  limits: CanvasLimits;
  /** Called before each page is rendered, with a 0-based index. */
  onProgress?: (index: number, total: number) => void;
}

/**
 * Renders each page as its own image by copying its blocks into an off-screen container that
 * shares the document's classes and styles.
 */
export async function capturePages(
  root: HTMLElement,
  pages: readonly PageRange[],
  options: PageCaptureOptions,
): Promise<CaptureResult[]> {
  const host = document.createElement('div');
  host.className = 'page-render-host';
  host.setAttribute('aria-hidden', 'true');
  document.body.append(host);

  const children = Array.from(root.children);
  const results: CaptureResult[] = [];
  try {
    for (const [index, page] of pages.entries()) {
      options.onProgress?.(index, pages.length);
      const container = root.cloneNode(false) as HTMLElement;
      container.removeAttribute('id');
      container.append(
        ...children.slice(page.start, page.end).map((child) => child.cloneNode(true)),
      );
      host.replaceChildren(container);
      results.push(
        await captureElement(container, {
          preferredScale: options.preferredScale,
          limits: options.limits,
        }),
      );
    }
  } finally {
    host.remove();
  }
  return results;
}
