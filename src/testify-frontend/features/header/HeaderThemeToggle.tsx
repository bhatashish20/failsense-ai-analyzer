export type ResolvedTheme = 'light' | 'dark';

export type HeaderThemeToggleProps = {
  resolvedLightDark: ResolvedTheme;
  toggleTheme: () => void;
};

const HeaderThemeToggle = ({
  resolvedLightDark,
  toggleTheme,
}: HeaderThemeToggleProps) => {
  const isDark = resolvedLightDark === 'dark';
  const label = `Switch to ${isDark ? 'light' : 'dark'} mode`;

  return (
    <button
      type='button'
      className='theme-toggle'
      onClick={toggleTheme}
      aria-label={label}
    >
      <span className='theme-toggle-track'>
        <span
          className={`theme-toggle-thumb${isDark ? ' theme-toggle-thumb-dark' : ''}`}
        />
      </span>
      <span className='theme-toggle-label'>{isDark ? 'Dark' : 'Light'}</span>
    </button>
  );
};

export default HeaderThemeToggle;
