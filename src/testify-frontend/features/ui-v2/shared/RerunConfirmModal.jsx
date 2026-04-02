import React, { useEffect, useState } from 'react';
import config from '../../../endpoints';
import authenticatedFetch from '../../../utils/authenticatedFetch';
import './select-mode.css';

const rerunLabels = [
  "Let's do it",
  'Roll the dice',
  'Fingers crossed',
  'Make it so',
  'Send it',
  'YOLO',
  'Punch it, Chewie',
  'To infinity and beyond',
  'Hit the gas',
  'Full send',
  'Here goes nothing',
  'Light the fuse',
  'Leroy Jenkins!',
  "Let's ride",
  'Do the thing',
  'Floor it',
  'Trust the process',
];

export const RerunConfirmModal = ({
  batchUid,
  testUids,
  onClose,
  onSuccess,
}) => {
  const [loading, setLoading] = useState(false);
  const [loadingLabel, setLoadingLabel] = useState('');
  const [error, setError] = useState(null);
  const [alreadyRunning, setAlreadyRunning] = useState([]);

  const testCount = testUids.length;

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && !loading) onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [loading, onClose]);

  const handleConfirm = async () => {
    if (loading) return;

    setLoading(true);
    setError(null);
    setLoadingLabel(
      rerunLabels[Math.floor(Math.random() * rerunLabels.length)],
    );

    const minWait = new Promise((resolve) => setTimeout(resolve, 1000));

    try {
      const [res] = await Promise.all([
        authenticatedFetch(config.endpoints.taapUiRerun, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ batch_uid: batchUid, test_uids: testUids }),
        }),
        minWait,
      ]);
      const data = await res.json();

      if (!res.ok) {
        let message = 'Failed to rerun';
        if (data.error) message = data.error;
        if (data.details) message += `: ${data.details}`;
        setError(message);
        setLoading(false);
        return;
      }

      if (data.already_running?.length > 0) {
        setAlreadyRunning(data.already_running);
        setLoading(false);
      } else {
        onSuccess();
      }
    } catch (err) {
      setError(err.message || 'Failed to rerun');
      setLoading(false);
    }
  };

  return (
    <div className='taap-batch-ui-v2'>
      <div className='action-modal-overlay' onClick={onClose}>
        <div
          className='action-modal-content'
          onClick={(e) => e.stopPropagation()}
        >
          <div className='action-modal-header'>
            <h4 className='action-modal-title'>
              {testCount === 1 ? 'Rerun Test' : 'Rerun Tests'}
            </h4>
            <button
              type='button'
              className='action-modal-close'
              onClick={onClose}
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
          <div className='action-modal-body'>
            {alreadyRunning.length > 0 ? (
              <>
                <p className='rerun-section-count' style={{ fontWeight: 400 }}>
                  {alreadyRunning.length === testCount
                    ? `${alreadyRunning.length === 1 ? 'This test is' : 'All selected tests are'} already running.`
                    : `${alreadyRunning.length} of ${testCount} selected ${testCount === 1 ? 'test was' : 'tests were'} already running and skipped. The rest have been queued.`}
                </p>
                <ul className='rerun-already-running-list'>
                  {alreadyRunning.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <p className='rerun-section-count' style={{ fontWeight: 400 }}>
                  When a test is rerun, the most recent result will be shown. If
                  it passes, the pass rate will update. If it fails, the error
                  information will update.
                </p>
                <p
                  className='rerun-section-count'
                  style={{ fontWeight: 400, marginTop: '0.5rem' }}
                >
                  Every test execution uses credits; do not rerun tests
                  unnecessarily.
                </p>
                {testCount > 1 && (
                  <p
                    className='rerun-section-count'
                    style={{ marginTop: '0.5rem' }}
                  >
                    {testCount} tests will be rerun.
                  </p>
                )}
              </>
            )}
          </div>
          <div className='action-modal-footer'>
            {alreadyRunning.length > 0 ? (
              <button
                type='button'
                className='rerun-confirm-btn'
                onClick={onSuccess}
              >
                OK
              </button>
            ) : (
              <>
                <button
                  type='button'
                  className={`rerun-confirm-btn${loading ? ' rerun-loading' : ''}`}
                  onClick={handleConfirm}
                  disabled={loading}
                >
                  {loading && <span className='rerun-loading-bar' />}
                  <span className='rerun-btn-label'>
                    {loading ? loadingLabel : 'Rerun'}
                  </span>
                </button>
                {error && <p className='rerun-modal-error'>{error}</p>}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
