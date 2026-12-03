import 'github-markdown-css/github-markdown-light.css';
import 'highlight.js/styles/github.css';
import 'katex/dist/katex.min.css';
import './styles/themes/light.css';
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
  supportsImageClipboard,
  writeImageToClipboard,
} from './clipboard';
import { debounce } from './debounce';
import { fitTables } from './layout';
import { isEditableTarget, markdownFromClipboard } from './paste';
import { renderMarkdown } from './render';
import { SAMPLE_MARKDOWN } from './sample';

const PREFERRED_SCALE = 2;
const RENDER_DELAY_MS = 150;
const COPIED_FEEDBACK_MS = 1500;
const TOAST_MS = 5000;

const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.userAgent);
const limits = canvasLimitsFor(navigator.userAgent);

const source = requireElement('source', HTMLTextAreaElement);
const capture = requireElement('capture', HTMLElement);
const copyButton = requireElement('copy', HTMLButtonElement);
const copyLabel = copyButton.querySelector<HTMLElement>('.button-label') ?? copyButton;
const downloadButton = requireElement('download', HTMLButtonElement);
const toggleSourceButton = requireElement('toggle-source', HTMLButtonElement);
const pasteHint = requireElement('paste-hint', HTMLElement);
const toast = requireElement('toast', HTMLElement);

let busy = false;
let toastTimer: ReturnType<typeof setTimeout> | undefined;
let copiedTimer: ReturnType<typeof setTimeout> | undefined;

function requireElement<T extends HTMLElement>(id: string, type: new () => T): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) {
    throw new Error(`Missing #${id}`);
  }
  return element;
}

function render(): void {
  capture.innerHTML = renderMarkdown(source.value);
  fitTables(capture);
}

const renderSoon = debounce(render, RENDER_DELAY_MS);

function showToast(message: string, tone: 'info' | 'error' = 'info'): void {
  toast.textContent = message;
  toast.dataset.tone = tone;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.hidden = true;
  }, TOAST_MS);
}

function setBusy(value: boolean): void {
  busy = value;
  copyButton.disabled = value;
  downloadButton.disabled = value;
  document.body.toggleAttribute('data-busy', value);
}

function startCapture(): Promise<CaptureResult> {
  return captureElement(capture, { preferredScale: PREFERRED_SCALE, limits });
}

function scaleNotice(plan: ScalePlan): string | null {
  return plan.reduced
    ? `Long content: exported at ${plan.scale}x instead of ${PREFERRED_SCALE}x to stay within browser limits.`
    : null;
}

function reportCaptureError(error: unknown): void {
  if (error instanceof ImageTooLargeError) {
    showToast(
      'This content is too long for one image in this browser. Shorten it, or try Chrome or Edge.',
      'error',
    );
    return;
  }
  console.error(error);
  showToast('Could not render the image. See the browser console for details.', 'error');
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

async function download(): Promise<void> {
  if (busy) return;
  setBusy(true);
  try {
    const result = await startCapture();
    downloadBlob(result.blob, exportFilename());
    const notice = scaleNotice(result.plan);
    if (notice) showToast(notice);
  } catch (error) {
    reportCaptureError(error);
  } finally {
    setBusy(false);
  }
}

async function copy(): Promise<void> {
  if (busy) return;
  setBusy(true);

  // Everything up to the clipboard write must run synchronously inside the user gesture.
  const job = startCapture();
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
      reportCaptureError(error);
      return;
    }

    try {
      await clipboardWrite;
      showCopied();
      const notice = scaleNotice(result.plan);
      if (notice) showToast(notice);
    } catch (error) {
      downloadBlob(result.blob, exportFilename());
      showToast(
        `Could not copy to the clipboard (${describeClipboardError(error)}). Downloaded the PNG instead.`,
        'error',
      );
    }
  } finally {
    setBusy(false);
  }
}

function setSourceVisible(visible: boolean): void {
  document.body.classList.toggle('source-hidden', !visible);
  toggleSourceButton.setAttribute('aria-pressed', String(visible));
  toggleSourceButton.textContent = visible ? 'Hide source' : 'Show source';
}

function onDocumentPaste(event: ClipboardEvent): void {
  if (isEditableTarget(event.target)) {
    // Let the browser paste into the editor; the `input` event re-renders.
    return;
  }
  const markdown = markdownFromClipboard(event.clipboardData);
  if (markdown === null) return;
  event.preventDefault();
  source.value = markdown;
  pasteHint.hidden = true;
  render();
}

function onKeyDown(event: KeyboardEvent): void {
  // Accept either modifier so the shortcuts also work with remapped keyboards.
  const modifier = event.metaKey || event.ctrlKey;
  if (!modifier || event.altKey || event.shiftKey) return;

  if (event.key === 'Enter') {
    event.preventDefault();
    void copy();
  } else if (event.key.toLowerCase() === 's') {
    event.preventDefault();
    void download();
  }
}

function labelShortcuts(): void {
  const prefix = isMac ? '⌘' : 'Ctrl+';
  for (const element of document.querySelectorAll<HTMLElement>('[data-shortcut]')) {
    const key = element.dataset.shortcut ?? '';
    element.textContent = `${prefix}${key === 'Enter' ? '↵' : key}`;
  }
  copyButton.title = `Copy image (${prefix}Enter)`;
  downloadButton.title = `Download PNG (${prefix}S)`;
}

source.value = SAMPLE_MARKDOWN;
render();
labelShortcuts();

source.addEventListener('input', () => {
  pasteHint.hidden = true;
  renderSoon();
});
document.addEventListener('paste', onDocumentPaste);
document.addEventListener('keydown', onKeyDown);
copyButton.addEventListener('click', () => void copy());
downloadButton.addEventListener('click', () => void download());
toggleSourceButton.addEventListener('click', () => {
  setSourceVisible(document.body.classList.contains('source-hidden'));
});
