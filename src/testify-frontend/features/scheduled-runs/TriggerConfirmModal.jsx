import React, { useEffect, useState } from 'react';
import { authenticatedFetch } from '../../utils/authenticatedFetch';
import './scheduled-runs-modal.css';

const TriggerConfirmModal = ({
  onClose,
  onTriggered,
  run,
  triggerEndpoint,
}) => {
  const [triggering, setTriggering] = useState(false);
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

  const onConfirm = async () => {
    setTriggering(true);
    setError('');
    try {
      const resp = await authenticatedFetch(triggerEndpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ uid: run.uid }),
      });
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to trigger scheduled run');
      }
      onTriggered();
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to trigger scheduled run');
    } finally {
      setTriggering(false);
    }
  };

  return (
    <div className='sr-modal-overlay' onClick={onClose}>
      <div
        className='sr-modal-content sr-modal-delete'
        onClick={(e) => e.stopPropagation()}
      >
        <div className='sr-modal-header'>
          <h4 className='sr-modal-title'>Trigger Scheduled Run</h4>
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
          <p className='sr-delete-message'>
            Are you sure you want to trigger <strong>{run.name}</strong>? This
            will start a test run immediately using the saved configuration.
          </p>
          {error && <div className='sr-error-box'>{error}</div>}
          <div className='sr-modal-actions'>
            <button
              className='sr-btn sr-btn-primary'
              onClick={onConfirm}
              disabled={triggering}
            >
              {triggering ? 'Triggering…' : 'Trigger'}
            </button>
            <button className='sr-btn sr-btn-secondary' onClick={onClose}>
              Cancel
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default TriggerConfirmModal;
