// ===================== Imports =====================
import React, { useEffect, useMemo, useState } from 'react';
import {
  ROLE_LABELS,
  ROLES,
  roleAssignPermission,
} from '../../../../shared/rbac.js';
import '../../../styles/shared/add-user-modal.css';
import { useAuth } from '../../../context/AuthContext';
import authenticatedFetch from '../../../utils/authenticatedFetch';

// ===================== Component =====================
const AddUserModal = ({ onClose, onUserAdded }) => {
  const { hasPermission } = useAuth();
  const assignableRoles = useMemo(
    () => ROLES.filter((r) => hasPermission(roleAssignPermission(r))),
    [hasPermission],
  );
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState(() => assignableRoles[0] || 'guest');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [firstNameError, setFirstNameError] = useState('');
  const [lastNameError, setLastNameError] = useState('');
  const [emailError, setEmailError] = useState('');

  // Handle escape key to close modal
  useEffect(() => {
    if (assignableRoles.length && !assignableRoles.includes(role)) {
      setRole(assignableRoles[0]);
    }
  }, [assignableRoles, role]);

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

    if (!isValid) {
      return;
    }
    setSubmitting(true);
    try {
      const baseUrl = import.meta.env.VITE_BASE_URL || '';
      const resp = await authenticatedFetch(`${baseUrl}/admin/users`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ firstName, lastName, email, role }),
      });
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to create user');
      }
      // Reset form
      setFirstName('');
      setLastName('');
      setEmail('');
      setRole('sdet');
      // Notify parent component to refresh users table and show success
      if (onUserAdded) {
        onUserAdded();
      }
      // Close modal immediately after successful creation
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to create user');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className='add-user-modal-overlay'>
      <div
        className='add-user-modal-content'
        onClick={(e) => e.stopPropagation()}
      >
        <div className='add-user-modal-header'>
          <h4 className='add-user-modal-title'>Add User</h4>
          <button
            className='add-user-modal-close'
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
        <div className='add-user-modal-body'>
          <form onSubmit={onSubmit} noValidate>
            <label>
              First Name
              <input
                type='text'
                value={firstName}
                onChange={(e) => {
                  setFirstName(e.target.value);
                  if (firstNameError) setFirstNameError('');
                }}
              />
              {firstNameError && (
                <div className='add-user-error'>{firstNameError}</div>
              )}
            </label>
            <label>
              Last Name
              <input
                type='text'
                value={lastName}
                onChange={(e) => {
                  setLastName(e.target.value);
                  if (lastNameError) setLastNameError('');
                }}
              />
              {lastNameError && (
                <div className='add-user-error'>{lastNameError}</div>
              )}
            </label>
            <label>
              Email
              <input
                type='email'
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  if (emailError) setEmailError('');
                }}
              />
              {emailError && <div className='add-user-error'>{emailError}</div>}
            </label>
            <label>
              Role
              <select value={role} onChange={(e) => setRole(e.target.value)}>
                {assignableRoles.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r] || r}
                  </option>
                ))}
              </select>
            </label>
            {error && <div className='add-user-error-box'>{error}</div>}
            <div className='add-user-modal-actions'>
              <button type='submit' className='button' disabled={submitting}>
                {submitting ? 'Saving…' : 'Save'}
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
        </div>
      </div>
    </div>
  );
};

// ===================== Export =====================
export default AddUserModal;
