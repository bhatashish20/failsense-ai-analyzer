// ===================== Imports =====================
import React, { useEffect, useState } from 'react';
import '../../styles/shared/signup-modal.css';

// ===================== Component =====================
const SignUpModal = ({ onClose, onSignUpSuccess }) => {
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [firstNameError, setFirstNameError] = useState('');
  const [lastNameError, setLastNameError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [confirmPasswordError, setConfirmPasswordError] = useState('');
  const [showVerification, setShowVerification] = useState(false);
  const [confirmationCode, setConfirmationCode] = useState('');
  const [confirmationCodeError, setConfirmationCodeError] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [verificationError, setVerificationError] = useState('');
  const [resendSuccess, setResendSuccess] = useState('');
  const [resending, setResending] = useState(false);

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
    setFirstNameError('');
    setLastNameError('');
    setEmailError('');
    setPasswordError('');
    setConfirmPasswordError('');

    // Validate fields
    let isValid = true;
    if (!firstName.trim()) {
      setFirstNameError('First name is required');
      isValid = false;
    }

    if (!lastName.trim()) {
      setLastNameError('Last name is required');
      isValid = false;
    }

    if (!email.trim()) {
      setEmailError('Email is required');
      isValid = false;
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailError('Please enter a valid email address');
      isValid = false;
    }

    if (!password) {
      setPasswordError('Password is required');
      isValid = false;
    } else if (password.length < 8) {
      setPasswordError('Password must be at least 8 characters long');
      isValid = false;
    }

    if (!confirmPassword) {
      setConfirmPasswordError('Please confirm your password');
      isValid = false;
    } else if (password !== confirmPassword) {
      setConfirmPasswordError('Passwords do not match');
      isValid = false;
    }

    if (!isValid) {
      return;
    }
    setSubmitting(true);
    try {
      const baseUrl = import.meta.env.VITE_BASE_URL || '';
      const resp = await fetch(`${baseUrl}/auth/signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ firstName, lastName, email, password }),
      });
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to create account');
      }
      const data = await resp.json();
      // Don't clear email - we need it for verification
      setFirstName('');
      setLastName('');
      setPassword('');
      setConfirmPassword('');
      // Transition to verification view instead of closing modal
      setShowVerification(true);
      setError('');
    } catch (err) {
      setError(err.message || 'Failed to create account');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerify = async (e) => {
    e.preventDefault();
    setVerificationError('');
    setConfirmationCodeError('');
    setResendSuccess('');

    if (!confirmationCode || confirmationCode.length < 6) {
      setConfirmationCodeError('Please enter the 6-digit verification code');
      return;
    }
    setVerifying(true);
    try {
      const baseUrl = import.meta.env.VITE_BASE_URL || '';
      const resp = await fetch(`${baseUrl}/auth/confirm-signup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email,
          confirmationCode: confirmationCode.trim(),
        }),
      });
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to verify email');
      }
      const data = await resp.json();
      // Notify parent component
      if (onSignUpSuccess) {
        onSignUpSuccess(data.message || 'Email verified successfully');
      }
      // Close modal
      onClose();
    } catch (err) {
      setVerificationError(err.message || 'Failed to verify email');
    } finally {
      setVerifying(false);
    }
  };

  const handleResendCode = async () => {
    setResendSuccess('');
    setVerificationError('');
    setResending(true);
    try {
      const baseUrl = import.meta.env.VITE_BASE_URL || '';
      const resp = await fetch(`${baseUrl}/auth/resend-confirmation-code`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email }),
      });
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to resend code');
      }
      setResendSuccess('Verification code has been resent to your email.');
    } catch (err) {
      setVerificationError(err.message || 'Failed to resend code');
    } finally {
      setResending(false);
    }
  };

  return (
    <div className='signup-modal-overlay'>
      <div
        className='signup-modal-content'
        onClick={(e) => e.stopPropagation()}
      >
        <div className='signup-modal-header'>
          <h4 className='signup-modal-title'>
            {showVerification ? 'Verify your email' : 'Create Account'}
          </h4>
          <button
            className='signup-modal-close'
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
        <div className='signup-modal-body'>
          {showVerification ? (
            <form onSubmit={handleVerify} noValidate>
              <div className='signup-verification-message'>
                <p>
                  We've sent a verification code to <strong>{email}</strong>
                </p>
                <p className='signup-verification-hint'>
                  Please enter the 6-digit code from your email.
                </p>
              </div>
              <div className='signup-field'>
                <label className='signup-label'>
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
                  className='signup-input signup-code-input'
                  placeholder='000000'
                  maxLength={6}
                  autoFocus
                />
                {confirmationCodeError && (
                  <div className='signup-error'>{confirmationCodeError}</div>
                )}
              </div>
              {verificationError && (
                <div className='signup-error-box'>{verificationError}</div>
              )}
              {resendSuccess && (
                <div className='signup-success'>{resendSuccess}</div>
              )}
              <div className='signup-resend-link'>
                <span>Didn't receive the code?</span>
                <button
                  type='button'
                  className='signup-resend-button'
                  onClick={handleResendCode}
                  disabled={resending}
                >
                  {resending ? 'Sending…' : 'Resend code'}
                </button>
              </div>
              <div className='signup-modal-actions'>
                <button
                  type='submit'
                  className='button'
                  disabled={verifying || confirmationCode.length < 6}
                >
                  {verifying ? 'Verifying…' : 'Verify'}
                </button>
                <button
                  type='button'
                  className='button secondary'
                  onClick={() => setShowVerification(false)}
                >
                  Back
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={onSubmit} noValidate>
              <div className='signup-field'>
                <label className='signup-label'>
                  First Name <span className='required'>*</span>
                </label>
                <input
                  type='text'
                  value={firstName}
                  onChange={(e) => {
                    setFirstName(e.target.value);
                    if (firstNameError) setFirstNameError('');
                  }}
                  className='signup-input'
                />
                {firstNameError && (
                  <div className='signup-error'>{firstNameError}</div>
                )}
              </div>
              <div className='signup-field'>
                <label className='signup-label'>
                  Last Name <span className='required'>*</span>
                </label>
                <input
                  type='text'
                  value={lastName}
                  onChange={(e) => {
                    setLastName(e.target.value);
                    if (lastNameError) setLastNameError('');
                  }}
                  className='signup-input'
                />
                {lastNameError && (
                  <div className='signup-error'>{lastNameError}</div>
                )}
              </div>
              <div className='signup-field'>
                <label className='signup-label'>
                  Email <span className='required'>*</span>
                </label>
                <input
                  type='email'
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError('');
                  }}
                  className='signup-input'
                />
                {emailError && <div className='signup-error'>{emailError}</div>}
              </div>
              <div className='signup-field'>
                <label className='signup-label'>
                  Password <span className='required'>*</span>
                </label>
                <div className='signup-password-wrapper'>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (passwordError) setPasswordError('');
                    }}
                    className='signup-input signup-password-input'
                  />
                  <button
                    type='button'
                    className='signup-password-toggle'
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={
                      showPassword ? 'Hide password' : 'Show password'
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
                      {showPassword ? (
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
                {passwordError && (
                  <div className='signup-error'>{passwordError}</div>
                )}
                <div className='signup-password-requirements'>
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
              <div className='signup-field'>
                <label className='signup-label'>
                  Confirm Password <span className='required'>*</span>
                </label>
                <div className='signup-password-wrapper'>
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (confirmPasswordError) setConfirmPasswordError('');
                    }}
                    className='signup-input signup-password-input'
                  />
                  <button
                    type='button'
                    className='signup-password-toggle'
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
                  <div className='signup-error'>{confirmPasswordError}</div>
                )}
              </div>
              {error && <div className='signup-error-box'>{error}</div>}
              <div className='signup-modal-actions'>
                <button
                  type='submit'
                  className='button'
                  disabled={
                    submitting ||
                    !firstName ||
                    !lastName ||
                    !email ||
                    !password ||
                    !confirmPassword
                  }
                >
                  {submitting ? 'Creating Account…' : 'Create Account'}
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
export default SignUpModal;
