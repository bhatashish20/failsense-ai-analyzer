import React, { useCallback, useMemo, useState } from 'react';
import { Permission } from '../../../shared/rbac.js';
import { useAuth } from '../../context/AuthContext';
import { useUserPreferences } from '../../context/UserPreferencesContext';
import config from '../../endpoints';
import MainLayout from '../../layout/MainLayout';
import { authenticatedFetch } from '../../utils/authenticatedFetch';
import '../../styles/shared/test-runs-table.css';
import PauseModal from './PauseModal';
import ScheduledRunSection from './ScheduledRunSection';
import {
  createApiConfig,
  createLegacyConfig,
  createUI2Config,
} from './scheduled-runs-config';
import './scheduled-runs.css';
import './scheduled-runs-table.css';

const ALL_TYPES = ['ui2', 'legacy', 'api'];

const ScheduledRunsPage = () => {
  const { hasPermission } = useAuth();
  const { preferences } = useUserPreferences();
  const displayTimeZone =
    preferences.displayTimeZone === undefined ||
    preferences.displayTimeZone === null
      ? null
      : preferences.displayTimeZone;

  const sectionConfigs = useMemo(
    () => [
      createUI2Config(displayTimeZone),
      createLegacyConfig(displayTimeZone),
      createApiConfig(displayTimeZone),
    ],
    [displayTimeZone],
  );
  const canPauseScheduledRuns = hasPermission(Permission.SCHEDULED_RUNS_PAUSE);

  const [showPauseModal, setShowPauseModal] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [error, setError] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [pauseStates, setPauseStates] = useState({});

  const globalAnyPaused = Object.values(pauseStates).some(Boolean);

  const handlePauseStateChange = useCallback((sectionTitle, hasPaused) => {
    setPauseStates((prev) => {
      if (prev[sectionTitle] === hasPaused) return prev;
      return { ...prev, [sectionTitle]: hasPaused };
    });
  }, []);

  const handleResumeAll = async () => {
    setResuming(true);
    try {
      const results = await Promise.all(
        ALL_TYPES.map((type) =>
          authenticatedFetch(`${config.endpoints.scheduledRuns}/resume`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ type }),
          }),
        ),
      );
      const failed = results.find((r) => !r.ok);
      if (failed) {
        const data = await failed.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to resume');
      }
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setResuming(false);
    }
  };

  const handlePaused = () => {
    setRefreshKey((k) => k + 1);
  };

  return (
    <MainLayout>
      <div className='sr-container'>
        {canPauseScheduledRuns && (
          <div className='sr-header sr-header--toolbar'>
            <div className='sr-header-actions'>
              {globalAnyPaused && (
                <button
                  className='sr-btn sr-btn-resume'
                  onClick={handleResumeAll}
                  disabled={resuming}
                >
                  <svg
                    width='16'
                    height='16'
                    viewBox='0 0 24 24'
                    fill='none'
                    stroke='currentColor'
                    strokeWidth='2'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                  >
                    <polygon points='5 3 19 12 5 21 5 3' />
                  </svg>
                  {resuming ? 'Resuming…' : 'Resume All'}
                </button>
              )}
              <button
                className='sr-btn sr-btn-pause'
                onClick={() => setShowPauseModal(true)}
              >
                <svg
                  width='16'
                  height='16'
                  viewBox='0 0 24 24'
                  fill='none'
                  stroke='currentColor'
                  strokeWidth='2'
                  strokeLinecap='round'
                  strokeLinejoin='round'
                >
                  <rect x='6' y='4' width='4' height='16' />
                  <rect x='14' y='4' width='4' height='16' />
                </svg>
                Pause All
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className='sr-error'>
            <span>{error}</span>
          </div>
        )}

        {sectionConfigs.map((sectionConfig) => (
          <ScheduledRunSection
            key={sectionConfig.title}
            config={sectionConfig}
            onPauseStateChange={(hasPaused) =>
              handlePauseStateChange(sectionConfig.title, hasPaused)
            }
            refreshKey={refreshKey}
          />
        ))}
      </div>

      {showPauseModal && (
        <PauseModal
          onClose={() => setShowPauseModal(false)}
          onPaused={handlePaused}
          title='Pause All Scheduled Runs'
          description='All enabled scheduled runs across UI 2.0, UI, and API will be paused. Runs that would have triggered during the pause will be skipped and rescheduled for the next occurrence after the pause ends.'
        />
      )}
    </MainLayout>
  );
};

export default ScheduledRunsPage;
