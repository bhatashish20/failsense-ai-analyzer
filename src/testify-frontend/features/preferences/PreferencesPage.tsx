import { useCallback, useMemo, useState } from 'react';
import { isThemeId, type ThemeId } from '../../../shared/theme.js';
import { useTheme } from '../../context/ThemeContext';
import { useUserPreferences } from '../../context/UserPreferencesContext';
import MainLayout from '../../layout/MainLayout';
import type { UserPreferencesState } from '../../types/userPreferences';
import PreferencesHolidaysField from './PreferencesHolidaysField';
import PreferencesProfilePictureField from './PreferencesProfilePictureField';
import PreferencesThemeSelect from './PreferencesThemeSelect';
import PreferencesTimeZoneSelect from './PreferencesTimeZoneSelect';
import './preferences.css';
import { getSortedTimeZoneIds } from './timeZones';

const TIME_ZONE_IDS = getSortedTimeZoneIds();

export default function PreferencesPage() {
  const {
    preferences: prefsRaw,
    loading,
    updatePreferences,
  } = useUserPreferences();
  const preferences = prefsRaw as UserPreferencesState;
  const { theme: contextTheme } = useTheme();
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const themeValue: ThemeId = useMemo(() => {
    if (isThemeId(preferences.theme)) {
      return preferences.theme;
    }
    if (isThemeId(contextTheme)) {
      return contextTheme;
    }
    return 'light';
  }, [preferences.theme, contextTheme]);

  const timeZoneValue =
    preferences.displayTimeZone === undefined
      ? null
      : preferences.displayTimeZone;

  const showHolidaysEnabled = preferences.showHolidays !== false;

  const runSave = useCallback(
    async (patch: {
      theme?: ThemeId;
      displayTimeZone?: string | null;
      showHolidays?: boolean;
    }) => {
      setError(null);
      setSaving(true);
      try {
        await updatePreferences(patch);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Failed to save preferences');
      } finally {
        setSaving(false);
      }
    },
    [updatePreferences],
  );

  const handleTheme = useCallback(
    (next: ThemeId) => {
      void runSave({ theme: next });
    },
    [runSave],
  );

  const handleTimeZone = useCallback(
    (next: string | null) => {
      void runSave({ displayTimeZone: next });
    },
    [runSave],
  );

  const handleHolidays = useCallback(
    (checked: boolean) => {
      void runSave({ showHolidays: checked });
    },
    [runSave],
  );

  return (
    <MainLayout>
      <div className='preferences-container'>
        {error ? (
          <div
            className='preferences-banner preferences-banner--error'
            role='alert'
          >
            {error}
          </div>
        ) : null}

        {loading ? (
          <p className='preferences-loading'>Loading preferences…</p>
        ) : (
          <div className='preferences-sections'>
            <section
              className='preferences-section'
              aria-labelledby='preferences-profile'
            >
              <div className='preferences-section-head'>
                <h2
                  id='preferences-profile'
                  className='preferences-section-title'
                >
                  Profile
                </h2>
              </div>
              <div className='preferences-section-body'>
                <PreferencesProfilePictureField disabled={saving} />
              </div>
            </section>

            <section
              className='preferences-section'
              aria-labelledby='preferences-appearance'
            >
              <div className='preferences-section-head'>
                <h2
                  id='preferences-appearance'
                  className='preferences-section-title'
                >
                  Appearance
                </h2>
              </div>
              <div className='preferences-section-body'>
                <div className='preferences-row'>
                  <label
                    className='preferences-row-key'
                    htmlFor='preferences-theme'
                  >
                    Theme
                  </label>
                  <div className='preferences-row-value'>
                    <PreferencesThemeSelect
                      id='preferences-theme'
                      value={themeValue}
                      disabled={saving}
                      onChange={handleTheme}
                    />
                  </div>
                </div>
                <div className='preferences-row'>
                  <label
                    className='preferences-row-key'
                    htmlFor='preferences-holidays'
                  >
                    Holiday banner
                  </label>
                  <div className='preferences-row-value'>
                    <PreferencesHolidaysField
                      id='preferences-holidays'
                      checked={showHolidaysEnabled}
                      disabled={saving}
                      onChange={handleHolidays}
                    />
                  </div>
                </div>
              </div>
            </section>

            <section
              className='preferences-section'
              aria-labelledby='preferences-regional'
            >
              <div className='preferences-section-head'>
                <h2
                  id='preferences-regional'
                  className='preferences-section-title'
                >
                  Regional
                </h2>
              </div>
              <div className='preferences-section-body'>
                <div className='preferences-row'>
                  <label
                    className='preferences-row-key'
                    htmlFor='preferences-tz'
                  >
                    Display time zone
                  </label>
                  <div className='preferences-row-value'>
                    <PreferencesTimeZoneSelect
                      id='preferences-tz'
                      value={timeZoneValue}
                      timeZoneIds={TIME_ZONE_IDS}
                      disabled={saving}
                      onChange={handleTimeZone}
                    />
                  </div>
                </div>
              </div>
            </section>
          </div>
        )}
      </div>
    </MainLayout>
  );
}
