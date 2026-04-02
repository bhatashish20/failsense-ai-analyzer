import React, { useEffect, useState } from 'react';
import { authenticatedFetch } from '../../utils/authenticatedFetch';
import { validateCron } from './scheduled-runs-utils';
import './scheduled-runs-modal.css';

const parseCommaSeparated = (value) => {
  if (!value.trim()) return null;
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
};

const getInitialValue = (field, run) => {
  if (run && run[field.key] !== undefined && run[field.key] !== null) {
    if (field.serialize === 'csv' && Array.isArray(run[field.key])) {
      return run[field.key].join(', ');
    }
    return run[field.key];
  }
  return field.defaultValue ?? (field.type === 'toggle' ? false : '');
};

const ScheduledRunModal = ({
  onClose,
  onSaved,
  run,
  fields,
  endpoint,
  type,
  modalTitle,
}) => {
  const isEdit = !!run;

  const [values, setValues] = useState(() => {
    const initial = {};
    for (const field of fields) {
      initial[field.key] = getInitialValue(field, run);
    }
    return initial;
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});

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

  const setValue = (key, value) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setFieldErrors({});

    const errors = {};
    for (const field of fields) {
      if (field.type === 'toggle') continue;
      if (
        field.required &&
        typeof values[field.key] === 'string' &&
        !values[field.key].trim()
      ) {
        errors[field.key] = `${field.label} is required`;
      }
    }

    const cronVal = values.cronExpression;
    if (cronVal && typeof cronVal === 'string' && cronVal.trim()) {
      const cronError = validateCron(cronVal);
      if (cronError) errors.cronExpression = cronError;
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }

    setSubmitting(true);
    try {
      const body = { type };
      for (const field of fields) {
        const val = values[field.key];
        if (field.serialize === 'csv' && typeof val === 'string') {
          body[field.key] = parseCommaSeparated(val);
        } else if (field.type === 'toggle') {
          body[field.key] = val;
        } else {
          body[field.key] = typeof val === 'string' ? val.trim() : val;
        }
      }

      const url = isEdit ? `${endpoint}/update` : `${endpoint}/create`;
      if (isEdit) body.uid = run.uid;

      const resp = await authenticatedFetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(body),
      });

      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(
          data.error ||
            `Failed to ${isEdit ? 'update' : 'create'} scheduled run`,
        );
      }

      onSaved();
      onClose();
    } catch (err) {
      setError(
        err.message ||
          `Failed to ${isEdit ? 'update' : 'create'} scheduled run`,
      );
    } finally {
      setSubmitting(false);
    }
  };

  const renderField = (field) => {
    if (field.type === 'toggle') {
      return (
        <label key={field.key} className='sr-toggle-label'>
          <span>{field.label}</span>
          <button
            type='button'
            className={`sr-toggle ${values[field.key] ? 'sr-toggle-on' : ''}`}
            onClick={() => setValue(field.key, !values[field.key])}
            aria-pressed={values[field.key]}
          >
            <span className='sr-toggle-knob' />
          </button>
        </label>
      );
    }

    if (field.type === 'select') {
      return (
        <label key={field.key}>
          {field.label}
          <select
            value={values[field.key]}
            onChange={(e) => setValue(field.key, e.target.value)}
          >
            {field.options.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
          {fieldErrors[field.key] && (
            <div className='sr-field-error'>{fieldErrors[field.key]}</div>
          )}
        </label>
      );
    }

    return (
      <label key={field.key}>
        {field.label}
        {field.hint && <span className='sr-field-hint'> {field.hint}</span>}
        <input
          type='text'
          value={values[field.key]}
          onChange={(e) => setValue(field.key, e.target.value)}
          placeholder={field.placeholder}
        />
        {fieldErrors[field.key] && (
          <div className='sr-field-error'>{fieldErrors[field.key]}</div>
        )}
      </label>
    );
  };

  return (
    <div className='sr-modal-overlay' onClick={onClose}>
      <div className='sr-modal-content' onClick={(e) => e.stopPropagation()}>
        <div className='sr-modal-header'>
          <h4 className='sr-modal-title'>
            {isEdit ? `Edit ${modalTitle}` : `Add ${modalTitle}`}
          </h4>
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
            {fields.map(renderField)}
            {error && <div className='sr-error-box'>{error}</div>}
            <div className='sr-modal-actions'>
              <button
                type='submit'
                className='sr-btn sr-btn-primary'
                disabled={submitting}
              >
                {submitting ? 'Saving…' : 'Save'}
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

export default ScheduledRunModal;
