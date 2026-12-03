import { describe, expect, it } from 'vitest';
import { renderMarkdown } from '../../src/render';

function renderToDom(markdown: string): HTMLElement {
  const container = document.createElement('div');
  container.innerHTML = renderMarkdown(markdown);
  return container;
}

describe('renderMarkdown', () => {
  describe('basic elements', () => {
    it('renders headings, emphasis, quotes, rules and links', () => {
      const dom = renderToDom(
        '# Title\n\n**bold** *italic* ~~gone~~\n\n> quote\n\n---\n\n[site](https://example.com)',
      );
      expect(dom.querySelector('h1')?.textContent).toBe('Title');
      expect(dom.querySelector('strong')?.textContent).toBe('bold');
      expect(dom.querySelector('em')?.textContent).toBe('italic');
      expect(dom.querySelector('s')?.textContent).toBe('gone');
      expect(dom.querySelector('blockquote')?.textContent.trim()).toBe('quote');
      expect(dom.querySelector('hr')).not.toBeNull();
      expect(dom.querySelector('a')?.getAttribute('href')).toBe('https://example.com');
    });

    it('renders nested lists', () => {
      const dom = renderToDom('- one\n  - nested\n- two\n\n1. first\n2. second');
      expect(dom.querySelectorAll('ul > li')).toHaveLength(3);
      expect(dom.querySelector('ul ul li')?.textContent).toBe('nested');
      expect(dom.querySelectorAll('ol > li')).toHaveLength(2);
    });

    it('turns bare URLs into links', () => {
      const dom = renderToDom('See https://example.com/docs for details.');
      expect(dom.querySelector('a')?.getAttribute('href')).toBe('https://example.com/docs');
    });

    it('normalizes Windows line endings', () => {
      const dom = renderToDom('# Title\r\n\r\ntext\r\n');
      expect(dom.querySelector('h1')?.textContent).toBe('Title');
      expect(dom.querySelector('p')?.textContent).toBe('text');
    });
  });

  describe('GFM extensions', () => {
    it('renders tables with header and body cells', () => {
      const dom = renderToDom('| A | B |\n| --- | :-: |\n| 1 | 2 |\n| 3 | 4 |');
      expect(dom.querySelectorAll('thead th')).toHaveLength(2);
      expect(dom.querySelectorAll('tbody tr')).toHaveLength(2);
      expect(dom.querySelector('tbody td')?.textContent).toBe('1');
    });

    it('renders task lists as disabled checkboxes', () => {
      const dom = renderToDom('- [ ] todo\n- [x] done');
      const boxes = dom.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
      expect(boxes).toHaveLength(2);
      expect(boxes[0]?.checked).toBe(false);
      expect(boxes[1]?.checked).toBe(true);
      expect(Array.from(boxes).every((box) => box.disabled)).toBe(true);
      expect(dom.querySelector('ul')?.classList.contains('contains-task-list')).toBe(true);
    });
  });

  describe('code blocks', () => {
    it.each([
      ['python', 'def add(a, b):\n    return a + b', 'def'],
      ['typescript', 'const x: number = 1;', 'const'],
      ['ts', 'let y = 2;', 'let'],
      ['bash', 'if [ -f x ]; then echo hi; fi', 'if'],
    ])('highlights %s', (language, code, keyword) => {
      const dom = renderToDom(`\`\`\`${language}\n${code}\n\`\`\``);
      const keywords = Array.from(dom.querySelectorAll('pre code .hljs-keyword')).map(
        (node) => node.textContent,
      );
      expect(keywords).toContain(keyword);
    });

    it('escapes code in unknown languages without highlighting', () => {
      const dom = renderToDom('```nonexistent\n<b>x</b>\n```');
      const code = dom.querySelector('pre code');
      expect(code?.textContent).toBe('<b>x</b>\n');
      expect(code?.querySelector('b')).toBeNull();
      expect(code?.querySelector('span')).toBeNull();
    });

    it('escapes HTML inside highlighted code', () => {
      const dom = renderToDom('```html\n<script>alert(1)</script>\n```');
      expect(dom.querySelector('script')).toBeNull();
      expect(dom.querySelector('pre code')?.textContent).toContain('<script>');
    });
  });

  describe('math', () => {
    it('renders $ and $$ formulas with KaTeX', () => {
      const dom = renderToDom('Inline $a^2$.\n\n$$\nb^2\n$$');
      expect(dom.querySelectorAll('.katex')).toHaveLength(2);
      expect(dom.querySelectorAll('.katex-display')).toHaveLength(1);
    });

    it('renders \\( \\) and \\[ \\] delimiters with no leftovers', () => {
      const dom = renderToDom('Inline \\( x + 1 \\).\n\n\\[\n\\frac{a}{b}\n\\]');
      expect(dom.querySelectorAll('.katex')).toHaveLength(2);
      expect(dom.querySelectorAll('.katex-display')).toHaveLength(1);
      const visibleText = Array.from(dom.querySelectorAll('p'))
        .map((p) => p.cloneNode(true) as HTMLElement)
        .map((p) => {
          p.querySelectorAll('.katex').forEach((node) => {
            node.remove();
          });
          return p.textContent;
        })
        .join('');
      expect(visibleText).not.toMatch(/\\[([\])]|\$/);
    });

    it('renders display math in the middle of a sentence without nesting paragraphs', () => {
      const dom = renderToDom('Sentence \\[a+b\\] continues.');
      expect(dom.querySelectorAll('p')).toHaveLength(1);
      expect(dom.querySelector('p .katex-display')).not.toBeNull();
      expect(dom.querySelector('p')?.textContent).toContain('continues.');
    });

    it('leaves currency amounts as text', () => {
      const dom = renderToDom('It costs $5 and $10.');
      expect(dom.querySelector('.katex')).toBeNull();
      expect(dom.textContent).toContain('$5 and $10');
    });

    it('shows invalid TeX as an error instead of throwing', () => {
      expect(() => renderMarkdown('$\\frac{1}{$')).not.toThrow();
      expect(renderToDom('$\\frac{1}{$').querySelector('.katex-error')).not.toBeNull();
    });

    it('does not render math inside code', () => {
      const dom = renderToDom('`$x$` and\n\n```\n$$y$$\n```');
      expect(dom.querySelector('.katex')).toBeNull();
    });
  });

  describe('safety', () => {
    it('escapes raw HTML', () => {
      const dom = renderToDom('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>');
      expect(dom.querySelector('script')).toBeNull();
      expect(dom.querySelector('img')).toBeNull();
      expect(dom.textContent).toContain('<script>alert(1)</script>');
    });

    it('does not create javascript: links', () => {
      const dom = renderToDom('[click](javascript:alert(1))');
      expect(dom.querySelector('a')).toBeNull();
    });

    it('does not let KaTeX emit links or raw HTML', () => {
      const dom = renderToDom('$\\href{javascript:alert(1)}{x}$ $\\htmlId{evil}{y}$');
      expect(dom.querySelector('a')).toBeNull();
      expect(dom.querySelector('#evil')).toBeNull();
    });
  });

  describe('line breaks', () => {
    it('turns <br> variants into line breaks', () => {
      const dom = renderToDom('one<br>two<br/>three<br />four<BR>five');
      expect(dom.querySelectorAll('p > br')).toHaveLength(4);
      expect(dom.querySelector('p')?.textContent).toBe('one\ntwo\nthree\nfour\nfive');
    });

    it('breaks lines inside table cells', () => {
      const dom = renderToDom('| Steps |\n| --- |\n| first<br>second |');
      expect(dom.querySelectorAll('td br')).toHaveLength(1);
    });

    it('keeps <br> literal inside code', () => {
      const dom = renderToDom('`a<br>b`\n\n```\nc<br>d\n```');
      expect(dom.querySelectorAll('br')).toHaveLength(0);
      expect(dom.querySelector('p code')?.textContent).toBe('a<br>b');
      expect(dom.querySelector('pre code')?.textContent).toContain('c<br>d');
    });

    it('does not accept other tags or attributes', () => {
      const dom = renderToDom('<br onclick="x"> <brx> <b>');
      expect(dom.querySelector('br')).toBeNull();
      expect(dom.textContent).toContain('<br onclick="x">');
    });
  });

  describe('images', () => {
    it('renders remote images as placeholders that load nothing', () => {
      const dom = renderToDom('![Diagram](https://images.example.com/chart.png)');
      expect(dom.querySelector('img')).toBeNull();
      const placeholder = dom.querySelector<HTMLButtonElement>('button.image-placeholder');
      expect(placeholder?.dataset.src).toBe('https://images.example.com/chart.png');
      expect(placeholder?.querySelector('.image-placeholder-label')?.textContent).toBe('Diagram');
      expect(placeholder?.querySelector('.image-placeholder-source')?.textContent).toBe(
        'images.example.com',
      );
    });

    it('labels images without alt text', () => {
      const dom = renderToDom('![](https://example.com/a.png)');
      expect(dom.querySelector('.image-placeholder-label')?.textContent).toBe('Image');
    });

    it('renders images the user chose to load', () => {
      const src = 'https://example.com/a.png';
      const container = document.createElement('div');
      container.innerHTML = renderMarkdown(`![A](${src}) ![B](https://example.com/b.png)`, {
        loadedImages: new Set([src]),
      });
      expect(container.querySelector('img')?.getAttribute('src')).toBe(src);
      expect(container.querySelectorAll('.image-placeholder')).toHaveLength(1);
    });

    it('renders inline data images directly', () => {
      const dom = renderToDom('![dot](data:image/png;base64,iVBORw0KGgo=)');
      expect(dom.querySelector('img')?.getAttribute('alt')).toBe('dot');
      expect(dom.querySelector('.image-placeholder')).toBeNull();
    });

    it('escapes the source and alt text of placeholders', () => {
      const dom = renderToDom('![<b>x</b>](https://example.com/a.png?q="><script>)');
      expect(dom.querySelector('script')).toBeNull();
      expect(dom.querySelector('b')).toBeNull();
      expect(dom.querySelector('.image-placeholder-label')?.textContent).toBe('<b>x</b>');
    });
  });

  describe('unicode', () => {
    it('keeps CJK text and emoji intact', () => {
      // CJK "Chinese text" written as escapes so the sources stay ASCII.
      const cjk = '\u4e2d\u6587\u6587\u672c';
      const emoji = '\u{1F680}\u{1F389}';
      const dom = renderToDom(`# ${cjk}\n\n${cjk} ${emoji}`);
      expect(dom.querySelector('h1')?.textContent).toBe(cjk);
      expect(dom.querySelector('p')?.textContent).toBe(`${cjk} ${emoji}`);
    });
  });
});
