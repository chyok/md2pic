/** True when the browser can put an image on the clipboard. */
export function supportsImageClipboard(): boolean {
  return (
    typeof ClipboardItem !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    // `navigator.clipboard` is missing on insecure (non-HTTPS) origins.
    'clipboard' in navigator &&
    typeof navigator.clipboard.write === 'function'
  );
}

/**
 * Writes a PNG to the clipboard.
 *
 * Call this synchronously from the user gesture and pass the image as a promise: Safari rejects
 * clipboard writes that start after an `await`, and rendering the image is asynchronous.
 */
export function writeImageToClipboard(png: Promise<Blob>): Promise<void> {
  // Callers report a failed render themselves; without this, Chromium also logs it as unhandled.
  png.catch(() => undefined);
  const item = new ClipboardItem({ 'image/png': png });
  return navigator.clipboard.write([item]);
}

/**
 * Reads plain text from the clipboard. Browsers ask for permission or show a paste prompt, and
 * reject when the user declines or the API is unavailable.
 */
export async function readClipboardText(): Promise<string> {
  if (!('clipboard' in navigator) || typeof navigator.clipboard.readText !== 'function') {
    throw new Error('this browser cannot read the clipboard');
  }
  return (await navigator.clipboard.readText()).replace(/\r\n?/g, '\n');
}

/** Saves a blob through a temporary download link. */
export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.style.display = 'none';
  document.body.append(link);
  link.click();
  link.remove();
  // Revoking right away can cancel the download in some browsers.
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}

/**
 * Builds a file name such as `md2pic-20261202-093005.png` from the local time. Pages of a split
 * export get a 1-based suffix: `md2pic-20261202-093005-2.png`.
 */
export function exportFilename(date: Date = new Date(), page?: number): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  const day = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
  const time = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
  const suffix = page === undefined ? '' : `-${page}`;
  return `md2pic-${day}-${time}${suffix}.png`;
}

/** Short, human-readable reason for a failed clipboard write. */
export function describeClipboardError(error: unknown): string {
  if (error instanceof DOMException && error.name === 'NotAllowedError') {
    return 'the browser blocked clipboard access';
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return 'the clipboard is unavailable';
}
