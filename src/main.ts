import 'github-markdown-css/github-markdown-light.css';
import 'katex/dist/katex.min.css';
import './styles/markdown.css';
import './styles/syntax.css';
import './styles/themes/dark.css';
import './styles/themes/paper.css';
import './styles/themes/academic.css';
import './styles/themes/accent.css';
import './styles/app.css';

import {
  canvasLimitsFor,
  captureElement,
  ImageTooLargeError,
  type CaptureResult,
  type ScalePlan,
} from './capture';
import {
  describeClipboardError,
  downloadBlob,
  exportFilename,
  readClipboardText,
  supportsImageClipboard,
  writeImageToClipboard,
} from './clipboard';
import { debounce } from './debounce';
import { fitContent } from './layout';
import { capturePages, planDocumentPages, type PageRange } from './pages';
import { isEditableTarget, markdownFromClipboard } from './paste';
import { renderMarkdown } from './render';
import { SAMPLE_MARKDOWN } from './sample';
import { loadSettings, saveSettings } from './settings';
import { canShareFiles, isGestureError, prefersSharing, shareFiles } from './share';
import { isThemeId, themeClass, THEMES } from './themes';

const PREFERRED_SCALE = 2;
const RENDER_DELAY_MS = 150;
const WARM_UP_DELAY_MS = 400;
const COPIED_FEEDBACK_MS = 1500;
const TOAST_MS = 6000;
const DOWNLOAD_INTERVAL_MS = 250;

type View = 'edit' | 'preview';

/** The clipboard could not be read, or held no text. */
class PasteError extends Error {
  override name = 'PasteError';
}

const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
const shortcutPrefix = isMac ? '⌘' : 'Ctrl+';
const limits = canvasLimitsFor(navigator.userAgent);
const sharing = prefersSharing();
const narrowScreen = window.matchMedia('(max-width: 760px)');
const settings = loadSettings();

const source = requireElement('source', HTMLTextAreaElement);
const capture = requireElement('capture', HTMLElement);
const paper = requireElement('paper', HTMLElement);
const sourcePane = requireElement('source-pane', HTMLElement);
const previewPane = requireElement('preview-pane', HTMLElement);
const copyButton = requireElement('copy', HTMLButtonElement);
const copyLabel = copyButton.querySelector<HTMLElement>('.button-label') ?? copyButton;
const tabEdit = requireElement('tab-edit', HTMLButtonElement);
const tabPreview = requireElement('tab-preview', HTMLButtonElement);
const menu = requireElement('more', HTMLDetailsElement);
const pasteHint = requireElement('paste-hint', HTMLElement);
const themePicker = requireElement('theme-picker', HTMLElement);
const autoCopyInput = requireElement('auto-copy', HTMLInputElement);
const showSourceInput = requireElement('show-source', HTMLInputElement);
const splitNotice = requireElement('split-notice', HTMLElement);
const splitNoticeText = requireElement('split-notice-text', HTMLElement);
const toast = requireElement('toast', HTMLElement);
const toastText = requireElement('toast-text', HTMLElement);
const toastAction = requireElement('toast-action', HTMLButtonElement);
const pagesDialog = requireElement('pages-dialog', HTMLDialogElement);
const pagesTitle = requireElement('pages-title', HTMLElement);
const pagesStatus = requireElement('pages-status', HTMLElement);
const pagesList = requireElement('pages-list', HTMLOListElement);

/** Remote images the user chose to load; all others stay placeholders. */
const loadedImages = new Set<string>();

/** Increases on every render, so cached exports know when they are stale. */
let version = 0;
let busy = false;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let copiedTimer: ReturnType<typeof setTimeout> | undefined;
let toastActionHandler: (() => void) | undefined;
let pageResults: { files: File[]; urls: string[] } | undefined;

interface ExportEntry {
  version: number;
  promise: Promise<CaptureResult>;
  result?: CaptureResult;
}

/** The export of the current render, kept so repeated exports and Share are instant. */
let currentExport: ExportEntry | undefined;

function requireElement<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) {
    throw new Error(`Missing #${id}`);
  }
  return element;
}

