import type { ThemeId } from '../../../shared/theme.js';

export const THEME_OPTIONS: { value: ThemeId; label: string }[] = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'system', label: 'Device' },
];
