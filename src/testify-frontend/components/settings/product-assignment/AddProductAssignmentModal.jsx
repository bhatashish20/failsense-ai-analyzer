import { useEffect, useState } from 'react';
import '../../../styles/shared/add-user-modal.css';
import config from '../../../endpoints';
import authenticatedFetch from '../../../utils/authenticatedFetch';

// When editingProduct is set, modal is in Edit mode (product name and manager editable).
// Otherwise Add mode (product name + manager). Slugs are generated on the backend.
const AddProductAssignmentModal = ({
  onClose,
  onAssignmentAdded,
  managers = [],
  editingProduct = null,
}) => {
  const isEditMode = Boolean(editingProduct);

  const [productName, setProductName] = useState('');
  const [managerUid, setManagerUid] = useState(
    editingProduct?.managerUid ?? '',
  );
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [validationSummary, setValidationSummary] = useState('');
  const [productError, setProductError] = useState('');
  const [managerError, setManagerError] = useState('');

  useEffect(() => {
    if (editingProduct) {
      setProductName(editingProduct.productName ?? '');
      setManagerUid(editingProduct.managerUid ?? '');
    } else {
      setProductName('');
      setManagerUid('');
    }
  }, [editingProduct]);

  useEffect(() => {
    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('keydown', handleEscape);
    document.body.style.overflow = 'hidden';

    return () => {
      document.removeEventListener('keydown', handleEscape);
      document.body.style.overflow = 'unset';
    };
  }, [onClose]);

  const onSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setValidationSummary('');
    setProductError('');
    setManagerError('');

    const trimmedName = productName.trim();
    const missing = [];

    if (!trimmedName) {
      setProductError('Product name is required.');
      missing.push('Product name');
    }
    if (!isEditMode && (!managerUid || managerUid.trim() === '')) {
      setManagerError('Please select a manager.');
      missing.push('Manager');
    }

    if (missing.length > 0) {
      setValidationSummary('Please complete all required fields.');
      return;
    }

    const payloadManagerUid =
      managerUid.trim() === '' ? null : managerUid.trim();

    setSubmitting(true);
    try {
      if (isEditMode) {
        const url = config.endpoints.adminProductAssignmentUpdateProduct(
          editingProduct.productUid,
        );
        const res = await authenticatedFetch(url, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            productName: trimmedName,
            managerUid: payloadManagerUid,
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data?.error || data?.details || 'Failed to save');
        }
      } else {
        const url = config.endpoints.adminProductAssignmentProducts;
        const res = await authenticatedFetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            productName: trimmedName,
            managerUid: payloadManagerUid,
          }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(
            data?.error || data?.details || 'Failed to create product',
          );
        }
      }
      if (onAssignmentAdded) {
        const message = isEditMode
          ? 'Product assignment updated successfully.'
          : 'Product added successfully.';
        onAssignmentAdded(message);
      }
      onClose();
    } catch (err) {
      setError(
        err.message ||
          (isEditMode
            ? 'Failed to update assignment'
            : 'Failed to add product'),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className='add-user-modal-overlay' onClick={onClose}>
      <div
        className='add-user-modal-content'
        onClick={(e) => e.stopPropagation()}
      >
        <div className='add-user-modal-header'>
          <h4 className='add-user-modal-title'>
            {isEditMode ? 'Edit Product Assignment' : 'Add Product Assignment'}
          </h4>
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
            {validationSummary && (
              <div
                className='add-user-error-box'
                role='alert'
                style={{ marginBottom: '1rem' }}
              >
                {validationSummary}
              </div>
            )}
            <label>
              <span>
                Product name
                <span className='add-user-required' aria-hidden='true'>
                  *
                </span>
              </span>
              <input
                type='text'
                value={productName}
                onChange={(e) => {
                  setProductName(e.target.value);
                  if (productError) setProductError('');
                  if (validationSummary) setValidationSummary('');
                }}
                placeholder='Enter product name'
                aria-label='Product name'
                aria-required='true'
                aria-invalid={Boolean(productError)}
              />
              {productError && (
                <div className='add-user-error' role='alert'>
                  {productError}
                </div>
              )}
            </label>
            <label>
              <span>
                Manager name
                {!isEditMode && (
                  <span className='add-user-required' aria-hidden='true'>
                    *
                  </span>
                )}
              </span>
              <select
                value={managerUid}
                onChange={(e) => {
                  setManagerUid(e.target.value);
                  if (managerError) setManagerError('');
                  if (validationSummary) setValidationSummary('');
                }}
                aria-required={!isEditMode}
                aria-invalid={Boolean(managerError)}
              >
                <option value=''>
                  {isEditMode ? '— None —' : 'Select a manager'}
                </option>
                {managers.map((m) => (
                  <option key={m.uid} value={m.uid}>
                    {m.name}
                  </option>
                ))}
              </select>
              {managerError && (
                <div className='add-user-error' role='alert'>
                  {managerError}
                </div>
              )}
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

export default AddProductAssignmentModal;
