// ===================== Imports =====================
import React, { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { getReturnToPath } from '../../utils/authReturnTo';
import ChangePasswordModal from './ChangePasswordModal';
import ForgotPasswordModal from './ForgotPasswordModal';
import SignUpModal from './SignUpModal';
import '../../styles/login/login.css';

// ===================== Component =====================
const LoginPage = () => {
  // ========== Hooks ==========
  const navigate = useNavigate();
  const location = useLocation();
  const { login, user, loading } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [emailError, setEmailError] = useState('');
  const [passwordError, setPasswordError] = useState('');
  const [showSignUpModal, setShowSignUpModal] = useState(false);
  const [signUpSuccess, setSignUpSuccess] = useState('');
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [passwordChangeSession, setPasswordChangeSession] = useState(null);
  const [passwordChangeEmail, setPasswordChangeEmail] = useState('');
  const [showForgotPasswordModal, setShowForgotPasswordModal] = useState(false);
  const [passwordResetSuccess, setPasswordResetSuccess] = useState('');

  const returnToPath = getReturnToPath(location.search);

  // ========== Effects ==========
  // Redirect authenticated users away from login page
  useEffect(() => {
    if (!loading && user) {
      navigate(returnToPath, { replace: true });
    }
  }, [user, loading, navigate, returnToPath]);

  // ========== Handlers ==========
  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setEmailError('');
    setPasswordError('');

    // Validate fields
    let isValid = true;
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
    }

    if (!isValid) {
      return;
    }

    setSubmitting(true);
    try {
      const result = await login(email, password);
      // Check if we got a challenge response
      if (result && result.challenge === 'NEW_PASSWORD_REQUIRED') {
        setPasswordChangeSession(result.session);
        setPasswordChangeEmail(email);
        setShowChangePasswordModal(true);
        setSubmitting(false);
        return;
      }
      navigate(returnToPath);
    } catch (err) {
      setError(err.message || 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordChanged = async () => {
    // After password change, the backend sets auth cookies
    // Close modal and navigate - AuthContext will fetch user data automatically
    setShowChangePasswordModal(false);
    setPasswordChangeSession(null);
    setPasswordChangeEmail('');
    // Small delay to ensure cookies are set before navigation
    setTimeout(() => {
      navigate(returnToPath);
    }, 100);
  };

  const handleSignUpSuccess = (message) => {
    setSignUpSuccess(message);
    // Clear success message after 5 seconds
    setTimeout(() => {
      setSignUpSuccess('');
    }, 5000);
  };

  const handlePasswordResetSuccess = (message) => {
    setPasswordResetSuccess(message);
    // Clear success message after 5 seconds
    setTimeout(() => {
      setPasswordResetSuccess('');
    }, 5000);
  };

  // ========== Render ==========
  if (loading || user) {
    return null;
  }

  return (
    <div className='login-bg'>
      <div className='login-container'>
        <div className='login-card'>
          <div className='login-logo-row'>
            <div className='login-logo'>
              <span className='login-logo-text'>T</span>
            </div>
            <span className='login-title'>Testify</span>
          </div>
          <form onSubmit={handleLogin} className='login-form' noValidate>
            <div className='login-field'>
              <label className='login-label'>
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
                placeholder='you@example.com'
                className='login-input'
              />
              {emailError && <div className='login-error'>{emailError}</div>}
            </div>
            <div className='login-field'>
              <label className='login-label'>
                Password <span className='required'>*</span>
              </label>
              <div className='login-password-wrapper'>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError) setPasswordError('');
                  }}
                  placeholder='••••••••'
                  className='login-input login-password-input'
                />
                <button
                  type='button'
                  className='login-password-toggle'
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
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
                <div className='login-error'>{passwordError}</div>
              )}
            </div>
            {error && <div className='login-error-box'>{error}</div>}
            <button className='login-btn' type='submit' disabled={submitting}>
              {submitting ? 'Signing in…' : 'Log In'}
            </button>
            <button
              type='button'
              className='login-forgot-password-link'
              onClick={(e) => {
                e.preventDefault();
                setShowForgotPasswordModal(true);
              }}
            >
              Forgot Password?
            </button>
          </form>
          <div className='login-signup-link'>
            <span>Don't have an account?</span>
            <a
              href='#'
              onClick={(e) => {
                e.preventDefault();
                setShowSignUpModal(true);
              }}
              className='login-create-link'
            >
              Create one
            </a>
          </div>
          {signUpSuccess && (
            <div className='login-success' style={{ marginTop: '1rem' }}>
              {signUpSuccess}
            </div>
          )}
          {passwordResetSuccess && (
            <div className='login-success' style={{ marginTop: '1rem' }}>
              {passwordResetSuccess}
            </div>
          )}
        </div>
      </div>
      {showSignUpModal && (
        <SignUpModal
          onClose={() => setShowSignUpModal(false)}
          onSignUpSuccess={handleSignUpSuccess}
        />
      )}
      {showChangePasswordModal && (
        <ChangePasswordModal
          onClose={() => {
            setShowChangePasswordModal(false);
            setPasswordChangeSession(null);
            setPasswordChangeEmail('');
          }}
          onPasswordChanged={handlePasswordChanged}
          email={passwordChangeEmail}
          session={passwordChangeSession}
        />
      )}
      {showForgotPasswordModal && (
        <ForgotPasswordModal
          onClose={() => setShowForgotPasswordModal(false)}
          onPasswordResetSuccess={handlePasswordResetSuccess}
        />
      )}
      <div className='login-copyright'>© 2026 Entrata | v{__APP_VERSION__}</div>
    </div>
  );
};

// ===================== Export =====================
export default LoginPage;
