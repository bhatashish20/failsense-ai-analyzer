// ===================== Imports =====================
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  normalizeRole,
  Permission,
  ROLE_LABELS,
  ROLES,
} from '../../../../shared/rbac.js';
import '../../../styles/shared/users-table.css';
import { useAuth } from '../../../context/AuthContext';
import UserRowAvatar from '../../../features/profile-avatar/UserRowAvatar';
import authenticatedFetch from '../../../utils/authenticatedFetch';
import ConfirmDialog from '../../shared/ConfirmDialog';
import EditUserModal from './EditUserModal';

// ===================== Component =====================
const UsersTable = React.forwardRef(({ onAdd, canAdd }, ref) => {
  const { hasPermission } = useAuth();
  const canEditUser = hasPermission(Permission.USERS_UPDATE);
  const canDeleteUser = hasPermission(Permission.USERS_DELETE);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [search, setSearch] = useState('');
  const [userToDelete, setUserToDelete] = useState(null);
  const [deletingUsername, setDeletingUsername] = useState(null);
  const [activeRoleTab, setActiveRoleTab] = useState(ROLES[0]);
  const [editingUser, setEditingUser] = useState(null);

  const baseUrl = import.meta.env.VITE_BASE_URL || '';

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const resp = await authenticatedFetch(`${baseUrl}/admin/users?limit=60`, {
        credentials: 'include',
      });
      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to load users');
      }
      const data = await resp.json();
      setUsers(data.users || []);
    } catch (err) {
      setError(err.message || 'Failed to load users');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  React.useImperativeHandle(ref, () => ({
    reload: load,
    showSuccess: (message) => {
      setSuccess(message);
      setTimeout(() => {
        setSuccess('');
      }, 3000);
    },
  }));

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        (u.firstName || '').toLowerCase().includes(q) ||
        (u.lastName || '').toLowerCase().includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.role || '').toLowerCase().includes(q),
    );
  }, [users, search]);

  const usersByRole = useMemo(() => {
    const grouped = Object.fromEntries(ROLES.map((r) => [r, []]));
    filtered.forEach((user) => {
      const r = normalizeRole(user.role);
      grouped[r].push(user);
    });
    return grouped;
  }, [filtered]);

  const activeUsers = usersByRole[activeRoleTab] || [];

  const handleDeleteClick = useCallback((user) => {
    setUserToDelete(user);
  }, []);

  const handleDeleteConfirm = useCallback(async () => {
    if (!userToDelete) return;
    const user = userToDelete;
    setDeletingUsername(user.username);
    setError('');
    try {
      const resp = await authenticatedFetch(
        `${baseUrl}/admin/users/${encodeURIComponent(user.username)}`,
        {
          method: 'DELETE',
          credentials: 'include',
        },
      );

      if (!resp.ok) {
        const data = await resp.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to delete user');
      }

      setUserToDelete(null);
      await load();
    } catch (err) {
      setError(err.message || 'Failed to delete user');
      setUserToDelete(null);
    } finally {
      setDeletingUsername(null);
    }
  }, [userToDelete, baseUrl]);

  const handleUserUpdated = async () => {
    await load();
    setSuccess('User updated successfully');
    setTimeout(() => {
      setSuccess('');
    }, 3000);
  };

  const roleTabs = ROLES.map((r) => ({
    key: r,
    label: ROLE_LABELS[r] || r,
  }));

  return (
    <div className='users-section'>
      <div className='grid-x align-middle'>
        <div className='cell auto'>
          <div className='users-section-header'>
            <h1 className='users-section-title'>
              Users <span className='users-count'>{filtered.length}</span>
            </h1>
            <button
              className='users-refresh-button'
              onClick={load}
              title='Refresh users'
              aria-label='Refresh users list'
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
            placeholder='Search users…'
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
        {canAdd && (
          <button className='button add-user-button' onClick={onAdd}>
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
            Add User
          </button>
        )}
      </div>

      {error && (
        <div className='callout alert' style={{ marginTop: 12 }}>
          {error}
        </div>
      )}
      {success && (
        <div className='callout success' style={{ marginTop: 12 }}>
          {success}
        </div>
      )}

      <div
        className='users-role-tabs'
        role='tablist'
        aria-label='Filter users by role'
      >
        {roleTabs.map((tab) => (
          <button
            key={tab.key}
            type='button'
            className={`users-role-tab ${activeRoleTab === tab.key ? 'active' : ''}`}
            onClick={() => setActiveRoleTab(tab.key)}
            role='tab'
            aria-selected={activeRoleTab === tab.key}
          >
            {tab.label}
            <span className='users-role-tab-count'>
              {usersByRole[tab.key].length}
            </span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className='users-table-container'>
          <table className='users-table'>
            <thead>
              <tr>
                <th scope='col' className='users-table-avatar-col'>
                  Avatar
                </th>
                <th>First Name</th>
                <th>Last Name</th>
                <th>Email</th>
                <th>Role</th>
                <th style={{ width: '110px', textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={6} className='loading-cell'>
                  <div className='users-loading'>
                    <div className='users-loading-spinner'></div>
                    <span>Loading users...</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <>
          {activeUsers.length > 0 ? (
            <div className='users-table-container'>
              <table className='users-table'>
                <thead>
                  <tr>
                    <th scope='col' className='users-table-avatar-col'>
                      Avatar
                    </th>
                    <th>First Name</th>
                    <th>Last Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th style={{ width: '110px', textAlign: 'center' }}>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {activeUsers.map((u) => (
                    <tr key={u.username}>
                      <td className='users-table-avatar-cell'>
                        <UserRowAvatar user={u} />
                      </td>
                      <td>{u.firstName}</td>
                      <td>{u.lastName}</td>
                      <td className='email-cell'>{u.email}</td>
                      <td>
                        <span className='role-badge'>
                          {ROLE_LABELS[normalizeRole(u.role)] || u.role}
                        </span>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div className='users-row-actions'>
                          {canEditUser && (
                            <button
                              className='edit-user-button'
                              onClick={() => setEditingUser(u)}
                              title='Edit User'
                              aria-label={`Edit user ${u.email}`}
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
                                <path d='M12 20h9' />
                                <path d='M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z' />
                              </svg>
                            </button>
                          )}
                          {canDeleteUser && (
                            <button
                              className='delete-user-button'
                              onClick={() => handleDeleteClick(u)}
                              title='Delete User'
                              aria-label={`Delete user ${u.email}`}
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
                                <path d='M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2' />
                                <line x1='10' y1='11' x2='10' y2='17' />
                                <line x1='14' y1='11' x2='14' y2='17' />
                              </svg>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className='users-table-container'>
              <table className='users-table'>
                <thead>
                  <tr>
                    <th scope='col' className='users-table-avatar-col'>
                      Avatar
                    </th>
                    <th>First Name</th>
                    <th>Last Name</th>
                    <th>Email</th>
                    <th>Role</th>
                    <th style={{ width: '110px', textAlign: 'center' }}>
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td colSpan={6} className='empty-cell'>
                      No users found
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          <ConfirmDialog
            open={Boolean(userToDelete)}
            title='Delete user'
            message={
              userToDelete
                ? `Are you sure you want to delete ${userToDelete.email}? This action cannot be undone.`
                : ''
            }
            confirmLabel='Delete'
            cancelLabel='Cancel'
            variant='danger'
            onConfirm={handleDeleteConfirm}
            onCancel={() => setUserToDelete(null)}
            busy={deletingUsername === userToDelete?.username}
          />
        </>
      )}
      {editingUser && (
        <EditUserModal
          user={editingUser}
          onClose={() => setEditingUser(null)}
          onUserUpdated={handleUserUpdated}
        />
      )}
    </div>
  );
});

UsersTable.displayName = 'UsersTable';

// ===================== Export =====================
export default UsersTable;
