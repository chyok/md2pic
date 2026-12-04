# md2pic

[![CI](https://github.com/chyok/md2pic/actions/workflows/ci.yml/badge.svg)](https://github.com/chyok/md2pic/actions/workflows/ci.yml)
[![Deploy](https://github.com/chyok/md2pic/actions/workflows/deploy.yml/badge.svg)](https://github.com/chyok/md2pic/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Paste Markdown, get one long image on your clipboard.

md2pic is a static web page that renders Markdown the way GitHub does and copies the result as a
single PNG, ready to paste into WeChat, Slack, email or a document. On phones it hands the image
straight to the system share sheet. It runs entirely in your
browser: nothing is uploaded, nothing is tracked, and once the page is open it keeps working
without a network.

**Try it: <https://chyok.github.io/md2pic/>**

![md2pic with the Markdown source on the left and the rendered preview on the right](docs/screenshot.png)

## Why

Answers from ChatGPT, Claude and other assistants are Markdown. Sharing one as an image usually
means a screenshot that cuts off halfway, or a detour through a Markdown editor. md2pic turns it
into two clicks:

1. Click **Copy** under the answer in your assistant.
2. Open md2pic, click **Paste & copy image**, and paste the image wherever you want.

Prefer to check the result first? Press <kbd>Ctrl</kbd>+<kbd>V</kbd> (<kbd>⌘</kbd>+<kbd>V</kbd>
on macOS) anywhere on the page to preview it, then click **Copy image** or press
<kbd>Ctrl</kbd>+<kbd>Enter</kbd> (<kbd>⌘</kbd>+<kbd>Enter</kbd>).

On a phone, tap **Paste** (or paste into the editor), check the result on the **Preview** tab,
and tap **Share image** to send it to a chat app or save it to your photos.

**Paste & copy** stays in the toolbar for the next answer, next to **Copy image** for when you
have edited the text. Download, Clear and settings are in the **⋯** menu. Bookmark the page so
it is always one click away.

## Features

- **Paste anywhere.** No need to click into a text box first: a paste replaces the current text.
  **Paste & copy** reads the clipboard and copies the image in one click, and **Clear** starts
  over. The source also appears in an editor, so you can fix a typo before exporting.
- **Your clipboard, your call.** Pressing <kbd>Ctrl</kbd>+<kbd>V</kbd> only renders. Turn on
  **⋯ → Copy the image automatically after pasting** to copy in the same step; the choice is
  remembered.
- **The whole answer, however long.** The image is rendered from the page, not the screen, so
  nothing gets cut off. Content too long for one sharp image can be split into several, breaking
  between sections, and each image can be copied, shared or saved on its own.
- **Built for phones too.** The editor comes first, the preview is scaled to fit the screen, and
  the exported image keeps its full size. Where the browser supports it, **Share image** opens
  the system share sheet.
- **What assistants actually write:** headings, nested lists, GitHub tables, task lists, block
  quotes, syntax-highlighted code, and math in every common notation (`$…$`, `$$…$$`, `\(…\)`,
  `\[…\]`).
- **Made for images.** Long code lines and wide tables wrap, and wide formulas shrink to fit
  instead of being clipped. `<br>` starts a new line, including inside table cells. The
  background is always opaque, so the image stays readable in dark-mode chats.
- **Five themes.** **Default** (GitHub style), **Dark** for dark-mode chats, **Paper** with warm
  paper and serif type, **Academic** with typeset-paper styling and three-line tables, and
  **Accent** in a colourful article style. Pick one above the preview; it is remembered, and the
  exported image, code highlighting included, follows it.
- **Sharp output.** Exports at 2x for high-density screens.
- **Private by design.** No server, no analytics, no CDN. Every dependency, including the math
  fonts, is bundled with the page. Images linked from the Markdown are shown as placeholders
  until you click one, so pasting never contacts a third-party server.

### Keyboard shortcuts

| Action                    | Windows / Linux                  | macOS                         |
| ------------------------- | -------------------------------- | ----------------------------- |
| Paste and render          | <kbd>Ctrl</kbd>+<kbd>V</kbd>     | <kbd>⌘</kbd>+<kbd>V</kbd>     |
| Copy the image            | <kbd>Ctrl</kbd>+<kbd>Enter</kbd> | <kbd>⌘</kbd>+<kbd>Enter</kbd> |
| Download the image as PNG | <kbd>Ctrl</kbd>+<kbd>S</kbd>     | <kbd>⌘</kbd>+<kbd>S</kbd>     |

### Browser support

The latest Chrome, Edge, Firefox and Safari are supported.

- If the browser refuses to put an image on the clipboard, md2pic opens the share sheet on
  phones, or downloads the PNG on desktops, and tells you why.
- Browsers limit how large an image can be. Safari, and every browser on iOS, caps it at about
  16.7 million pixels, which is roughly 5,800 px of content at 2x. Chrome and Edge export about
  16,000 px of content at full resolution. Longer content is exported as one image at a lower
  resolution, or split into several full-resolution images with **Split into images**.
- Remote images load only if their server allows it. One that fails is shown as a labelled box.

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
and sanitizing, export scale limits, page splitting, clipboard and share handling, saved
settings, and table and formula fitting.

End-to-end tests (`tests/e2e/`) drive the built site in Chromium, Firefox and WebKit. They paste
the sample documents in `tests/fixtures/`, export real PNGs and check their size and pixels, and
cover the Paste & copy, Clear and menu controls, keyboard shortcuts, clipboard and share-sheet
fallbacks, the long-content limits and splitting, the phone layout, layout overflow, offline use,
and that the page never sends a request to another origin unless you load a remote image. Install the browsers once before
the first run:

```bash
npx playwright install chromium firefox webkit
```

Screenshot comparisons, tagged `@visual`, run in Chromium against the baselines in
`tests/e2e/__screenshots__/`. Fonts render differently on each operating system, so baselines are
stored per platform and CI skips them.

### How it works

1. A `paste` listener on the document reads `text/plain` from the clipboard event, which needs
   no permission prompt. The **Paste & copy** and **Paste** buttons use the asynchronous Clipboard API instead.
2. `\(…\)` and `\[…\]` are rewritten to `$…$` and `$$…$$`, skipping code, so the KaTeX plugin
   can render them.
3. [markdown-it](https://github.com/markdown-it/markdown-it) renders the Markdown with raw HTML
   disabled, [highlight.js](https://highlightjs.org/) colours the code, and
   [KaTeX](https://katex.org/) typesets the math.
4. On export, [modern-screenshot](https://github.com/qq15725/modern-screenshot) draws the preview
   into a canvas at the highest scale the browser allows.
5. The PNG is written to the clipboard from inside the click handler, passing the image as a
   pending promise, which is what Safari requires. On phones the image is prepared in the
   background, so the share sheet opens within the tap, as the Web Share API requires.
6. To split, the top-level blocks are measured and grouped into pages that fit the canvas limit,
   preferring breaks before headings. Each page is copied into an off-screen container and
   exported on its own.

### Adding a theme

1. Create `src/styles/themes/<id>.css`. Scope every rule to `.markdown-body.theme-<id>` and set
   the `--md-*` and `--syntax-*` colour variables declared at the top of
   `src/styles/markdown.css`; add rules of your own for anything else, such as fonts.
2. Import the file in `src/main.ts` next to the other themes.
3. Add an entry with its id, label, description and swatch colours to `THEMES` in
   `src/themes.ts`.
4. Add it to the list at the top of `tests/e2e/themes.spec.ts` and run
   `npm run test:e2e:update` to create its screenshot baseline.

### Project structure

```text
src/
├─ main.ts         # Wires up the page: paste, editor, buttons, shortcuts, views
├─ render.ts       # Markdown to HTML (markdown-it, KaTeX, task lists, image placeholders)
├─ math.ts         # \( \) and \[ \] delimiter conversion
├─ highlight.ts    # highlight.js with the bundled languages
├─ layout.ts       # Fits wide tables and formulas into the image width
├─ capture.ts      # Canvas limits, export scale, PNG rendering
├─ pages.ts        # Splitting long content into several images
├─ clipboard.ts    # Clipboard read and write, download fallback, file names
├─ share.ts        # System share sheet (Web Share API)
├─ settings.ts     # Options remembered in local storage
├─ themes.ts       # The list of Markdown themes
├─ paste.ts        # Reading Markdown from paste events
└─ styles/         # Page layout (app.css), the exported image (markdown.css, syntax.css)
                   # and one file per theme in themes/
tests/
├─ unit/           # Vitest
├─ e2e/            # Playwright
└─ fixtures/       # Sample Markdown documents
```

## Roadmap

- Adjustable width, scale and padding
- Rich-text paste: convert HTML selections back to Markdown
- Drafts saved between visits, and opening `.md` files by drag and drop
- Installable, fully offline PWA
- Mermaid diagrams

## License

[MIT](LICENSE)
