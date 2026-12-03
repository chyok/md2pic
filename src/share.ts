/** True when the browser can hand image files to the system share sheet. */
export function canShareFiles(): boolean {
  try {
    const probe = new File([''], 'probe.png', { type: 'image/png' });
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

/**
 * True on touch devices that can share files. There, sharing straight to a chat app is one tap,
 * while an image on the clipboard still needs a long-press and a paste.
 */
export function prefersSharing(): boolean {
  return canShareFiles() && window.matchMedia('(pointer: coarse)').matches;
}

/**
 * Opens the system share sheet. Resolves to `false` when the user closes the sheet without
 * sharing, and rejects for real failures such as an expired user gesture (`NotAllowedError`).
 */
export async function shareFiles(files: File[]): Promise<boolean> {
  try {
    await navigator.share({ files });
    return true;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      return false;
    }
    throw error;
  }
}

export function isGestureError(error: unknown): boolean {
  return error instanceof DOMException && error.name === 'NotAllowedError';
}
