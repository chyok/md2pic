import { afterEach, describe, expect, it, vi } from 'vitest';
import { canShareFiles, isGestureError, prefersSharing, shareFiles } from '../../src/share';

function stubNavigator(value: Partial<Navigator>): void {
  vi.stubGlobal('navigator', value);
}

function stubPointer(coarse: boolean): void {
  vi.stubGlobal('matchMedia', (query: string) => ({ matches: coarse, media: query }));
}

const file = new File(['png'], 'image.png', { type: 'image/png' });

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('canShareFiles', () => {
  it('is false without navigator.canShare', () => {
    stubNavigator({});
    expect(canShareFiles()).toBe(false);
  });

  it('asks the browser about an image file', () => {
    const canShare = vi.fn(() => true);
    stubNavigator({ canShare });
    expect(canShareFiles()).toBe(true);
    const data = canShare.mock.calls[0] as unknown as [ShareData];
    expect(data[0].files?.[0]?.type).toBe('image/png');
  });

  it('is false when the browser cannot share files', () => {
    stubNavigator({ canShare: () => false });
    expect(canShareFiles()).toBe(false);
  });

  it('is false when the check throws', () => {
    stubNavigator({
      canShare: () => {
        throw new TypeError('Not supported');
      },
    });
    expect(canShareFiles()).toBe(false);
  });
});

describe('prefersSharing', () => {
  it('is true on touch devices that can share files', () => {
    stubNavigator({ canShare: () => true });
    stubPointer(true);
    expect(prefersSharing()).toBe(true);
  });

  it('is false with a mouse, even when sharing works', () => {
    stubNavigator({ canShare: () => true });
    stubPointer(false);
    expect(prefersSharing()).toBe(false);
  });

  it('is false on touch devices that cannot share files', () => {
    stubNavigator({});
    stubPointer(true);
    expect(prefersSharing()).toBe(false);
  });
});

describe('shareFiles', () => {
  it('passes the files to the share sheet', async () => {
    const share = vi.fn(() => Promise.resolve());
    stubNavigator({ share });
    await expect(shareFiles([file])).resolves.toBe(true);
    expect(share).toHaveBeenCalledExactlyOnceWith({ files: [file] });
  });

  it('resolves to false when the user closes the sheet', async () => {
    stubNavigator({ share: () => Promise.reject(new DOMException('Cancelled', 'AbortError')) });
    await expect(shareFiles([file])).resolves.toBe(false);
  });

  it('rejects for other failures', async () => {
    const error = new DOMException('No gesture', 'NotAllowedError');
    stubNavigator({ share: () => Promise.reject(error) });
    await expect(shareFiles([file])).rejects.toBe(error);
  });
});

describe('isGestureError', () => {
  it('recognizes NotAllowedError only', () => {
    expect(isGestureError(new DOMException('x', 'NotAllowedError'))).toBe(true);
    expect(isGestureError(new DOMException('x', 'AbortError'))).toBe(false);
    expect(isGestureError(new Error('NotAllowedError'))).toBe(false);
    expect(isGestureError(undefined)).toBe(false);
  });
});
