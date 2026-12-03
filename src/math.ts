/**
 * Rewrites LaTeX-style math delimiters into the dollar delimiters understood by the KaTeX plugin.
 *
 * ChatGPT and several other assistants emit `\( ... \)` for inline math and `\[ ... \]` for
 * display math. Markdown treats `\(` and `\[` as escaped punctuation, so without this step the
 * formulas would render as plain text. Fenced code blocks and inline code spans are left intact.
 */
export function normalizeMathDelimiters(markdown: string): string {
  if (!markdown.includes('\\(') && !markdown.includes('\\[')) {
    return markdown;
  }

  const lines = markdown.split('\n');
  const output: string[] = [];
  let prose: string[] = [];
  let fence: { marker: string; length: number } | null = null;

  const flushProse = (): void => {
    if (prose.length > 0) {
      output.push(rewriteOutsideCodeSpans(prose.join('\n')));
      prose = [];
    }
  };

  for (const line of lines) {
    if (fence) {
      output.push(line);
      if (closesFence(line, fence)) {
        fence = null;
      }
      continue;
    }

    const opening = FENCE_OPEN.exec(line);
    if (opening?.[1]) {
      flushProse();
      fence = { marker: opening[1].charAt(0), length: opening[1].length };
      output.push(line);
      continue;
    }

    prose.push(line);
  }

  flushProse();
  return output.join('\n');
}

const FENCE_OPEN = /^\s*(`{3,}|~{3,})/;

function closesFence(line: string, fence: { marker: string; length: number }): boolean {
  const match = /^\s*(`{3,}|~{3,})\s*$/.exec(line);
  const run = match?.[1];
  return run !== undefined && run.startsWith(fence.marker) && run.length >= fence.length;
}

/** Applies the delimiter rewrite to prose while skipping inline code spans. */
function rewriteOutsideCodeSpans(text: string): string {
  let result = '';
  let index = 0;

  while (index < text.length) {
    const tickStart = text.indexOf('`', index);
    if (tickStart === -1) {
      result += rewriteDelimiters(text.slice(index));
      break;
    }

    result += rewriteDelimiters(text.slice(index, tickStart));

    const tickEnd = runEnd(text, tickStart, '`');
    const ticks = text.slice(tickStart, tickEnd);
    const closing = findClosingTicks(text, tickEnd, ticks.length);

    if (closing === -1) {
      // An unmatched backtick run is literal text, not the start of a code span.
      result += ticks;
      index = tickEnd;
    } else {
      const spanEnd = closing + ticks.length;
      result += text.slice(tickStart, spanEnd);
      index = spanEnd;
    }
  }

  return result;
}

function runEnd(text: string, start: number, char: string): number {
  let end = start;
  while (text.charAt(end) === char) {
    end += 1;
  }
  return end;
}

function findClosingTicks(text: string, from: number, length: number): number {
  let index = text.indexOf('`', from);
  while (index !== -1) {
    const end = runEnd(text, index, '`');
    if (end - index === length) {
      return index;
    }
    index = text.indexOf('`', end);
  }
  return -1;
}

const DISPLAY_MATH = /\\\[([\s\S]+?)\\\]/g;
const INLINE_MATH = /\\\(([\s\S]+?)\\\)/g;

function rewriteDelimiters(text: string): string {
  return text
    .replace(DISPLAY_MATH, (_match, body: string) => `$$${body}$$`)
    .replace(INLINE_MATH, (_match, body: string) => `$${body.trim()}$`);
}
