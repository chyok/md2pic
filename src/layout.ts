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

function overflows(table: HTMLTableElement): boolean {
  const parent = table.parentElement;
  if (!parent) return false;
  const style = getComputedStyle(parent);
  const available =
    parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  return available > 0 && table.offsetWidth > available + 0.5;
}
