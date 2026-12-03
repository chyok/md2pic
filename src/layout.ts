/**
 * Unbroken ASCII runs at least this long (URLs, identifiers, hashes) may break at any character.
 * CJK text is excluded because browsers already wrap it between characters.
 */
const LONG_TOKEN = /[!-~]{30,}/;

/**
 * Makes tables fit the image width, preferring the least disruptive fix:
 *
 * 1. Cells with very long unbroken tokens may wrap at any character.
 * 2. Tables that still overflow get tighter padding and a smaller font.
 * 3. Tables that still overflow may wrap any cell at any character.
 *
 * Applying step 3 to every table would also wrap short words mid-word, because it shrinks the
 * minimum width of every column. Images cannot scroll, so overflowing is never an option.
 */
export function fitTables(root: ParentNode): void {
  for (const table of root.querySelectorAll('table')) {
    // Start from the default style so the result does not depend on an earlier pass.
    table.classList.remove('table-compact', 'table-wrap-anywhere');
    for (const cell of table.querySelectorAll('td, th')) {
      if (LONG_TOKEN.test(cell.textContent)) {
        cell.classList.add('wrap-anywhere');
      }
    }
    if (overflows(table)) {
      table.classList.add('table-compact');
    }
    if (overflows(table)) {
      table.classList.add('table-wrap-anywhere');
    }
  }
}

/** KaTeX sets `.katex { font-size: 1.21em }`; display formulas are shrunk relative to that. */
const KATEX_FONT_SIZE_EM = 1.21;
/** Formulas are never shrunk below this fraction of their size, to stay legible. */
const MIN_FORMULA_SCALE = 0.5;

/**
 * Shrinks display formulas that are wider than the image so they are not cut off. KaTeX sizes
 * everything in `em`, so lowering the font size scales the whole formula.
 */
export function fitFormulas(root: ParentNode): void {
  for (const display of root.querySelectorAll<HTMLElement>('.katex-display')) {
    const formula = display.querySelector<HTMLElement>(':scope > .katex');
    if (!formula) continue;
    formula.style.removeProperty('font-size');
    let scale = 1;
    // Widths do not scale perfectly linearly with the font size, so refine a few times.
    for (let attempt = 0; attempt < 3; attempt += 1) {
      const available = display.clientWidth;
      const needed = display.scrollWidth;
      if (available === 0 || needed <= available + 0.5) break;
      scale = Math.max(MIN_FORMULA_SCALE, Math.floor(scale * (available / needed) * 100) / 100);
      formula.style.fontSize = `${(KATEX_FONT_SIZE_EM * scale).toFixed(3)}em`;
      if (scale === MIN_FORMULA_SCALE) break;
    }
  }
}

/** Applies every layout fix that keeps rendered content within the image width. */
export function fitContent(root: ParentNode): void {
  fitTables(root);
  fitFormulas(root);
}

function overflows(table: HTMLTableElement): boolean {
  const parent = table.parentElement;
  if (!parent) return false;
  const style = getComputedStyle(parent);
  const available =
    parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  return available > 0 && table.offsetWidth > available + 0.5;
}