function isEmpty(): boolean {
  return source.value.trim() === '';
}

// Rendering

function render(): void {
  renderSoon.cancel();
  version += 1;
  currentExport = undefined;

  const empty = isEmpty();
  document.body.classList.toggle('is-empty', empty);
  capture.innerHTML = empty ? '' : renderMarkdown(source.value, { loadedImages });
  relayout();
  updateButtons();
  if (sharing && !empty) warmUpSoon();

  // Math fonts load on first use and change formula widths, so fit again once they arrive.
  const rendered = version;
  void document.fonts.ready.then(() => {
    if (rendered === version) relayout();
  });
}

/** Re-applies layout fixes that depend on measured sizes. */
function relayout(): void {
  fitContent(capture);
  updatePaper();
  updateSplitNotice();
}

const renderSoon = debounce(render, RENDER_DELAY_MS);

/** On phones, Share must open within the tap, so the image is prepared in advance. */
const warmUpSoon = debounce(() => {
  if (!isEmpty()) exportCurrent().catch(() => undefined);
}, WARM_UP_DELAY_MS);

/** Scales the 720px-wide preview down to fit narrow screens without changing the export. */
function updatePaper(): void {
  const style = getComputedStyle(previewPane);
  const available =
    previewPane.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const width = capture.offsetWidth;
  const scale = width > 0 && available > 0 ? Math.min(1, available / width) : 1;
  paper.style.setProperty('--paper-scale', String(scale));
  paper.style.width = `${width * scale}px`;
  paper.style.height = `${capture.offsetHeight * scale}px`;
}

function pagePlan(): PageRange[] {
  return planDocumentPages(capture, PREFERRED_SCALE, limits);
}

function updateSplitNotice(): void {
  const count = isEmpty() ? 1 : pagePlan().length;
  splitNotice.hidden = count <= 1;
  splitNoticeText.textContent = `Too long for one sharp image in this browser. It fits in ${count} images.`;
}

// Exporting

function exportCurrent(): Promise<CaptureResult> {
  renderSoon.flush();
  if (currentExport?.version === version) return currentExport.promise;

  const entry: ExportEntry = {
    version,
    promise: captureElement(capture, { preferredScale: PREFERRED_SCALE, limits }),
  };
  entry.promise.then(
    (result) => {
      entry.result = result;
    },
    () => {
      if (currentExport === entry) currentExport = undefined;
    },
  );
  currentExport = entry;
  return entry.promise;
}

/** The finished export of the current text, if it is already available. */
function readyExport(): CaptureResult | undefined {
  renderSoon.flush();
  return currentExport?.version === version ? currentExport.result : undefined;
}

function updateButtons(): void {
  const disabled = busy || isEmpty();
  for (const button of document.querySelectorAll<HTMLButtonElement>(
    '[data-action="copy"], [data-action="share"], [data-action="download"], [data-action="split"]',
  )) {
    button.disabled = disabled;
  }
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-action="clear"]')) {
    button.disabled = isEmpty();
  }
}

function setBusy(value: boolean): void {
  busy = value;
  document.body.toggleAttribute('data-busy', value);
  updateButtons();
}

function toPngFile(blob: Blob, name = exportFilename()): File {
  return new File([blob], name, { type: 'image/png' });
}

function scaleNotice(plan: ScalePlan): void {
  if (!plan.reduced) return;
  showToast(
    `Long content: exported at ${plan.scale}x instead of ${PREFERRED_SCALE}x to stay within browser limits.`,
    { action: { label: 'Split into images', run: () => void openPages() } },
  );
}

function reportError(error: unknown): void {
  if (error instanceof PasteError) {
    showToast(error.message, { tone: 'error' });
    return;
  }
  if (error instanceof ImageTooLargeError) {
    showToast('This content is too long for one image in this browser.', {
      tone: 'error',
      action: { label: 'Split into images', run: () => void openPages() },
    });
    return;
  }
  console.error(error);
  showToast('Could not render the image. See the browser console for details.', {
    tone: 'error',
  });
}

