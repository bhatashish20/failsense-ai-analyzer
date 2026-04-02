import React from 'react';
import { Permission } from '../../../shared/rbac.js';
import { useAuth } from '../../context/AuthContext';
import '../../styles/ui/bulk-edit-panel.css';

const BulkEditPanel = ({ isActive, onToggle }) => {
  const { hasPermission } = useAuth();
  const canEdit = hasPermission(Permission.TEST_RUNS_EDIT_DETAILS);

  if (!canEdit) {
    return null;
  }

  return (
    <>
      <div className='bulk-edit-panel'>
        <div className='bulk-edit-header'>Bulk Edit</div>
        <button
          type='button'
          className={`bulk-edit-button ${isActive ? 'active' : ''}`}
          title='Bulk Edit'
          onClick={onToggle}
        >
          <svg
            className='bulk-edit-icon'
            width='22'
            height='22'
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
            aria-hidden='true'
          >
            <path d='M3 12v7a2 2 0 0 0 2 2h7' />
            <path d='M14.5 5.5l4 4' />
            <path d='M16 3l5 5-11 11H5v-5L16 3z' />
          </svg>
        </button>
      </div>
    </>
  );
};

export default BulkEditPanel;
