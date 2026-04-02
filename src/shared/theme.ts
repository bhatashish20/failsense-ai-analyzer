export const THEME_IDS = ['light', 'dark', 'system', 'highContrast'] as const;

export type ThemeId = (typeof THEME_IDS)[number];

export function isThemeId(value: unknown): value is ThemeId {
  return (
    typeof value === 'string' &&
    (THEME_IDS as readonly string[]).includes(value)
  );
}

/** Resolved light/dark for styling and the header toggle label. */
export function resolveLightDark(
  theme: ThemeId,
  prefersColorSchemeDark: boolean,
): 'light' | 'dark' {
  if (theme === 'dark') {
    return 'dark';
  }
  if (theme === 'light' || theme === 'highContrast') {
    return 'light';
  }
  return prefersColorSchemeDark ? 'dark' : 'light';
}
