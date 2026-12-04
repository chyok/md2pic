import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DEFAULT_THEME, isThemeId, themeClass, THEMES } from '../../src/themes';

/** Reads a source file. Tests run from the project root. */
function source(path: string): string {
  return readFileSync(resolve('src', path), 'utf8');
}

describe('THEMES', () => {
  it('has unique ids and labels', () => {
    expect(new Set(THEMES.map((theme) => theme.id)).size).toBe(THEMES.length);
    expect(new Set(THEMES.map((theme) => theme.label)).size).toBe(THEMES.length);
  });

  it('starts with the default theme', () => {
    expect(THEMES[0].id).toBe(DEFAULT_THEME);
  });

  it('has a stylesheet, loaded by the app, for every theme but the default', () => {
    const main = source('main.ts');
    for (const { id } of THEMES.filter((theme) => theme.id !== DEFAULT_THEME)) {
      expect(source(`styles/themes/${id}.css`)).toContain(`.markdown-body.${themeClass(id)}`);
      expect(main).toContain(`import './styles/themes/${id}.css';`);
    }
  });
});

describe('isThemeId', () => {
  it('accepts known themes only', () => {
    expect(isThemeId('dark')).toBe(true);
    expect(isThemeId('Dark')).toBe(false);
    expect(isThemeId('')).toBe(false);
    expect(isThemeId(undefined)).toBe(false);
  });
});

describe('themeClass', () => {
  it('prefixes the id', () => {
    expect(themeClass('paper')).toBe('theme-paper');
  });
});
