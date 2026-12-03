/** Markdown shown on first load so the preview demonstrates what the output looks like. */
export const SAMPLE_MARKDOWN = `# Welcome to md2pic

Paste any Markdown, then copy the rendered page as **one long image**. Everything runs in your browser: no uploads, no tracking, works offline.

## How it works

1. Copy an answer from ChatGPT, Claude or any other assistant.
2. Press **Ctrl/Cmd + V** anywhere on this page.
3. Press **Ctrl/Cmd + Enter** to copy the image, then paste it into your chat.

> Tip: edit the source on the left to fix a typo before you export.

## What gets rendered

| Element | Example | Notes |
| --- | --- | --- |
| Tables | This one | Cells wrap instead of overflowing |
| Code | \`const x = 1\` | Highlighting for two dozen languages |
| Math | $e^{i\\pi} + 1 = 0$ | KaTeX, including \`\\(...\\)\` and \`\\[...\\]\` |
| Tasks | See below | GitHub-style checkboxes |

\`\`\`ts
export function greet(name: string): string {
  return \`Hello, \${name}!\`;
}
\`\`\`

\\[
\\int_0^1 x^2 \\, dx = \\frac{1}{3}
\\]

- [x] Paste Markdown
- [ ] Copy the image
`;
