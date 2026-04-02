import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Permission } from '../../../shared/rbac.js';
import { useAuth } from '../../context/AuthContext';
import { authenticatedFetch } from '../../utils/authenticatedFetch';
import DeleteConfirmModal from './DeleteConfirmModal';
import ScheduledRunModal from './ScheduledRunModal';
import TriggerConfirmModal from './TriggerConfirmModal';

const ScheduledRunSection = ({ config, onPauseStateChange, refreshKey }) => {
  const { hasPermission } = useAuth();
  const canCreate = hasPermission(Permission.SCHEDULED_RUNS_CREATE);
  const canUpdate = hasPermission(Permission.SCHEDULED_RUNS_UPDATE);
  const canDelete = hasPermission(Permission.SCHEDULED_RUNS_DELETE);
  const canRun = hasPermission(Permission.SCHEDULED_RUNS_RUN);
  const showToolbar = canCreate || canUpdate || canDelete || canRun;
  const showSelection = canUpdate || canDelete || canRun;

  const { title, type, endpoint, columns, modalTitle, modalFields } = config;

  const [runs, setRuns] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedUid, setSelectedUid] = useState(null);
  const [showModal, setShowModal] = useState(false);
  const [editingRun, setEditingRun] = useState(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingRun, setDeletingRun] = useState(null);
  const [showTriggerModal, setShowTriggerModal] = useState(false);
  const [triggeringRun, setTriggeringRun] = useState(null);

  const fetchRuns = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const response = await authenticatedFetch(`${endpoint}?type=${type}`);
      if (!response.ok)
        throw new Error(`Failed to fetch scheduled runs (${response.status})`);
      const data = await response.json();
      setRuns(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [endpoint, type]);

  useEffect(() => {
    fetchRuns();
  }, [fetchRuns, refreshKey]);

  useEffect(() => {
    const hasPaused = runs.some(
      (r) => r.pausedUntil && new Date(r.pausedUntil) > new Date(),
    );
    onPauseStateChange?.(hasPaused);
  }, [runs, onPauseStateChange]);

  const sortedRuns = useMemo(
    () => [...runs].sort((a, b) => a.name.localeCompare(b.name)),
    [runs],
  );

  const selectedRun = useMemo(
    () => runs.find((r) => r.uid === selectedUid) ?? null,
    [runs, selectedUid],
  );

  const handleAdd = () => {
    setEditingRun(null);
    setShowModal(true);
  };
  const handleEdit = () => {
    if (selectedRun) {
      setEditingRun(selectedRun);
      setShowModal(true);
    }
  };
  const handleDelete = () => {
    if (selectedRun) {
      setDeletingRun(selectedRun);
      setShowDeleteModal(true);
    }
  };
  const handleTrigger = () => {
    if (selectedRun) {
      setTriggeringRun(selectedRun);
      setShowTriggerModal(true);
    }
  };
  const handleSaved = () => {
    setSelectedUid(null);
    fetchRuns();
  };
  const handleDeleted = () => {
    setSelectedUid(null);
    fetchRuns();
  };

  return (
    <div className='sr-section'>
      <div className='sr-section-header'>
        <h4 className='sr-section-title'>{title}</h4>
        {showToolbar && (
          <div className='sr-section-actions'>
            {canCreate && (
              <button
                className='sr-btn sr-btn-icon sr-btn-add'
                onClick={handleAdd}
                title='Add Run'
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
                  <line x1='12' y1='5' x2='12' y2='19' />
                  <line x1='5' y1='12' x2='19' y2='12' />
                </svg>
              </button>
            )}
            {canUpdate && (
              <button
                className='sr-btn sr-btn-icon sr-btn-edit'
                onClick={handleEdit}
                disabled={!selectedUid}
                title='Edit'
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
                  <path d='M11 4H4a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2v-7' />
                  <path d='M18.5 2.5a2.121 2.121 0 013 3L12 15l-4 1 1-4 9.5-9.5z' />
                </svg>
              </button>
            )}
            {canDelete && (
              <button
                className='sr-btn sr-btn-icon sr-btn-delete'
                onClick={handleDelete}
                disabled={!selectedUid}
                title='Delete'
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
                  <polyline points='3 6 5 6 21 6' />
                  <path d='M19 6v14a2 2 0 01-2 2H7a2 2 0 01-2-2V6m3 0V4a2 2 0 012-2h4a2 2 0 012 2v2' />
                </svg>
              </button>
            )}
            {canRun && (
              <button
                className='sr-btn sr-btn-trigger'
                onClick={handleTrigger}
                disabled={!selectedUid}
                title='Trigger Run'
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
                  <polygon points='5 3 19 12 5 21 5 3' />
                </svg>
                Run
              </button>
            )}
          </div>
        )}
      </div>

      {loading && (
        <div className='loading-container'>
          <div className='loading-banner'>Loading scheduled runs...</div>
        </div>
      )}

      {error && (
        <div className='sr-error'>
          <span>Failed to load scheduled runs: {error}</span>
          <button className='sr-retry-btn' onClick={fetchRuns}>
            Retry
          </button>
        </div>
      )}

      {!loading && !error && (
        <div className='sr-table-wrapper'>
          <table className='sr-table'>
            <thead>
              <tr>
                {showSelection && <th className='sr-cell-select' />}
                {columns.map((col) => (
                  <th key={col.key} className={col.columnClassName}>
                    {col.header}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sortedRuns.map((run) => {
                const isSelected = selectedUid === run.uid;
                return (
                  <tr
                    key={run.uid}
                    className={isSelected ? 'sr-row-selected' : ''}
                    onClick={
                      showSelection
                        ? () => setSelectedUid(isSelected ? null : run.uid)
                        : undefined
                    }
                    style={showSelection ? { cursor: 'pointer' } : undefined}
                  >
                    {showSelection && (
                      <td className='sr-cell-select'>
                        <input
                          type='radio'
                          className='sr-radio'
                          checked={isSelected}
                          onChange={() =>
                            setSelectedUid(isSelected ? null : run.uid)
                          }
                          onClick={(e) => e.stopPropagation()}
                        />
                      </td>
                    )}
                    {columns.map((col) => (
                      <React.Fragment key={col.key}>
                        {col.render(run)}
                      </React.Fragment>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {showModal && (
        <ScheduledRunModal
          run={editingRun}
          fields={modalFields}
          endpoint={endpoint}
          type={type}
          modalTitle={modalTitle}
          onClose={() => setShowModal(false)}
          onSaved={handleSaved}
        />
      )}

      {showDeleteModal && deletingRun && (
        <DeleteConfirmModal
          run={deletingRun}
          onClose={() => {
            setShowDeleteModal(false);
            setDeletingRun(null);
          }}
          onDeleted={handleDeleted}
          deleteEndpoint={endpoint}
          type={type}
        />
      )}

      {showTriggerModal && triggeringRun && (
        <TriggerConfirmModal
          run={triggeringRun}
          triggerEndpoint={`${endpoint}/trigger/${type}`}
          onClose={() => {
            setShowTriggerModal(false);
            setTriggeringRun(null);
          }}
          onTriggered={() => {
            setSelectedUid(null);
            fetchRuns();
          }}
        />
      )}
    </div>
  );
};

export default ScheduledRunSection;
