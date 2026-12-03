import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  describeClipboardError,
  downloadBlob,
  exportFilename,
  supportsImageClipboard,
  writeImageToClipboard,
} from '../../src/clipboard';

class FakeClipboardItem {
  constructor(readonly items: Record<string, Promise<Blob>>) {}
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('exportFilename', () => {
  it('formats the local date and time with zero padding', () => {
    expect(exportFilename(new Date(2026, 0, 5, 3, 4, 9))).toBe('md2pic-20260105-030409.png');
  });

  it('formats two-digit values as-is', () => {
    expect(exportFilename(new Date(2026, 11, 31, 23, 59, 58))).toBe('md2pic-20261231-235958.png');
  });
});

describe('supportsImageClipboard', () => {
  it('is false without ClipboardItem', () => {
    vi.stubGlobal('ClipboardItem', undefined);
    expect(supportsImageClipboard()).toBe(false);
  });

  it('is false without navigator.clipboard.write', () => {
    vi.stubGlobal('ClipboardItem', FakeClipboardItem);
    vi.stubGlobal('navigator', {});
    expect(supportsImageClipboard()).toBe(false);
  });

  it('is true when both are available', () => {
    vi.stubGlobal('ClipboardItem', FakeClipboardItem);
    vi.stubGlobal('navigator', { clipboard: { write: vi.fn() } });
    expect(supportsImageClipboard()).toBe(true);
  });
});

describe('writeImageToClipboard', () => {
  it('writes the pending PNG promise synchronously as a ClipboardItem', () => {
    const write = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('ClipboardItem', FakeClipboardItem);
    vi.stubGlobal('navigator', { clipboard: { write } });

    const png = new Promise<Blob>(() => undefined);
    void writeImageToClipboard(png);

    // The write must start before the image promise settles (Safari user-gesture rule).
    expect(write).toHaveBeenCalledTimes(1);
    const [items] = write.mock.calls[0] as [FakeClipboardItem[]];
    expect(items).toHaveLength(1);
    expect(items[0]?.items['image/png']).toBe(png);
  });

  it('propagates clipboard rejections', async () => {
    const error = new DOMException('Denied', 'NotAllowedError');
    vi.stubGlobal('ClipboardItem', FakeClipboardItem);
    vi.stubGlobal('navigator', { clipboard: { write: vi.fn().mockRejectedValue(error) } });
    await expect(writeImageToClipboard(Promise.resolve(new Blob()))).rejects.toBe(error);
  });
});

describe('downloadBlob', () => {
  it('clicks a temporary link with the file name and revokes the URL later', () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn().mockReturnValue('blob:test');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL, revokeObjectURL }));
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      expect(this.download).toBe('out.png');
      expect(this.getAttribute('href')).toBe('blob:test');
      expect(this.isConnected).toBe(true);
    });

    const blob = new Blob(['x'], { type: 'image/png' });
    downloadBlob(blob, 'out.png');

    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(click).toHaveBeenCalledTimes(1);
    expect(document.querySelector('a[download]')).toBeNull();
    expect(revokeObjectURL).not.toHaveBeenCalled();

    vi.runAllTimers();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:test');
  });
});

describe('describeClipboardError', () => {
  it('explains permission errors', () => {
    expect(describeClipboardError(new DOMException('x', 'NotAllowedError'))).toBe(
      'the browser blocked clipboard access',
    );
  });

  it('uses the error message when present', () => {
    expect(describeClipboardError(new Error('boom'))).toBe('boom');
  });

  it('falls back for unknown values', () => {
    expect(describeClipboardError('weird')).toBe('the clipboard is unavailable');
    expect(describeClipboardError(new Error(''))).toBe('the clipboard is unavailable');
  });
});
