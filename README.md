# md2pic

[![CI](https://github.com/chyok/md2pic/actions/workflows/ci.yml/badge.svg)](https://github.com/chyok/md2pic/actions/workflows/ci.yml)
[![Deploy](https://github.com/chyok/md2pic/actions/workflows/deploy.yml/badge.svg)](https://github.com/chyok/md2pic/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Paste Markdown, get one long image on your clipboard.

md2pic is a static web page that renders Markdown the way GitHub does and copies the result as a
single PNG, ready to paste into WeChat, Slack, email or a document. It runs entirely in your
browser: nothing is uploaded, nothing is tracked, and once the page is open it keeps working
without a network.

**Try it: <https://chyok.github.io/md2pic/>**

![md2pic with the Markdown source on the left and the rendered preview on the right](docs/screenshot.png)

## Why

Answers from ChatGPT, Claude and other assistants are Markdown. Sharing one as an image usually
means a screenshot that cuts off halfway, or a detour through a Markdown editor. md2pic turns it
into three steps:

1. Click **Copy** under the answer in your assistant.
2. Open md2pic and press <kbd>Ctrl</kbd>+<kbd>V</kbd> (<kbd>⌘</kbd>+<kbd>V</kbd> on macOS)
   anywhere on the page.
3. Press <kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>⌘</kbd>+<kbd>Enter</kbd>), or click
   **Copy image**, and paste the image wherever you want.

Bookmark the page so it is always one click away.

## Features

- **Paste anywhere.** No need to click into a text box first. The source also appears in an
  editor, so you can fix a typo before exporting.
- **The whole answer, however long.** The image is rendered from the page, not the screen, so
  nothing gets cut off.
- **What assistants actually write:** headings, nested lists, GitHub tables, task lists, block
  quotes, syntax-highlighted code, and math in every common notation (`$…$`, `$$…$$`, `\(…\)`,
  `\[…\]`).
- **Made for images.** Long code lines and wide tables wrap instead of being clipped, and the
  background is always opaque, so the image stays readable in dark-mode chats.
- **Sharp output.** Exports at 2x for high-density screens.
- **Private by design.** No server, no analytics, no CDN. Every dependency, including the math
  fonts, is bundled with the page.

### Keyboard shortcuts

| Action                    | Windows / Linux                  | macOS                         |
| ------------------------- | -------------------------------- | ----------------------------- |
| Paste and render          | <kbd>Ctrl</kbd>+<kbd>V</kbd>     | <kbd>⌘</kbd>+<kbd>V</kbd>     |
| Copy the image            | <kbd>Ctrl</kbd>+<kbd>Enter</kbd> | <kbd>⌘</kbd>+<kbd>Enter</kbd> |
| Download the image as PNG | <kbd>Ctrl</kbd>+<kbd>S</kbd>     | <kbd>⌘</kbd>+<kbd>S</kbd>     |

### Browser support

The latest Chrome, Edge, Firefox and Safari are supported.

- If the browser refuses to put an image on the clipboard, md2pic downloads the PNG instead and
  tells you why.
- Browsers limit how large an image can be. Safari, and every browser on iOS, caps it at about
  16.7 million pixels, which is roughly 5,800 px of content at 2x. Longer content is exported at a
  lower resolution automatically, and you are told when that happens. Chrome and Edge export about
  16,000 px of content at full resolution.

## Host your own copy

md2pic builds to plain static files, so you can run your own copy for free on GitHub Pages:

1. [Fork this repository](https://github.com/chyok/md2pic/fork). Any repository name works.
2. In your fork, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Open the **Actions** tab and enable workflows for the fork if GitHub asks you to.
4. Push a commit to `main`, or run the **Deploy to GitHub Pages** workflow manually.

Your copy is published at `https://<your-username>.github.io/<repository-name>/`.

To host it anywhere else, run `npm ci && npm run build` and serve the `dist/` folder from any
static file host. All asset paths are relative, so it also works from a subdirectory.

## Development

Requires Node.js 20.19 or later.

```bash
npm ci
```

```bash
npm run dev
```

| Script                    | What it does                                                   |
| ------------------------- | -------------------------------------------------------------- |
| `npm run dev`             | Start the development server with hot reload                   |
| `npm run build`           | Type-check and build the production site into `dist/`          |
| `npm run preview`         | Serve the production build locally                             |
| `npm run lint`            | Lint with ESLint (strict, type-aware rules)                    |
| `npm run format`          | Format all files with Prettier                                 |
| `npm run typecheck`       | Type-check without building                                    |
| `npm test`                | Run the unit tests with Vitest                                 |
| `npm run test:e2e`        | Build the site and run the end-to-end tests with Playwright    |
| `npm run test:e2e:update` | Re-create the screenshot baselines after an intended UI change |

### Tests

Unit tests (`tests/unit/`) cover the pure logic: math delimiter conversion, Markdown rendering
and sanitizing, export scale limits, clipboard handling and table fitting.

End-to-end tests (`tests/e2e/`) drive the built site in Chromium, Firefox and WebKit. They paste
the sample documents in `tests/fixtures/`, export real PNGs and check their size and pixels, and
cover keyboard shortcuts, clipboard fallbacks, the long-content limits, layout overflow, offline
use, and that the page never sends a request to another origin. Install the browsers once before
the first run:

```bash
npx playwright install chromium firefox webkit
```

Screenshot comparisons, tagged `@visual`, run in Chromium against the baselines in
`tests/e2e/__screenshots__/`. Fonts render differently on each operating system, so baselines are
stored per platform and CI skips them.

### How it works

1. A `paste` listener on the document reads `text/plain` from the clipboard event, which needs
   no permission prompt.
2. `\(…\)` and `\[…\]` are rewritten to `$…$` and `$$…$$`, skipping code, so the KaTeX plugin
   can render them.
3. [markdown-it](https://github.com/markdown-it/markdown-it) renders the Markdown with raw HTML
   disabled, [highlight.js](https://highlightjs.org/) colours the code, and
   [KaTeX](https://katex.org/) typesets the math.
4. On export, [modern-screenshot](https://github.com/qq15725/modern-screenshot) draws the preview
   into a canvas at the highest scale the browser allows.
5. The PNG is written to the clipboard from inside the click handler, passing the image as a
   pending promise, which is what Safari requires.

### Project structure

```text
src/
├─ main.ts         # Wires up the page: paste, editor, buttons, shortcuts
├─ render.ts       # Markdown to HTML (markdown-it, KaTeX, task lists)
├─ math.ts         # \( \) and \[ \] delimiter conversion
├─ highlight.ts    # highlight.js with the bundled languages
├─ layout.ts       # Fits wide tables into the image width
├─ capture.ts      # Canvas limits, export scale, PNG rendering
├─ clipboard.ts    # Clipboard write, download fallback, file names
├─ paste.ts        # Reading Markdown from paste events
└─ styles/         # Page layout and the exported image's theme
tests/
├─ unit/           # Vitest
├─ e2e/            # Playwright
└─ fixtures/       # Sample Markdown documents
```

## Roadmap

- Dark and sepia themes, adjustable width, scale and padding
- Rich-text paste: convert HTML selections back to Markdown
- Placeholders for images that cannot be loaded
- Splitting very long content into several images
- Installable, fully offline PWA
- Mermaid diagrams

## License

[MIT](LICENSE)
