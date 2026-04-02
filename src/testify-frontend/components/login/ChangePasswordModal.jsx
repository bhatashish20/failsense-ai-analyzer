// ===================== Imports =====================
import React, { useEffect, useState } from 'react';
import '../../styles/shared/change-password-modal.css';

// ===================== Component =====================
const ChangePasswordModal = ({
  onClose,
  onPasswordChanged,
  email,
  session,
}) => {
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [newPasswordError, setNewPasswordError] = useState('');
  const [confirmPasswordError, setConfirmPasswordError] = useState('');

  // Handle escape key to close modal
  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    // Prevent body scroll when modal is open
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = 'unset';
    };
  }, [onClose]);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setNewPasswordError('');
    setConfirmPasswordError('');

    // Validate fields
    let isValid = true;
    if (!newPassword) {
      setNewPasswordError('New password is required');
      isValid = false;
    } else if (newPassword.length < 8) {
      setNewPasswordError('Password must be at least 8 characters long');
      isValid = false;
    }

    if (!confirmPassword) {
      setConfirmPasswordError('Please confirm your password');
      isValid = false;
    } else if (newPassword !== confirmPassword) {
      setConfirmPasswordError('Passwords do not match');
      isValid = false;
    }

    if (!isValid) {
      return;
    }

    setSubmitting(true);
    try {
      const baseUrl = import.meta.env.VITE_BASE_URL || '';
      const resp = await fetch(`${baseUrl}/auth/respond-to-challenge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          session,
          newPassword,
          email,
        }),
      });

      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to change password');
      }

      // Password changed successfully, notify parent
      if (onPasswordChanged) {
        onPasswordChanged();
      }
      // Close modal
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to change password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className='change-password-modal-overlay'>
      <div
        className='change-password-modal-content'
        onClick={(e) => e.stopPropagation()}
      >
        <div className='change-password-modal-header'>
          <h4 className='change-password-modal-title'>Change Password</h4>
          <button
            className='change-password-modal-close'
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
              <line x1='18' y1='6' x2='6' y2='18'></line>
              <line x1='6' y1='6' x2='18' y2='18'></line>
            </svg>
          </button>
        </div>
        <div className='change-password-modal-body'>
          <form onSubmit={onSubmit} noValidate>
            <div className='change-password-message'>
              <p>You must change your password before continuing.</p>
              <p className='change-password-hint'>
                Please enter a new password below.
              </p>
            </div>
            <div className='change-password-field'>
              <label className='change-password-label'>
                New Password <span className='required'>*</span>
              </label>
              <div className='change-password-password-wrapper'>
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value);
                    if (newPasswordError) setNewPasswordError('');
                  }}
                  className='change-password-input change-password-password-input'
                  autoFocus
                />
                <button
                  type='button'
                  className='change-password-password-toggle'
                  onClick={() => setShowNewPassword(!showNewPassword)}
                  aria-label={
                    showNewPassword ? 'Hide password' : 'Show password'
                  }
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
                    {showNewPassword ? (
                      <>
                        <path d='M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24'></path>
                        <line x1='1' y1='1' x2='23' y2='23'></line>
                      </>
                    ) : (
                      <>
                        <path d='M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z'></path>
                        <circle cx='12' cy='12' r='3'></circle>
                      </>
                    )}
                  </svg>
                </button>
              </div>
              {newPasswordError && (
                <div className='change-password-error'>{newPasswordError}</div>
              )}
              <div className='change-password-password-requirements'>
                <p>Password must:</p>
                <ul>
                  <li>Be at least 8 characters</li>
                  <li>Contain at least 1 number</li>
                  <li>Contain at least 1 special character</li>
                  <li>Contain at least 1 uppercase letter</li>
                  <li>Contain at least 1 lowercase letter</li>
                </ul>
              </div>
            </div>
            <div className='change-password-field'>
              <label className='change-password-label'>
                Confirm New Password <span className='required'>*</span>
              </label>
              <div className='change-password-password-wrapper'>
                <input
                  type={showConfirmPassword ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value);
                    if (confirmPasswordError) setConfirmPasswordError('');
                  }}
                  className='change-password-input change-password-password-input'
                  placeholder='Re-enter password'
                />
                <button
                  type='button'
                  className='change-password-password-toggle'
                  onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                  aria-label={
                    showConfirmPassword ? 'Hide password' : 'Show password'
                  }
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
                    {showConfirmPassword ? (
                      <>
                        <path d='M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24'></path>
                        <line x1='1' y1='1' x2='23' y2='23'></line>
                      </>
                    ) : (
                      <>
                        <path d='M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z'></path>
                        <circle cx='12' cy='12' r='3'></circle>
                      </>
                    )}
                  </svg>
                </button>
              </div>
              {confirmPasswordError && (
                <div className='change-password-error'>
                  {confirmPasswordError}
                </div>
              )}
            </div>
            {error && <div className='change-password-error-box'>{error}</div>}
            <div className='change-password-modal-actions'>
              <button
                type='submit'
                className='button'
                disabled={submitting || !newPassword || !confirmPassword}
              >
                {submitting ? 'Changing Password…' : 'Change Password'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

// ===================== Export =====================
export default ChangePasswordModal;
