import { useEffect } from 'react';
import '../../styles/shared/confirm-dialog.css';

/**
 *
 * @param {boolean} open - Whether the dialog is visible
 * @param {string} title - Dialog title (e.g. "Confirm delete")
 * @param {string} message - Body message
 * @param {string} confirmLabel - Confirm button label (e.g. "Delete")
 * @param {string} cancelLabel - Cancel button label (default "Cancel")
 * @param {'danger'|'primary'} variant - Confirm button style: danger (red) for destructive actions
 * @param {function} onConfirm - Called when user confirms
 * @param {function} onCancel - Called when user cancels or closes
 * @param {boolean} busy - Disable buttons and show busy state while action is in progress
 */
const ConfirmDialog = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  variant = 'primary',
  onConfirm,
  onCancel,
  busy = false,
}) => {
  useEffect(() => {
    if (!open) return;
    const handleEscape = (e) => {
      if (e.key === 'Escape') {
        onCancel?.();
      }
    };
    document.addEventListener('keydown', handleEscape);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = 'unset';
    };
  }, [open, onCancel]);

  if (!open) return null;

  const handleOverlayClick = (e) => {
    if (e.target === e.currentTarget) onCancel?.();
  };

  return (
    <div
      className='confirm-dialog-overlay'
      onClick={handleOverlayClick}
      role='dialog'
      aria-modal='true'
      aria-labelledby='confirm-dialog-title'
      aria-describedby='confirm-dialog-message'
    >
      <div
        className='confirm-dialog-content'
        onClick={(e) => e.stopPropagation()}
      >
        <div className='confirm-dialog-header'>
          <h4 id='confirm-dialog-title' className='confirm-dialog-title'>
            {title}
          </h4>
          <button
            type='button'
            className='confirm-dialog-close'
            onClick={onCancel}
            disabled={busy}
            aria-label='Close'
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
        <div className='confirm-dialog-body'>
          <p id='confirm-dialog-message' className='confirm-dialog-message'>
            {message}
          </p>
        </div>
        <div className='confirm-dialog-actions'>
          <button
            type='button'
            className={`button confirm-dialog-btn-confirm ${variant === 'danger' ? 'confirm-dialog-btn-danger' : ''}`}
            onClick={onConfirm}
            disabled={busy}
          >
            {busy ? 'Please wait…' : confirmLabel}
          </button>
          <button
            type='button'
            className='button secondary confirm-dialog-btn-cancel'
            onClick={onCancel}
            disabled={busy}
          >
            {cancelLabel}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ConfirmDialog;
