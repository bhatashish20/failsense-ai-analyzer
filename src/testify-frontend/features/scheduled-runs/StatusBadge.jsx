import React from 'react';
import { useUserPreferences } from '../../context/UserPreferencesContext';
import { formatDate } from './scheduled-runs-utils';

const StatusBadge = ({ enabled, pausedUntil }) => {
  const { preferences } = useUserPreferences();
  const displayTimeZone =
    preferences.displayTimeZone === undefined ||
    preferences.displayTimeZone === null
      ? null
      : preferences.displayTimeZone;

  const isPaused = pausedUntil && new Date(pausedUntil) > new Date();
  if (isPaused) {
    return (
      <span
        className='sr-status-badge sr-status-paused'
        title={`Paused until ${formatDate(pausedUntil, displayTimeZone)}`}
      >
        Paused
      </span>
    );
  }
  return (
    <span
      className={`sr-status-badge ${enabled ? 'sr-status-enabled' : 'sr-status-disabled'}`}
    >
      {enabled ? 'Enabled' : 'Disabled'}
    </span>
  );
};

export default StatusBadge;