function showCopied(): void {
  copyLabel.textContent = 'Copied ✓';
  copyButton.classList.add('is-done');
  clearTimeout(copiedTimer);
  copiedTimer = setTimeout(() => {
    copyLabel.textContent = 'Copy image';
    copyButton.classList.remove('is-done');
  }, COPIED_FEEDBACK_MS);
}

/**
 * Copies the image produced by `job`. Must be called synchronously from the user gesture:
 * Safari only accepts clipboard writes that start before any `await`.
 */
async function copyImage(job: Promise<CaptureResult>): Promise<void> {
  setBusy(true);
  let clipboardWrite: Promise<void>;
  try {
    clipboardWrite = supportsImageClipboard()
      ? writeImageToClipboard(job.then((result) => result.blob))
      : Promise.reject(new Error('this browser cannot copy images'));
  } catch (error) {
    clipboardWrite = Promise.reject(error instanceof Error ? error : new Error(String(error)));
  }
  // Handled below once the capture settles; this only prevents an unhandled-rejection warning.
  clipboardWrite.catch(() => undefined);

  try {
    let result: CaptureResult;
    try {
      result = await job;
    } catch (error) {
      reportError(error);
      return;
    }

    try {
      await clipboardWrite;
      showCopied();
      scaleNotice(result.plan);
    } catch (error) {
      await deliverFallback(
        result,
        `Could not copy to the clipboard (${describeClipboardError(error)}).`,
      );
    }
  } finally {
    setBusy(false);
  }
}

/** Offers the image another way when the clipboard is unavailable: share sheet, then download. */
async function deliverFallback(result: CaptureResult, reason: string): Promise<void> {
  if (sharing) {
    try {
      await shareFiles([toPngFile(result.blob)]);
      return;
    } catch (error) {
      if (isGestureError(error)) {
        showToast(`${reason} The image is ready to share.`, {
          action: { label: 'Share', run: () => void shareResult(result) },
        });
        return;
      }
    }
  }
  downloadBlob(result.blob, exportFilename());
  showToast(`${reason} Downloaded the PNG instead.`, { tone: 'error' });
}

async function shareResult(result: CaptureResult): Promise<void> {
  try {
    if (await shareFiles([toPngFile(result.blob)])) scaleNotice(result.plan);
  } catch (error) {
    if (isGestureError(error)) {
      // The image took too long for the original tap; a new tap opens the sheet instantly.
      showToast('The image is ready.', {
        action: { label: 'Share', run: () => void shareResult(result) },
      });
      return;
    }
    downloadBlob(result.blob, exportFilename());
    showToast('Could not open the share sheet. Downloaded the PNG instead.', { tone: 'error' });
  }
}

async function shareImage(): Promise<void> {
  if (busy || isEmpty()) return;
  const ready = readyExport();
  if (ready) {
    await shareResult(ready);
    return;
  }
  setBusy(true);
  let result: CaptureResult;
  try {
    result = await exportCurrent();
  } catch (error) {
    reportError(error);
    return;
  } finally {
    setBusy(false);
  }
  await shareResult(result);
}

function copy(): void {
  if (busy || isEmpty()) return;
  void copyImage(exportCurrent());
}

async function download(): Promise<void> {
  if (busy || isEmpty()) return;
  setBusy(true);
  try {
    const result = await exportCurrent();
    downloadBlob(result.blob, exportFilename());
    scaleNotice(result.plan);
  } catch (error) {
    reportError(error);
  } finally {
    setBusy(false);
  }
}

// Split export

function releasePages(): void {
  for (const url of pageResults?.urls ?? []) URL.revokeObjectURL(url);
  pageResults = undefined;
  pagesList.replaceChildren();
}

