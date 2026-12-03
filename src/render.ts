import katexPluginModule from '@vscode/markdown-it-katex';
import katex from 'katex';
import MarkdownIt from 'markdown-it';
import taskLists from 'markdown-it-task-lists';
import { highlightCode } from './highlight';
import { normalizeMathDelimiters } from './math';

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

/** Converts Markdown source into the HTML shown in the preview and exported as an image. */
export function renderMarkdown(source: string): string {
  const normalized = normalizeMathDelimiters(source.replace(/\r\n?/g, '\n'));
  return markdown.render(normalized);
}
