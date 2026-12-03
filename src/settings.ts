/** Preferences remembered between visits. */
export interface Settings {
  /** Copy the image right after Markdown is pasted. Off by default so the clipboard is kept. */
  autoCopy: boolean;
  /** Show the Markdown editor next to the preview on wide screens. */
  showSource: boolean;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = { autoCopy: false, showSource: true };

const STORAGE_KEY = 'md2pic:settings';

/** Parses stored settings, ignoring unknown keys and values of the wrong type. */
export function parseSettings(raw: string | null): Settings {
  const settings: Settings = { ...DEFAULT_SETTINGS };
  if (!raw) return settings;
  let stored: unknown;
  try {
    stored = JSON.parse(raw);
  } catch {
    return settings;
  }
  if (typeof stored !== 'object' || stored === null) return settings;
  for (const key of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
    const value = (stored as Record<string, unknown>)[key];
    if (typeof value === typeof DEFAULT_SETTINGS[key]) {
      settings[key] = value as Settings[typeof key];
    }
  }
  return settings;
}

type SettingsStorage = Pick<Storage, 'getItem' | 'setItem'>;

function defaultStorage(): SettingsStorage | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined; // Storage can be blocked entirely, for example by privacy settings.
  }
}

export function loadSettings(storage = defaultStorage()): Settings {
  try {
    return parseSettings(storage?.getItem(STORAGE_KEY) ?? null);
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: Settings, storage = defaultStorage()): void {
  try {
    storage?.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Quota or privacy errors only mean the choice is not remembered.
  }
}
