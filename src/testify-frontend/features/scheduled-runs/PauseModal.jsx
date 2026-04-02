import React, { useEffect, useState } from 'react';
import config from '../../endpoints';
import { authenticatedFetch } from '../../utils/authenticatedFetch';
import './scheduled-runs-modal.css';

const DURATION_PRESETS = [
  { label: '1 hour', hours: 1 },
  { label: '2 hours', hours: 2 },
  { label: '4 hours', hours: 4 },
  { label: '24 hours', hours: 24 },
];

const ALL_TYPES = ['ui2', 'legacy', 'api'];

const PauseModal = ({ onClose, onPaused, title, description }) => {
  const endpoint = config.endpoints.scheduledRuns;
  const modalTitle = title || 'Pause All Scheduled Runs';
  const modalDescription =
    description ||
    'All enabled scheduled runs will be paused. Runs that would have triggered during the pause will be skipped and rescheduled for the next occurrence after the pause ends.';
  const [selectedPreset, setSelectedPreset] = useState(null);
  const [customDate, setCustomDate] = useState('');
  const [customTime, setCustomTime] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const handleEscape = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEscape);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = 'unset';
    };
  }, [onClose]);

  const getPausedUntil = () => {
    if (selectedPreset !== null) {
      const date = new Date();
      date.setHours(date.getHours() + DURATION_PRESETS[selectedPreset].hours);
      return date.toISOString();
    }
    if (customDate && customTime) {
      return new Date(`${customDate}T${customTime}:00Z`).toISOString();
    }
    if (customDate) {
      return new Date(`${customDate}T00:00:00Z`).toISOString();
    }
    return null;
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');

    const pausedUntil = getPausedUntil();
    if (!pausedUntil) {
      setError('Select a duration or enter a custom date');
      return;
    }

    const parsed = new Date(pausedUntil);
    if (isNaN(parsed.getTime()) || parsed <= new Date()) {
      setError('Pause time must be in the future');
      return;
    }

    setSubmitting(true);
    try {
      const results = await Promise.all(
        ALL_TYPES.map((type) =>
          authenticatedFetch(`${endpoint}/pause`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ pausedUntil, type }),
          }),
        ),
      );

      const failed = results.find((r) => !r.ok);
      if (failed) {
        const data = await failed.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to pause scheduled runs');
      }

      onPaused();
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to pause scheduled runs');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePresetClick = (index) => {
    setSelectedPreset(index);
    setCustomDate('');
    setCustomTime('');
  };

  const handleDateChange = (value) => {
    setCustomDate(value);
    setSelectedPreset(null);
  };

  const handleTimeChange = (value) => {
    setCustomTime(value);
    setSelectedPreset(null);
  };

  return (
    <div className='sr-modal-overlay' onClick={onClose}>
      <div
        className='sr-modal-content sr-modal-pause'
        onClick={(e) => e.stopPropagation()}
      >
        <div className='sr-modal-header'>
          <h4 className='sr-modal-title'>{modalTitle}</h4>
          <button
            className='sr-modal-close'
            onClick={onClose}
            aria-label='Close modal'
          >
            <svg
              width='20'
              height='20'
              viewBox='0 0 24 24'
              fill='none'
              stroke='currentColor'
              strokeWidth='2'
              strokeLinecap='round'
              strokeLinejoin='round'
            >
              <line x1='18' y1='6' x2='6' y2='18' />
              <line x1='6' y1='6' x2='18' y2='18' />
            </svg>
          </button>
        </div>
        <div className='sr-modal-body'>
          <form onSubmit={onSubmit} noValidate>
            <p className='sr-pause-description'>{modalDescription}</p>
            <div className='sr-pause-presets'>
              {DURATION_PRESETS.map((preset, i) => (
                <button
                  key={preset.label}
                  type='button'
                  className={`sr-pause-preset ${selectedPreset === i ? 'sr-pause-preset-active' : ''}`}
                  onClick={() => handlePresetClick(i)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <div className='sr-pause-divider'>
              <span>or</span>
            </div>
            <div className='sr-pause-custom-label'>
              Custom date and time
              <span className='sr-field-hint'>(UTC)</span>
              <div className='sr-pause-custom-fields'>
                <input
                  type='date'
                  className='sr-pause-datetime'
                  value={customDate}
                  onChange={(e) => handleDateChange(e.target.value)}
                />
                <input
                  type='time'
                  className='sr-pause-datetime'
                  value={customTime}
                  onChange={(e) => handleTimeChange(e.target.value)}
                />
              </div>
            </div>
            {error && <div className='sr-error-box'>{error}</div>}
            <div className='sr-modal-actions'>
              <button
                type='submit'
                className='sr-btn sr-btn-warning'
                disabled={submitting}
              >
                {submitting ? 'Pausing…' : 'Pause'}
              </button>
              <button
                type='button'
                className='sr-btn sr-btn-secondary'
                onClick={onClose}
              >
                Cancel
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

export default PauseModal;
