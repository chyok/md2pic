/** A look for the rendered Markdown, and so for the exported image. */
export interface Theme {
  id: string;
  label: string;
  /** Shown in the picker: what the theme is for. */
  description: string;
  /** Colours of the picker's swatch. */
  swatch: { fill: string; ring: string };
}

/** Each theme's styles live in `src/styles/themes/<id>.css`, except the default's. */
export const THEMES = [
  {
    id: 'default',
    label: 'Default',
    description: 'GitHub style',
    swatch: { fill: '#ffffff', ring: '#d1d9e0' },
  },
  {
    id: 'dark',
    label: 'Dark',
    description: 'For dark chats',
    swatch: { fill: '#0d1117', ring: '#0d1117' },
  },
  {
    id: 'paper',
    label: 'Paper',
    description: 'Warm, serif',
    swatch: { fill: '#fbf7ee', ring: '#d8c7a8' },
  },
  {
    id: 'academic',
    label: 'Academic',
    description: 'Typeset paper, for maths',
    swatch: { fill: '#ffffff', ring: '#111111' },
  },
  {
    id: 'accent',
    label: 'Accent',
    description: 'Article style',
    swatch: { fill: '#0f9d76', ring: '#0f9d76' },
  },
] as const satisfies readonly Theme[];

export type ThemeId = (typeof THEMES)[number]['id'];

export const DEFAULT_THEME: ThemeId = 'default';

export function isThemeId(value: unknown): value is ThemeId {
  return THEMES.some((theme) => theme.id === value);
}

/** The class that applies a theme to a `.markdown-body` element. */
export function themeClass(id: ThemeId): string {
  return `theme-${id}`;
}
