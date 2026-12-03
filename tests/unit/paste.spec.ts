import { describe, expect, it } from 'vitest';
import { isEditableTarget, markdownFromClipboard } from '../../src/paste';

function clipboardData(entries: Record<string, string>): DataTransfer {
  return {
    getData: (type: string) => entries[type] ?? '',
  } as DataTransfer;
}

describe('markdownFromClipboard', () => {
  it('returns plain text', () => {
    expect(markdownFromClipboard(clipboardData({ 'text/plain': '# Hi' }))).toBe('# Hi');
  });

  it('normalizes CRLF and CR line endings', () => {
    expect(markdownFromClipboard(clipboardData({ 'text/plain': 'a\r\nb\rc' }))).toBe('a\nb\nc');
  });

  it('returns null when there is no text', () => {
    expect(markdownFromClipboard(null)).toBeNull();
    expect(markdownFromClipboard(clipboardData({}))).toBeNull();
    expect(markdownFromClipboard(clipboardData({ 'image/png': 'binary' }))).toBeNull();
  });
});

describe('isEditableTarget', () => {
  it('accepts text areas and inputs', () => {
    expect(isEditableTarget(document.createElement('textarea'))).toBe(true);
    expect(isEditableTarget(document.createElement('input'))).toBe(true);
  });

  it('accepts content-editable elements and their descendants', () => {
    const editor = document.createElement('div');
    editor.setAttribute('contenteditable', 'true');
    const child = document.createElement('span');
    editor.append(child);
    expect(isEditableTarget(editor)).toBe(true);
    expect(isEditableTarget(child)).toBe(true);

    const disabled = document.createElement('div');
    disabled.setAttribute('contenteditable', 'false');
    expect(isEditableTarget(disabled)).toBe(false);
  });

  it('rejects read-only or disabled fields', () => {
    const readOnly = document.createElement('textarea');
    readOnly.readOnly = true;
    const disabled = document.createElement('input');
    disabled.disabled = true;
    expect(isEditableTarget(readOnly)).toBe(false);
    expect(isEditableTarget(disabled)).toBe(false);
  });

  it('rejects ordinary elements and non-elements', () => {
    expect(isEditableTarget(document.body)).toBe(false);
    expect(isEditableTarget(document.createElement('div'))).toBe(false);
    expect(isEditableTarget(document)).toBe(false);
    expect(isEditableTarget(null)).toBe(false);
  });
});
