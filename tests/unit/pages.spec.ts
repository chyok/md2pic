import { describe, expect, it } from 'vitest';
import { maxPageHeight, planPages, type BlockBox, type PageRange } from '../../src/pages';

/** Builds blocks stacked without gaps; `h` marks a heading and `p` any other block. */
function blocks(...specs: [kind: 'h' | 'p', height: number][]): BlockBox[] {
  let top = 0;
  return specs.map(([kind, height]) => {
    const box = { top, bottom: top + height, heading: kind === 'h' };
    top += height;
    return box;
  });
}

function pageHeights(boxes: BlockBox[], pages: PageRange[]): number[] {
  return pages.map(({ start, end }) => {
    const first = boxes[start];
    const last = boxes[end - 1];
    return (last?.bottom ?? 0) - (first?.top ?? 0);
  });
}

describe('planPages', () => {
  it('keeps everything on one page when it fits', () => {
    const boxes = blocks(['h', 50], ['p', 200], ['p', 200]);
    expect(planPages(boxes, 1000)).toEqual([{ start: 0, end: 3 }]);
  });

  it('returns no pages for no blocks', () => {
    expect(planPages([], 1000)).toEqual([]);
  });

  it('covers every block exactly once, in order', () => {
    const boxes = blocks(
      ...Array.from({ length: 40 }, (_, i): ['h' | 'p', number] => [
        i % 5 === 0 ? 'h' : 'p',
        60 + ((i * 37) % 90),
      ]),
    );
    const pages = planPages(boxes, 700);
    expect(pages[0]?.start).toBe(0);
    expect(pages.at(-1)?.end).toBe(boxes.length);
    for (const [index, page] of pages.entries()) {
      expect(page.end).toBeGreaterThan(page.start);
      if (index > 0) expect(page.start).toBe(pages[index - 1]?.end);
    }
    for (const height of pageHeights(boxes, pages)) {
      expect(height).toBeLessThanOrEqual(700);
    }
  });

  it('fills pages greedily when there are no headings', () => {
    const boxes = blocks(['p', 300], ['p', 300], ['p', 300], ['p', 300]);
    expect(planPages(boxes, 650)).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 4 },
    ]);
  });

  it('prefers to break before a heading once the page is mostly full', () => {
    // Greedy filling would put the heading at 700 and one paragraph after it on page one.
    const boxes = blocks(['h', 50], ['p', 300], ['p', 350], ['h', 50], ['p', 200], ['p', 200]);
    expect(planPages(boxes, 1000)).toEqual([
      { start: 0, end: 3 },
      { start: 3, end: 6 },
    ]);
  });

  it('does not break before a heading that would leave the page mostly empty', () => {
    const boxes = blocks(['h', 50], ['p', 100], ['h', 50], ['p', 400], ['p', 400], ['p', 400]);
    const pages = planPages(boxes, 1000);
    expect(pages[0]).toEqual({ start: 0, end: 5 });
  });

  it('never ends a page with a heading', () => {
    const boxes = blocks(['p', 400], ['p', 400], ['h', 100], ['p', 400]);
    const pages = planPages(boxes, 950);
    expect(pages).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 4 },
    ]);
  });

  it('gives an oversized block a page of its own', () => {
    const boxes = blocks(['p', 200], ['p', 3000], ['p', 200]);
    expect(planPages(boxes, 1000)).toEqual([
      { start: 0, end: 1 },
      { start: 1, end: 2 },
      { start: 2, end: 3 },
    ]);
  });

  it('measures from the top of each page, including gaps between blocks', () => {
    const boxes: BlockBox[] = [
      { top: 0, bottom: 100, heading: false },
      { top: 500, bottom: 600, heading: false },
      { top: 1100, bottom: 1200, heading: false },
    ];
    expect(planPages(boxes, 700)).toEqual([
      { start: 0, end: 2 },
      { start: 2, end: 3 },
    ]);
  });
});

describe('maxPageHeight', () => {
  it('is limited by the longest side on browsers with a large area budget', () => {
    expect(maxPageHeight(720, 2, { maxSide: 32_767, maxArea: 268_435_456 })).toBe(16_383);
  });

  it('is limited by the area on Safari', () => {
    const height = maxPageHeight(720, 2, { maxSide: 32_767, maxArea: 16_777_216 });
    expect(height).toBe(5825);
    expect(1440 * height * 2).toBeLessThanOrEqual(16_777_216);
  });

  it('allows taller pages at lower scales', () => {
    const limits = { maxSide: 32_767, maxArea: 16_777_216 };
    expect(maxPageHeight(720, 1, limits)).toBeGreaterThan(maxPageHeight(720, 2, limits));
  });
});
