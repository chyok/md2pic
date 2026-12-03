import { describe, expect, it } from 'vitest';
import { normalizeMathDelimiters } from '../../src/math';

describe('normalizeMathDelimiters', () => {
  it('returns input without LaTeX delimiters unchanged', () => {
    const input = 'Plain text with $x$ and $$y$$ and a [link](https://example.com).';
    expect(normalizeMathDelimiters(input)).toBe(input);
  });

  it('converts inline \\( \\) to $ $ and trims inner whitespace', () => {
    expect(normalizeMathDelimiters('where \\( x^2 + 1 \\) holds')).toBe('where $x^2 + 1$ holds');
  });

  it('converts several inline formulas on one line', () => {
    expect(normalizeMathDelimiters('\\(a\\), \\(b\\) and \\(c\\)')).toBe('$a$, $b$ and $c$');
  });

  it('converts multi-line display \\[ \\] to $$ $$', () => {
    const input = 'Before\n\n\\[\nE = mc^2\n\\]\n\nAfter';
    expect(normalizeMathDelimiters(input)).toBe('Before\n\n$$\nE = mc^2\n$$\n\nAfter');
  });

  it('converts single-line display math', () => {
    expect(normalizeMathDelimiters('\\[ a + b \\]')).toBe('$$ a + b $$');
  });

  it('keeps the indentation of display math inside list items', () => {
    const input = '1. Step\n\n   \\[\n   x = 1\n   \\]';
    expect(normalizeMathDelimiters(input)).toBe('1. Step\n\n   $$\n   x = 1\n   $$');
  });

  it('leaves fenced code blocks untouched', () => {
    const input = '```latex\n\\( a \\) and \\[ b \\]\n```\n\\(c\\)';
    expect(normalizeMathDelimiters(input)).toBe('```latex\n\\( a \\) and \\[ b \\]\n```\n$c$');
  });

  it('leaves tilde fences and longer backtick fences untouched', () => {
    const tilde = '~~~\n\\(a\\)\n~~~';
    expect(normalizeMathDelimiters(tilde)).toBe(tilde);

    const nested = '````md\n```\n\\(a\\)\n```\n````\n\\(b\\)';
    expect(normalizeMathDelimiters(nested)).toBe('````md\n```\n\\(a\\)\n```\n````\n$b$');
  });

  it('treats an unclosed fence as code until the end', () => {
    const input = 'Text \\(a\\)\n```\n\\(b\\)';
    expect(normalizeMathDelimiters(input)).toBe('Text $a$\n```\n\\(b\\)');
  });

  it('leaves inline code spans untouched', () => {
    expect(normalizeMathDelimiters('Use `\\(x\\)` for \\(x\\)')).toBe('Use `\\(x\\)` for $x$');
    expect(normalizeMathDelimiters('``a ` \\(x\\)`` then \\(y\\)')).toBe(
      '``a ` \\(x\\)`` then $y$',
    );
  });

  it('treats an unmatched backtick as literal text', () => {
    expect(normalizeMathDelimiters('a ` b \\(x\\)')).toBe('a ` b $x$');
  });

  it('leaves unclosed delimiters alone', () => {
    expect(normalizeMathDelimiters('open \\( only')).toBe('open \\( only');
    expect(normalizeMathDelimiters('open \\[ only')).toBe('open \\[ only');
  });

  it('handles mixed delimiter styles in one document', () => {
    const input = 'Inline \\(a\\) and $b$.\n\n\\[\nc\n\\]\n\n$$\nd\n$$';
    expect(normalizeMathDelimiters(input)).toBe('Inline $a$ and $b$.\n\n$$\nc\n$$\n\n$$\nd\n$$');
  });
});
