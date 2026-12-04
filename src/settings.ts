import { DEFAULT_THEME, isThemeId, type ThemeId } from './themes';

/** Preferences remembered between visits. */
export interface Settings {
  /** Copy the image right after Markdown is pasted. Off by default so the clipboard is kept. */
  autoCopy: boolean;
  /** Show the Markdown editor next to the preview on wide screens. */
  showSource: boolean;
  /** Look of the rendered Markdown and the exported image. */
  theme: ThemeId;
}

export const DEFAULT_SETTINGS: Readonly<Settings> = {
  autoCopy: false,
  showSource: true,
  theme: DEFAULT_THEME,
};

const STORAGE_KEY = 'md2pic:settings';

/** Parses stored settings, ignoring unknown keys and invalid values. */
export function parseSettings(raw: string | null): Settings {
  let stored: unknown;
  try {
    stored = raw ? JSON.parse(raw) : null;
  } catch {
    stored = null;
  }
  const record: Record<string, unknown> =
    typeof stored === 'object' && stored !== null && !Array.isArray(stored)
      ? (stored as Record<string, unknown>)
      : {};
  const { autoCopy, showSource, theme } = record;
  return {
    autoCopy: typeof autoCopy === 'boolean' ? autoCopy : DEFAULT_SETTINGS.autoCopy,
    showSource: typeof showSource === 'boolean' ? showSource : DEFAULT_SETTINGS.showSource,
    // Themes can be renamed or removed, so unknown ones fall back to the default.
    theme: isThemeId(theme) ? theme : DEFAULT_SETTINGS.theme,
  };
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
