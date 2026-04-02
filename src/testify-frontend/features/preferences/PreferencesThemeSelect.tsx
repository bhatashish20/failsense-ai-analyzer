import type { ThemeId } from '../../../shared/theme.js';
import { THEME_OPTIONS } from './themeOptions.js';

type PreferencesThemeSelectProps = {
  id: string;
  value: ThemeId;
  onChange: (value: ThemeId) => void;
  disabled?: boolean;
};

export default function PreferencesThemeSelect({
  id,
  value,
  onChange,
  disabled,
}: PreferencesThemeSelectProps) {
  const selectValue = value === 'highContrast' ? 'light' : value;

  return (
    <select
      id={id}
      className='preferences-select'
      value={selectValue}
      disabled={disabled}
      onChange={(e) => {
        const v = e.target.value as ThemeId;
        if (THEME_OPTIONS.some((o) => o.value === v)) {
          onChange(v);
        }
      }}
    >
      {THEME_OPTIONS.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}
