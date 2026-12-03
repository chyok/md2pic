import { afterEach, describe, expect, it, vi } from 'vitest';
import { debounce } from '../../src/debounce';

afterEach(() => {
  vi.useRealTimers();
});

describe('debounce', () => {
  it('runs once after the last call, with the last arguments', () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const debounced = debounce(fn, 150);

    debounced('a');
    vi.advanceTimersByTime(100);
    debounced('b');
    vi.advanceTimersByTime(149);
    expect(fn).not.toHaveBeenCalled();

    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith('b');
  });

  it('runs again for calls after the delay', () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const debounced = debounce(fn, 50);

    debounced();
    vi.advanceTimersByTime(50);
    debounced();
    vi.advanceTimersByTime(50);
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it('flush runs a pending call right away and only once', () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const debounced = debounce(fn, 150);

    debounced('latest');
    debounced.flush();
    expect(fn).toHaveBeenCalledExactlyOnceWith('latest');

    vi.advanceTimersByTime(500);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('flush does nothing when no call is pending', () => {
    const fn = vi.fn();
    debounce(fn, 150).flush();
    expect(fn).not.toHaveBeenCalled();
  });

  it('cancel drops a pending call', () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const debounced = debounce(fn, 150);

    debounced();
    debounced.cancel();
    vi.advanceTimersByTime(500);
    debounced.flush();
    expect(fn).not.toHaveBeenCalled();
  });
});
