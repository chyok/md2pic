/** Reads Markdown from a paste event's clipboard data, normalizing line endings. */
export function markdownFromClipboard(data: DataTransfer | null): string | null {
  const text = data?.getData('text/plain') ?? '';
  return text ? text.replace(/\r\n?/g, '\n') : null;
}

/** True for elements where the browser's native paste should be left alone. */
export function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  if (target instanceof HTMLTextAreaElement) {
    return !target.readOnly && !target.disabled;
  }
  if (target instanceof HTMLInputElement) {
    return !target.readOnly && !target.disabled;
  }
  return target.closest('[contenteditable]:not([contenteditable="false"])') !== null;
}
