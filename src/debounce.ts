export interface Debounced<Args extends unknown[]> {
  (...args: Args): void;
  /** Runs a pending call immediately. Does nothing when no call is pending. */
  flush(): void;
  /** Drops a pending call. */
  cancel(): void;
}

/** Delays calls to `fn` until `wait` ms have passed without another call. */
export function debounce<Args extends unknown[]>(
  fn: (...args: Args) => void,
  wait: number,
): Debounced<Args> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending: Args | undefined;

  const run = (): void => {
    clearTimeout(timer);
    timer = undefined;
    const args = pending;
    pending = undefined;
    if (args) fn(...args);
  };

  const debounced = (...args: Args): void => {
    pending = args;
    clearTimeout(timer);
    timer = setTimeout(run, wait);
  };
  debounced.flush = run;
  debounced.cancel = (): void => {
    clearTimeout(timer);
    timer = undefined;
    pending = undefined;
  };
  return debounced;
}
