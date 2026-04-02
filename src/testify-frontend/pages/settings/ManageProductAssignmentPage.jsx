import { useCallback, useEffect, useMemo, useState } from 'react';
import { Permission } from '../../../shared/rbac.js';
import AddProductAssignmentModal from '../../components/settings/product-assignment/AddProductAssignmentModal';
import ConfirmDialog from '../../components/shared/ConfirmDialog';
import { useAuth } from '../../context/AuthContext';
import config from '../../endpoints';
import authenticatedFetch from '../../utils/authenticatedFetch';
import '../../styles/shared/users-table.css';

/**
 * Product Assignment page.
 */
const ManageProductAssignmentPage = () => {
  const { hasPermission } = useAuth();
  const [products, setProducts] = useState([]);
  const [managers, setManagers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editProduct, setEditProduct] = useState(null);
  const [successMessage, setSuccessMessage] = useState('');
  const [deletingId, setDeletingId] = useState(null);
  const [productToDelete, setProductToDelete] = useState(null);
  const [search, setSearch] = useState('');

  const canView = hasPermission(Permission.PRODUCT_ASSIGNMENT_VIEW);
  const canCreate = hasPermission(Permission.PRODUCT_ASSIGNMENT_CREATE);
  const canUpdate = hasPermission(Permission.PRODUCT_ASSIGNMENT_UPDATE);
  const canDelete = hasPermission(Permission.PRODUCT_ASSIGNMENT_DELETE);
  const showActions = canUpdate || canDelete;
  const needsManagers = canCreate || canUpdate;

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        (p.productName || '').toLowerCase().includes(q) ||
        (p.managerName || '').toLowerCase().includes(q),
    );
  }, [products, search]);

  const tableColSpan = showActions ? 3 : 2;

  const loadData = useCallback(async () => {
    if (!canView) return;
    setLoading(true);
    setError(null);
    try {
      const productsRes = await authenticatedFetch(
        config.endpoints.adminProductAssignmentProducts,
      );
      if (!productsRes.ok) {
        throw new Error(
          productsRes.status === 403 ? 'Forbidden' : 'Failed to load products',
        );
      }
      const productsData = await productsRes.json();
      setProducts(productsData);

      if (needsManagers) {
        const managersRes = await authenticatedFetch(
          config.endpoints.adminProductAssignmentManagers,
        );
        if (!managersRes.ok) {
          throw new Error(
            managersRes.status === 403
              ? 'Forbidden'
              : 'Failed to load managers',
          );
        }
        const managersData = await managersRes.json();
        setManagers(managersData);
      } else {
        setManagers([]);
      }
    } catch (e) {
      setError(e.message || 'Failed to load data');
      setProducts([]);
      setManagers([]);
    } finally {
      setLoading(false);
    }
  }, [canView, needsManagers]);

  const handleAssignmentSaved = useCallback(
    (message) => {
      loadData();
      if (message) {
        setSuccessMessage(message);
        setTimeout(() => setSuccessMessage(''), 3000);
      }
    },
    [loadData],
  );

  const handleDeleteProductClick = useCallback((product) => {
    setProductToDelete(product);
  }, []);

  const handleDeleteProductConfirm = useCallback(async () => {
    if (!productToDelete) return;
    const product = productToDelete;
    setDeletingId(product.productUid);
    setError(null);
    try {
      const url = config.endpoints.adminProductAssignmentDeleteProduct(
        product.productUid,
      );
      const res = await authenticatedFetch(url, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(
          data?.error || data?.details || 'Failed to delete product',
        );
      }
      setProductToDelete(null);
      setSuccessMessage('Product deleted successfully.');
      setTimeout(() => setSuccessMessage(''), 3000);
      loadData();
    } catch (e) {
      setError(e.message || 'Failed to delete product');
      setProductToDelete(null);
    } finally {
      setDeletingId(null);
    }
  }, [productToDelete, loadData]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (!canView) {
    return (
      <div className='users-section'>
        <p className='settings-message'>
          You do not have permission to view product assignments.
        </p>
      </div>
    );
  }

  if (loading) {
    return (
      <div className='users-section'>
        <div className='grid-x align-middle'>
          <div className='cell auto'>
            <div className='users-section-header'>
              <span>Product assignment</span>
              <button
                className='users-refresh-button'
                onClick={loadData}
                title='Refresh'
                aria-label='Refresh product assignment list'
                disabled={loading}
              >
                <svg
                  width='16'
                  height='16'
                  viewBox='0 0 24 24'
                  fill='none'
                  stroke='currentColor'
                  strokeWidth='2'
                  strokeLinecap='round'
                  strokeLinejoin='round'
                >
                  <path d='M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8' />
                  <path d='M21 3v5h-5' />
                  <path d='M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16' />
                  <path d='M3 21v-5h5' />
                </svg>
              </button>
            </div>
          </div>
        </div>
        <div className='users-table-container'>
          <table className='users-table product-assignment-table'>
            <thead>
              <tr>
                <th>Product</th>
                <th>Assigned Manager</th>
                {showActions ? <th>Actions</th> : null}
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={tableColSpan} className='loading-cell'>
                  <div className='users-loading'>
                    <div className='users-loading-spinner'></div>
                    <span>Loading…</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (error && products.length === 0) {
    return (
      <div className='users-section'>
        <div className='grid-x align-middle'>
          <div className='cell auto'>
            <div className='users-section-header'>
              <span>Product assignment</span>
              <button
                className='users-refresh-button'
                onClick={loadData}
                title='Refresh'
                aria-label='Refresh product assignment list'
              >
                <svg
                  width='16'
                  height='16'
                  viewBox='0 0 24 24'
                  fill='none'
                  stroke='currentColor'
                  strokeWidth='2'
                  strokeLinecap='round'
                  strokeLinejoin='round'
                >
                  <path d='M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8' />
                  <path d='M21 3v5h-5' />
                  <path d='M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16' />
                  <path d='M3 21v-5h5' />
                </svg>
              </button>
            </div>
          </div>
        </div>
        {error && (
          <div className='callout alert' style={{ marginTop: 12 }}>
            {error}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className='users-section'>
      <div className='grid-x align-middle'>
        <div className='cell auto'>
          <div className='users-section-header'>
            <span>
              Product assignment{' '}
              <span className='users-count'>{filteredProducts.length}</span>
            </span>
            <button
              className='users-refresh-button'
              onClick={loadData}
              title='Refresh'
              aria-label='Refresh product assignment list'
              disabled={loading}
            >
              <svg
                width='16'
                height='16'
                viewBox='0 0 24 24'
                fill='none'
                stroke='currentColor'
                strokeWidth='2'
                strokeLinecap='round'
                strokeLinejoin='round'
              >
                <path d='M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8' />
                <path d='M21 3v5h-5' />
                <path d='M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16' />
                <path d='M3 21v-5h5' />
              </svg>
            </button>
          </div>
        </div>
      </div>
      <div className='users-controls'>
        <div className='input-group'>
          <input
            className='input-group-field'
            type='text'
            placeholder='Search product or manager…'
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button
              type='button'
              className='users-search-clear'
              onClick={() => setSearch('')}
              aria-label='Clear search'
              title='Clear search'
            >
              <svg
                width='16'
                height='16'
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
          )}
        </div>
        {canCreate ? (
          <button
            type='button'
            className='button add-user-button'
            onClick={() => setShowAddModal(true)}
          >
            <svg
              width='16'
              height='16'
              viewBox='0 0 24 24'
              fill='none'
              stroke='currentColor'
              strokeWidth='3'
              strokeLinecap='square'
              strokeLinejoin='round'
              style={{ marginRight: '6px' }}
            >
              <path d='M12 5v14M5 12h14' />
            </svg>
            Add Product Assignment
          </button>
        ) : null}
      </div>
      <p className='settings-message' style={{ marginBottom: '1rem' }}>
        {canCreate || canUpdate || canDelete
          ? 'Update the manager assigned to each product. Changes require the appropriate permission (create, edit, or delete).'
          : 'View-only: product and assigned manager are shown below.'}
      </p>
      {error && (
        <div
          className='callout alert'
          style={{ marginTop: 0, marginBottom: '1rem' }}
        >
          {error}
        </div>
      )}
      {successMessage && (
        <div
          className='callout success'
          style={{ marginTop: 0, marginBottom: '1rem' }}
        >
          {successMessage}
        </div>
      )}
      <div className='users-table-container'>
        <table className='users-table product-assignment-table'>
          <thead>
            <tr>
              <th>Product</th>
              <th>Assigned Manager</th>
              {showActions ? <th>Actions</th> : null}
            </tr>
          </thead>
          <tbody>
            {filteredProducts.length === 0 ? (
              <tr>
                <td colSpan={tableColSpan} className='empty-cell'>
                  {products.length === 0
                    ? 'No products found.'
                    : 'No products match your search.'}
                </td>
              </tr>
            ) : (
              filteredProducts.map((p) => (
                <tr key={p.productUid}>
                  <td>
                    <span className='product-assignment-product-name'>
                      {p.productName}
                    </span>
                  </td>
                  <td>{p.managerName ?? '—'}</td>
                  {showActions ? (
                    <td>
                      <div className='product-assignment-actions'>
                        {canUpdate ? (
                          <button
                            type='button'
                            className='product-assignment-edit-btn'
                            onClick={() => setEditProduct(p)}
                            aria-label={`Edit assignment for ${p.productName}`}
                          >
                            Edit
                          </button>
                        ) : null}
                        {canDelete ? (
                          <button
                            type='button'
                            className='product-assignment-delete-btn'
                            onClick={() => handleDeleteProductClick(p)}
                            disabled={deletingId === p.productUid}
                            aria-label={`Delete ${p.productName}`}
                          >
                            {deletingId === p.productUid
                              ? 'Deleting…'
                              : 'Delete'}
                          </button>
                        ) : null}
                      </div>
                    </td>
                  ) : null}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      {showAddModal && canCreate ? (
        <AddProductAssignmentModal
          onClose={() => setShowAddModal(false)}
          onAssignmentAdded={handleAssignmentSaved}
          managers={managers}
        />
      ) : null}
      {editProduct && canUpdate ? (
        <AddProductAssignmentModal
          onClose={() => setEditProduct(null)}
          onAssignmentAdded={handleAssignmentSaved}
          managers={managers}
          editingProduct={editProduct}
        />
      ) : null}
      {canDelete ? (
        <ConfirmDialog
          open={Boolean(productToDelete)}
          title='Delete product'
          message={
            productToDelete
              ? `Are you sure you want to delete the product "${productToDelete.productName}"? This action cannot be undone.`
              : ''
          }
          confirmLabel='Delete'
          cancelLabel='Cancel'
          variant='danger'
          onConfirm={handleDeleteProductConfirm}
          onCancel={() => setProductToDelete(null)}
          busy={deletingId === productToDelete?.productUid}
        />
      ) : null}
    </div>
  );
};

export default ManageProductAssignmentPage;
