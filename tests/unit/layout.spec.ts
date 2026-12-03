import { describe, expect, it } from 'vitest';
import { fitTables } from '../../src/layout';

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