async function openPages(): Promise<void> {
  if (busy || isEmpty()) return;
  hideToast();
  renderSoon.flush();
  const pages = pagePlan();
  releasePages();
  pagesTitle.textContent = pages.length === 1 ? '1 image' : `${pages.length} images`;
  pagesStatus.textContent = 'Rendering…';
  pagesDialog.showModal();
  setBusy(true);

  try {
    const results = await capturePages(capture, pages, {
      preferredScale: PREFERRED_SCALE,
      limits,
      onProgress: (index, total) => {
        pagesStatus.textContent = `Rendering image ${index + 1} of ${total}…`;
      },
    });
    const date = new Date();
    const files = results.map((result, index) =>
      toPngFile(result.blob, exportFilename(date, index + 1)),
    );
    pageResults = { files, urls: files.map((file) => URL.createObjectURL(file)) };
    pagesList.replaceChildren(...files.map((_file, index) => pageItem(index, files.length)));
    pagesStatus.textContent =
      files.length === 1
        ? 'Everything fits in one image.'
        : 'Split between sections. Each image can be copied or saved on its own.';
  } catch (error) {
    pagesDialog.close();
    reportError(error);
  } finally {
    setBusy(false);
  }
}

function pageItem(index: number, total: number): HTMLLIElement {
  const item = document.createElement('li');
  item.className = 'page-item';
  const image = document.createElement('img');
  image.src = pageResults?.urls[index] ?? '';
  image.alt = `Image ${index + 1} of ${total}`;
  const bar = document.createElement('div');
  bar.className = 'page-bar';
  const label = document.createElement('span');
  label.textContent = `${index + 1} / ${total}`;
  bar.append(label);
  const actions: [string, string][] = sharing
    ? [
        ['page-share', 'Share'],
        ['page-download', 'Save'],
      ]
    : [
        ['page-copy', 'Copy'],
        ['page-download', 'Download'],
      ];
  for (const [action, text] of actions) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button';
    button.dataset.action = action;
    button.dataset.index = String(index);
    button.textContent = text;
    bar.append(button);
  }
  item.append(image, bar);
  return item;
}

function pageFile(button: HTMLElement): File | undefined {
  return pageResults?.files[Number(button.dataset.index)];
}

function copyPage(button: HTMLButtonElement): void {
  const file = pageFile(button);
  if (!file) return;
  writeImageToClipboard(Promise.resolve(file)).then(
    () => {
      button.textContent = 'Copied ✓';
      setTimeout(() => {
        button.textContent = 'Copy';
      }, COPIED_FEEDBACK_MS);
    },
    (error: unknown) => {
      downloadBlob(file, file.name);
      showToast(
        `Could not copy to the clipboard (${describeClipboardError(error)}). Downloaded the PNG instead.`,
        { tone: 'error' },
      );
    },
  );
}

function downloadPages(): void {
  pageResults?.files.forEach((file, index) => {
    // Spaced out so browsers do not drop rapid consecutive downloads.
    setTimeout(() => {
      downloadBlob(file, file.name);
    }, index * DOWNLOAD_INTERVAL_MS);
  });
}

function sharePages(files: File[]): void {
  shareFiles(files).catch(() => {
    showToast('Could not share these images together. Share or save them one at a time.', {
      tone: 'error',
    });
  });
}

// Input

function setView(view: View): void {
  document.body.dataset.view = view;
  tabEdit.setAttribute('aria-selected', String(view === 'edit'));
  tabPreview.setAttribute('aria-selected', String(view === 'preview'));
  const narrow = narrowScreen.matches;
  sourcePane.inert = narrow && view === 'preview';
  previewPane.inert = narrow && view === 'edit';
  updatePaper();
  revealSelectedTheme();
}

function applyMarkdown(markdown: string): void {
  source.value = markdown;
  render();
  setView('preview');
}

function pasteError(error: unknown): PasteError {
  if (error instanceof PasteError) return error;
  return new PasteError(
    `Could not read the clipboard. Press ${shortcutPrefix}V on the page to paste instead.`,
  );
}

/** Replaces the text with the clipboard, and copies the image too when `andCopy` is set. */
function pasteFromClipboard(andCopy: boolean): void {
  if (busy) return;
  const pasted = readClipboardText().then(
    (text) => {
      if (!text.trim()) throw new PasteError('The clipboard has no text to paste.');
      applyMarkdown(text);
    },
    (error: unknown) => {
      throw pasteError(error);
    },
  );

  if (andCopy) {
    // The clipboard write starts now, inside the click, and waits for the pasted render.
    void copyImage(pasted.then(() => exportCurrent()));
  } else {
    pasted.catch((error: unknown) => {
      reportError(error);
      setView('edit');
      source.focus();
    });
  }
}

