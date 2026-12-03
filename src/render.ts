import katexPluginModule from '@vscode/markdown-it-katex';
import katex from 'katex';
import MarkdownIt, { type StateInline } from 'markdown-it';
import taskLists from 'markdown-it-task-lists';
import { highlightCode } from './highlight';
import { normalizeMathDelimiters } from './math';

export interface RenderOptions {
  /**
   * Remote image URLs the user has chosen to load. Every other remote image is rendered as a
   * placeholder, because loading it would contact a third-party server.
   */
  loadedImages?: ReadonlySet<string>;
}

// The plugin ships CommonJS with `exports.default`; depending on the bundler's interop the
// default import is either the function itself or the whole `exports` object.
type KatexPlugin = typeof katexPluginModule;
const markdownItKatex: KatexPlugin =
  (katexPluginModule as unknown as { default?: KatexPlugin }).default ?? katexPluginModule;

const markdown = new MarkdownIt({
  // Raw HTML is never rendered, which rules out script injection from pasted content.
  html: false,
  linkify: true,
  highlight: highlightCode,
});

markdown.use(taskLists, { enabled: false });
markdown.use(markdownItKatex, { katex, throwOnError: false });

// The plugin emits `$$...$$` found in the middle of a sentence as an inline `math_block` token
// and renders it as a <p> nested inside the surrounding paragraph, which browsers split apart.
// Render those as a display-mode span instead and keep the default for real blocks. Inline
// tokens are the ones without a source line map.
const renderMathBlock = markdown.renderer.rules.math_block;
markdown.renderer.rules.math_block = (tokens, index, options, env, self) => {
  const token = tokens[index];
  if (token && !token.map) {
    return katex.renderToString(token.content, { displayMode: true, throwOnError: false });
  }
  return renderMathBlock?.(tokens, index, options, env, self) ?? '';
};

/**
 * Turns `<br>`, `<br/>` and `<br />` into line breaks even though raw HTML is disabled.
 * Assistants use them to put several lines in one table cell, which Markdown cannot express.
 */
function htmlLineBreak(state: StateInline, silent: boolean): boolean {
  if (state.src.charCodeAt(state.pos) !== 0x3c /* < */) return false;
  const match = /^<br\s*\/?>/i.exec(state.src.slice(state.pos, state.pos + 8));
  if (!match) return false;
  if (!silent) state.push('hardbreak', 'br', 0);
  state.pos += match[0].length;
  return true;
}

markdown.inline.ruler.after('autolink', 'html_line_break', htmlLineBreak);

const renderImage = markdown.renderer.rules.image;
markdown.renderer.rules.image = (tokens, index, options, env, self) => {
  const token = tokens[index];
  const src = String(token?.attrGet('src') ?? '');
  const loaded = (env as RenderOptions | undefined)?.loadedImages;
  if (!token || src.startsWith('data:') || loaded?.has(src)) {
    return renderImage?.(tokens, index, options, env, self) ?? '';
  }
  const alt = self.renderInlineAsText(token.children ?? [], options, env).trim();
  return imagePlaceholder(src, alt);
};

function imagePlaceholder(src: string, alt: string): string {
  const escape = markdown.utils.escapeHtml;
  let host = src;
  try {
    host = new URL(src, 'https://invalid.example').host || src;
  } catch {
    // Keep the raw value for URLs that cannot be parsed.
  }
  return (
    `<button type="button" class="image-placeholder" data-src="${escape(src)}" ` +
    `title="Load this image from ${escape(host)}">` +
    `<span class="image-placeholder-label">${escape(alt || 'Image')}</span>` +
    `<span class="image-placeholder-source">${escape(host)}</span>` +
    `<span class="image-placeholder-action screen-only">Click to load</span>` +
    `</button>`
  );
}

/** Converts Markdown source into the HTML shown in the preview and exported as an image. */
export function renderMarkdown(source: string, options: RenderOptions = {}): string {
  const normalized = normalizeMathDelimiters(source.replace(/\r\n?/g, '\n'));
  return markdown.render(normalized, { loadedImages: options.loadedImages });
}
