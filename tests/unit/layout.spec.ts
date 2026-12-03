import { describe, expect, it } from 'vitest';
import { fitContent, fitFormulas, fitTables } from '../../src/layout';

describe('fitTables', () => {
  it('lets only cells with a long unbroken token wrap anywhere', () => {
    const root = document.createElement('div');
    root.innerHTML = `
      <table>
        <tr><th>Short header</th><th>https://example.com/a/very/long/path/without/spaces</th></tr>
        <tr><td>Plain words that wrap at spaces</td><td>identifier_${'x'.repeat(40)}</td></tr>
      </table>`;

    fitTables(root);

    const marked = Array.from(root.querySelectorAll('.wrap-anywhere')).map(
      (cell) => cell.textContent,
    );
    expect(marked).toEqual([
      'https://example.com/a/very/long/path/without/spaces',
      `identifier_${'x'.repeat(40)}`,
    ]);
  });

  it('ignores tokens shorter than 30 characters', () => {
    const root = document.createElement('div');
    root.innerHTML = `<table><tr><td>${'y'.repeat(29)}</td></tr></table>`;
    fitTables(root);
    expect(root.querySelector('.wrap-anywhere')).toBeNull();
  });

  it('does not mark CJK text, which wraps between characters anyway', () => {
    const root = document.createElement('div');
    root.innerHTML = `<table><tr><td>${'\u4e2d\u6587'.repeat(20)}</td></tr></table>`;
    fitTables(root);
    expect(root.querySelector('.wrap-anywhere')).toBeNull();
  });

  it('leaves tables alone when nothing overflows', () => {
    // jsdom has no layout engine, so every width is 0 and nothing overflows.
    const root = document.createElement('div');
    root.innerHTML = '<table><tr><td>a</td></tr></table>';
    fitTables(root);
    expect(root.querySelector('table')?.className).toBe('');
  });
});

describe('fitTables on re-render', () => {
  it('starts from scratch each time', () => {
    const root = document.createElement('div');
    root.innerHTML = '<table class="table-compact table-wrap-anywhere"><tr><td>a</td></tr></table>';
    fitTables(root);
    fitTables(root);
    expect(root.querySelector('table')?.className).toBe('');
  });
});

describe('fitFormulas', () => {
  function displayFormula(): HTMLElement {
    const root = document.createElement('div');
    root.innerHTML =
      '<span class="katex-display"><span class="katex" style="font-size: 0.8em">x</span></span>';
    return root;
  }

  it('resets formulas that fit to their normal size', () => {
    // jsdom reports zero widths, so every formula fits.
    const root = displayFormula();
    fitFormulas(root);
    expect(root.querySelector<HTMLElement>('.katex')?.style.fontSize).toBe('');
  });

  it('shrinks a formula wider than its container', () => {
    const root = displayFormula();
    const display = root.querySelector<HTMLElement>('.katex-display');
    const formula = root.querySelector<HTMLElement>('.katex');
    if (!display || !formula) throw new Error('missing formula');
    Object.defineProperty(display, 'clientWidth', { value: 600 });
    Object.defineProperty(display, 'scrollWidth', {
      get: () => (formula.style.fontSize ? 600 : 800),
    });

    fitFormulas(root);
    const size = parseFloat(formula.style.fontSize);
    expect(size).toBeGreaterThan(0.6);
    expect(size).toBeLessThan(1.21);
  });

  it('is part of fitContent', () => {
    const root = displayFormula();
    fitContent(root);
    expect(root.querySelector<HTMLElement>('.katex')?.style.fontSize).toBe('');
  });
});
