import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, loadSettings, parseSettings, saveSettings } from '../../src/settings';

class MemoryStorage {
  readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

class BlockedStorage {
  getItem(): string | null {
    throw new DOMException('Blocked', 'SecurityError');
  }

  setItem(): void {
    throw new DOMException('Full', 'QuotaExceededError');
  }
}

describe('parseSettings', () => {
  it('uses the defaults when nothing is stored', () => {
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS);
  });

  it('keeps automatic copy off by default', () => {
    expect(DEFAULT_SETTINGS.autoCopy).toBe(false);
    expect(DEFAULT_SETTINGS.showSource).toBe(true);
  });

  it('reads stored values', () => {
    expect(parseSettings('{"autoCopy":true,"showSource":false}')).toEqual({
      autoCopy: true,
      showSource: false,
    });
  });

  it('fills in missing keys with defaults', () => {
    expect(parseSettings('{"autoCopy":true}')).toEqual({ autoCopy: true, showSource: true });
  });

  it('ignores values of the wrong type and unknown keys', () => {
    expect(parseSettings('{"autoCopy":"yes","showSource":0,"other":true}')).toEqual(
      DEFAULT_SETTINGS,
    );
  });

  it('ignores invalid JSON and non-object values', () => {
    expect(parseSettings('{oops')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('null')).toEqual(DEFAULT_SETTINGS);
    expect(parseSettings('[true]')).toEqual(DEFAULT_SETTINGS);
  });

  it('returns a fresh object each time', () => {
    const settings = parseSettings(null);
    settings.autoCopy = true;
    expect(DEFAULT_SETTINGS.autoCopy).toBe(false);
  });
});

describe('loadSettings and saveSettings', () => {
  it('round-trips through storage', () => {
    const storage = new MemoryStorage();
    saveSettings({ autoCopy: true, showSource: false }, storage);
    expect(loadSettings(storage)).toEqual({ autoCopy: true, showSource: false });
  });

  it('falls back to the defaults when storage is blocked', () => {
    const storage = new BlockedStorage();
    expect(loadSettings(storage)).toEqual(DEFAULT_SETTINGS);
    expect(() => {
      saveSettings({ autoCopy: true, showSource: true }, storage);
    }).not.toThrow();
  });

  it('works without any storage', () => {
    expect(loadSettings(undefined)).toEqual(DEFAULT_SETTINGS);
  });
});
