// ===================== Imports =====================
import React, { useEffect, useState } from 'react';
import '../../styles/shared/forgot-password-modal.css';

// ===================== Component =====================
const ForgotPasswordModal = ({ onClose, onPasswordResetSuccess }) => {
  const [email, setEmail] = useState('');
  const [confirmationCode, setConfirmationCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [confirmationCodeError, setConfirmationCodeError] = useState('');
  const [newPasswordError, setNewPasswordError] = useState('');
  const [confirmPasswordError, setConfirmPasswordError] = useState('');
  const [showCodeStep, setShowCodeStep] = useState(false);
  const [success, setSuccess] = useState('');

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

  const handleSendEmail = async (e) => {
    e.preventDefault();
    setError('');
    setEmailError('');
    setSuccess('');

    if (!email.trim()) {
      setEmailError('Email is required');
      return;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailError('Please enter a valid email address');
      return;
    }

    setSubmitting(true);
    try {
      const baseUrl = import.meta.env.VITE_BASE_URL || '';
      const resp = await fetch(`${baseUrl}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email }),
      });

      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to send reset code');
      }

      const data = await resp.json();
      setSuccess(
        data.message || 'Password reset code has been sent to your email.',
      );
      setShowCodeStep(true);
    } catch (err) {
      setError(err.message || 'Failed to send reset code');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async (e) => {
    e.preventDefault();
    setError('');
    setConfirmationCodeError('');
    setNewPasswordError('');
    setConfirmPasswordError('');
    setSuccess('');

    // Validate fields
    let isValid = true;
    if (!confirmationCode || confirmationCode.length < 6) {
      setConfirmationCodeError('Please enter the 6-digit verification code');
      isValid = false;
    }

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
      const resp = await fetch(`${baseUrl}/auth/confirm-forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email,
          confirmationCode: confirmationCode.trim(),
          newPassword,
        }),
      });

      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to reset password');
      }

      const data = await resp.json();
      const successMessage =
        data.message ||
        'Password has been reset successfully. You can now log in with your new password.';
      // Close modal and notify parent to show success message on login page
      onClose();
      if (onPasswordResetSuccess) {
        onPasswordResetSuccess(successMessage);
      }
    } catch (err) {
      setError(err.message || 'Failed to reset password');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className='forgot-password-modal-overlay'>
      <div
        className='forgot-password-modal-content'
        onClick={(e) => e.stopPropagation()}
      >
        <div className='forgot-password-modal-header'>
          <h4 className='forgot-password-modal-title'>
            {showCodeStep ? 'Reset Password' : 'Forgot Password?'}
          </h4>
          <button
            className='forgot-password-modal-close'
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
        <div className='forgot-password-modal-body'>
          {showCodeStep ? (
            <form onSubmit={handleConfirmReset} noValidate>
              <div className='forgot-password-message'>
                <p>
                  We've sent a verification code to <strong>{email}</strong>
                </p>
                <p className='forgot-password-hint'>
                  Please enter the code and your new password.
                </p>
              </div>
              <div className='forgot-password-field'>
                <label className='forgot-password-label'>
                  Verification Code <span className='required'>*</span>
                </label>
                <input
                  type='text'
                  value={confirmationCode}
                  onChange={(e) => {
                    setConfirmationCode(
                      e.target.value.replace(/\D/g, '').slice(0, 6),
                    );
                    if (confirmationCodeError) setConfirmationCodeError('');
                  }}
                  className='forgot-password-input forgot-password-code-input'
                  placeholder='000000'
                  maxLength={6}
                  autoFocus
                />
                {confirmationCodeError && (
                  <div className='forgot-password-error'>
                    {confirmationCodeError}
                  </div>
                )}
              </div>
              <div className='forgot-password-field'>
                <label className='forgot-password-label'>
                  New Password <span className='required'>*</span>
                </label>
                <div className='forgot-password-password-wrapper'>
                  <input
                    type={showNewPassword ? 'text' : 'password'}
                    value={newPassword}
                    onChange={(e) => {
                      setNewPassword(e.target.value);
                      if (newPasswordError) setNewPasswordError('');
                    }}
                    className='forgot-password-input forgot-password-password-input'
                  />
                  <button
                    type='button'
                    className='forgot-password-password-toggle'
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
                  <div className='forgot-password-error'>
                    {newPasswordError}
                  </div>
                )}
                <div className='forgot-password-password-requirements'>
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
              <div className='forgot-password-field'>
                <label className='forgot-password-label'>
                  Confirm New Password <span className='required'>*</span>
                </label>
                <div className='forgot-password-password-wrapper'>
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (confirmPasswordError) setConfirmPasswordError('');
                    }}
                    className='forgot-password-input forgot-password-password-input'
                    placeholder='Re-enter password'
                  />
                  <button
                    type='button'
                    className='forgot-password-password-toggle'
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
                  <div className='forgot-password-error'>
                    {confirmPasswordError}
                  </div>
                )}
              </div>
              {error && (
                <div className='forgot-password-error-box'>{error}</div>
              )}
              <div className='forgot-password-modal-actions'>
                <button
                  type='submit'
                  className='button'
                  disabled={
                    submitting ||
                    !confirmationCode ||
                    !newPassword ||
                    !confirmPassword
                  }
                >
                  {submitting ? 'Resetting Password…' : 'Reset Password'}
                </button>
                <button
                  type='button'
                  className='button secondary'
                  onClick={() => setShowCodeStep(false)}
                >
                  Back
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSendEmail} noValidate>
              <div className='forgot-password-message'>
                <p>
                  Enter your email address and we'll send you a code to reset
                  your password.
                </p>
              </div>
              <div className='forgot-password-field'>
                <label className='forgot-password-label'>
                  Email <span className='required'>*</span>
                </label>
                <input
                  name='email'
                  autoComplete='email'
                  type='email'
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError('');
                  }}
                  className='forgot-password-input'
                  placeholder='you@example.com'
                  autoFocus
                />
                {emailError && (
                  <div className='forgot-password-error'>{emailError}</div>
                )}
              </div>
              {error && (
                <div className='forgot-password-error-box'>{error}</div>
              )}
              {success && (
                <div className='forgot-password-success'>{success}</div>
              )}
              <div className='forgot-password-modal-actions'>
                <button
                  type='submit'
                  className='button'
                  disabled={submitting || !email}
                >
                  {submitting ? 'Sending…' : 'Send Email'}
                </button>
                <button
                  type='button'
                  className='button secondary'
                  onClick={onClose}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

// ===================== Export =====================
export default ForgotPasswordModal;