function clear(): void {
  source.value = '';
  render();
  setView('edit');
  source.focus();
}

function onDocumentPaste(event: ClipboardEvent): void {
  if (isEditableTarget(event.target)) {
    // Let the browser paste into the editor; the `input` event re-renders.
    return;
  }
  const markdown = markdownFromClipboard(event.clipboardData);
  if (markdown === null) return;
  event.preventDefault();
  applyMarkdown(markdown);
  if (settings.autoCopy) copy();
}

function onSourceInput(event: Event): void {
  if (
    settings.autoCopy &&
    event instanceof InputEvent &&
    event.inputType === 'insertFromPaste' &&
    !isEmpty()
  ) {
    // Still inside the paste gesture, so the clipboard write is allowed.
    render();
    copy();
    return;
  }
  renderSoon();
}

function onKeyDown(event: KeyboardEvent): void {
  if (event.key === 'Escape' && menu.open) {
    menu.open = false;
    menu.querySelector('summary')?.focus();
    return;
  }
  // Accept either modifier so the shortcuts also work with remapped keyboards.
  const modifier = event.metaKey || event.ctrlKey;
  if (!modifier || event.altKey || event.shiftKey) return;

  if (event.key === 'Enter') {
    event.preventDefault();
    copy();
  } else if (event.key.toLowerCase() === 's') {
    event.preventDefault();
    void download();
  }
}

function onImagePlaceholder(event: MouseEvent): void {
  const target = event.target instanceof Element ? event.target : null;
  const placeholder = target?.closest<HTMLElement>('.image-placeholder');
  const src = placeholder?.dataset.src;
  if (!src) return;
  loadedImages.add(src);
  render();
}

function onImageError(event: Event): void {
  const image = event.target;
  if (!(image instanceof HTMLImageElement)) return;
  const box = document.createElement('span');
  box.className = 'image-failed';
  box.textContent = `Image could not be loaded${image.alt ? `: ${image.alt}` : ''}`;
  image.replaceWith(box);
  relayout();
}

// Toasts and settings

interface ToastOptions {
  tone?: 'info' | 'error';
  action?: { label: string; run: () => void };
}

function showToast(message: string, { tone = 'info', action }: ToastOptions = {}): void {
  toastText.textContent = message;
  toast.dataset.tone = tone;
  toastAction.hidden = !action;
  toastAction.textContent = action?.label ?? '';
  toastActionHandler = action?.run;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, TOAST_MS);
}

function hideToast(): void {
  clearTimeout(toastTimer);
  toast.hidden = true;
  toastActionHandler = undefined;
}

function applySettings(): void {
  autoCopyInput.checked = settings.autoCopy;
  pasteHint.textContent = sharing
    ? 'Or type in the editor.'
    : settings.autoCopy
      ? `Or press ${shortcutPrefix}V anywhere on the page.`
      : `Or press ${shortcutPrefix}V to paste and preview first.`;
  showSourceInput.checked = settings.showSource;
  document.body.classList.toggle('source-hidden', !settings.showSource);
  updatePaper();
}

function buildThemePicker(): void {
  themePicker.replaceChildren(
    ...THEMES.map((theme) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'theme-option';
      button.dataset.action = 'theme';
      button.dataset.theme = theme.id;
      button.title = `${theme.label}: ${theme.description}`;
      const swatch = document.createElement('span');
      swatch.className = 'theme-swatch';
      swatch.style.backgroundColor = theme.swatch.fill;
      swatch.style.borderColor = theme.swatch.ring;
      button.append(swatch, theme.label);
      return button;
    }),
  );
}

function applyTheme(): void {
  for (const theme of THEMES) {
    capture.classList.toggle(themeClass(theme.id), theme.id === settings.theme);
  }
  for (const button of themePicker.querySelectorAll<HTMLButtonElement>('.theme-option')) {
    button.setAttribute('aria-pressed', String(button.dataset.theme === settings.theme));
  }
  revealSelectedTheme();
}

/** On phones the picker scrolls sideways; keep the selected theme in view. */
function revealSelectedTheme(): void {
  const selected = themePicker.querySelector<HTMLElement>('[aria-pressed="true"]');
  if (!selected || themePicker.scrollWidth <= themePicker.clientWidth) return;
  // Set scrollLeft directly: scrollIntoView could also scroll the page.
  themePicker.scrollLeft =
    selected.offsetLeft -
    themePicker.offsetLeft -
    (themePicker.clientWidth - selected.offsetWidth) / 2;
}

function selectTheme(button: HTMLButtonElement): void {
  const id = button.dataset.theme;
  if (!isThemeId(id) || id === settings.theme) return;
  settings.theme = id;
  saveSettings(settings);
  applyTheme();
  // Fonts and spacing differ between themes, so the layout and any cached export are stale.
  render();
}

function labelShortcuts(): void {
  for (const element of document.querySelectorAll<HTMLElement>('[data-shortcut]')) {
    const key = element.dataset.shortcut ?? '';
    element.textContent = `${shortcutPrefix}${key === 'Enter' ? '↵' : key}`;
  }
  copyButton.title = `Copy image (${shortcutPrefix}Enter)`;
}

const ACTIONS: Record<string, (button: HTMLButtonElement) => void> = {
  paste: () => {
    pasteFromClipboard(false);
  },
  'paste-copy': () => {
    pasteFromClipboard(true);
  },
  clear,
  copy,
  share: () => void shareImage(),
  download: () => void download(),
  'load-example': () => {
    applyMarkdown(SAMPLE_MARKDOWN);
  },
  split: () => void openPages(),
  theme: selectTheme,
  'view-edit': () => {
    setView('edit');
  },
  'view-preview': () => {
    setView('preview');
  },
  'close-pages': () => {
    pagesDialog.close();
  },
  'download-pages': downloadPages,
  'share-pages': () => {
    if (pageResults) sharePages(pageResults.files);
  },
  'page-copy': copyPage,
  'page-share': (button) => {
    const file = pageFile(button);
    if (file) sharePages([file]);
  },
  'page-download': (button) => {
    const file = pageFile(button);
    if (file) downloadBlob(file, file.name);
  },
};

function onClick(event: MouseEvent): void {
  const target = event.target instanceof Element ? event.target : null;
  if (!target?.closest('#more')) menu.open = false;

  const button = target?.closest<HTMLButtonElement>('button[data-action]');
  const run = button?.dataset.action ? ACTIONS[button.dataset.action] : undefined;
  if (!button || !run || button.disabled) return;
  if (button.closest('#more')) menu.open = false;
  run(button);
}

// Start-up

document.body.classList.toggle('prefers-share', sharing);
document.body.classList.toggle('can-share', canShareFiles());
labelShortcuts();
buildThemePicker();
applyTheme();
applySettings();
render();
setView('edit');

source.addEventListener('input', onSourceInput);
document.addEventListener('paste', onDocumentPaste);
document.addEventListener('keydown', onKeyDown);
document.addEventListener('click', onClick);
capture.addEventListener('click', onImagePlaceholder);
// `error` does not bubble, so listen during the capture phase.
capture.addEventListener('error', onImageError, true);
capture.addEventListener('load', relayout, true);
toastAction.addEventListener('click', () => {
  const run = toastActionHandler;
  hideToast();
  run?.();
});
pagesDialog.addEventListener('close', releasePages);
autoCopyInput.addEventListener('change', () => {
  settings.autoCopy = autoCopyInput.checked;
  saveSettings(settings);
  applySettings();
});
showSourceInput.addEventListener('change', () => {
  settings.showSource = showSourceInput.checked;
  saveSettings(settings);
  applySettings();
});
narrowScreen.addEventListener('change', () => {
  setView(document.body.dataset.view === 'preview' ? 'preview' : 'edit');
});
new ResizeObserver(updatePaper).observe(previewPane);
new ResizeObserver(updatePaper).observe(capture);
