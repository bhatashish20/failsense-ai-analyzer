import React, { useEffect, useMemo, useRef, useState } from 'react';
import ROOT_CAUSES from '../../../data/root-causes';
import { useAuth } from '../../context/AuthContext';
import AssignableUserAvatar from '../../features/profile-avatar/AssignableUserAvatar';
import { useAssignableUsers } from '../../hooks/useAssignableUsers';
import authenticatedFetch from '../../utils/authenticatedFetch';

// ===================== Component =====================
/**
 * Self-contained panel for Assign failure to, Root Cause, DEV/SDET Jira, Notes, and Review status.
 * Owns all related state, validation, and API calls; parent passes details and onUpdate.
 *
 * @param {Object} props
 * @param {Object} props.details - Test record; form state syncs from this
 * @param {(partial: Object) => void} props.onUpdate - Called after successful API update so parent can merge into details
 * @param {boolean} props.canEdit - Whether current user can edit (admin/sdet)
 * @param {string} props.bulkUpdateEndpoint - PATCH endpoint for bulk-updating test(s)
 * @param {Function} [props.navigate] - useNavigate(); used to go back to list when "Mark reviewed" is set
 * @param {string} [props.batchTimeFromUrl] - Optional batchTime query param for "back to list" URL
 * @returns {React.ReactElement}
 */
const AssignmentPanel = ({
  details,
  onUpdate,
  canEdit,
  bulkUpdateEndpoint,
  navigate,
  batchTimeFromUrl,
}) => {
  // ---------- 1. Data (hooks run first each render) ----------
  const { user: currentUser } = useAuth();
  const { users: USERS, loading: usersLoading } = useAssignableUsers();

  // ---------- 2. State ----------
  const [selectedUser, setSelectedUser] = useState(null);
  const [notes, setNotes] = useState('');
  const [devJiraLink, setDevJiraLink] = useState('');
  const [sdetJiraLink, setSdetJiraLink] = useState('');
  const [reviewed, setReviewed] = useState(false);

  const [assignDropdown, setAssignDropdown] = useState(false);
  const [rootDropdown, setRootDropdown] = useState(false);
  const [devJiraEditing, setDevJiraEditing] = useState(false);
  const [sdetJiraEditing, setSdetJiraEditing] = useState(false);
  const [notesEditing, setNotesEditing] = useState(false);

  const [searchUser, setSearchUser] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [rootHighlightedIndex, setRootHighlightedIndex] = useState(-1);

  const [devJiraError, setDevJiraError] = useState(false);
  const [sdetJiraError, setSdetJiraError] = useState(false);

  const [assignError, setAssignError] = useState('');
  const [rootCauseError, setRootCauseError] = useState('');
  const [devJiraLockError, setDevJiraLockError] = useState('');
  const [sdetJiraLockError, setSdetJiraLockError] = useState('');
  const [notesError, setNotesError] = useState('');
  const [reviewError, setReviewError] = useState('');

  const [devJiraSuccessMsg, setDevJiraSuccessMsg] = useState('');
  const [sdetJiraSuccessMsg, setSdetJiraSuccessMsg] = useState('');
  const [notesSuccessMsg, setNotesSuccessMsg] = useState('');

  const assignDropdownRef = useRef(null);
  const assignSearchInputRef = useRef(null);
  const assignDropdownListRef = useRef(null);
  const rootDropdownRef = useRef(null);
  const rootDropdownListRef = useRef(null);
  const errorTimeoutsRef = useRef([]);

  // ---------- 3. Derived values (used by effects, handlers, render) ----------
  const DEV_TICKET_REGEX = useMemo(
    () =>
      /^https:\/\/entrata\.atlassian\.net\/browse\/(?!SDET-)[A-Z]{2,12}-\d+\/?$/,
    [],
  );
  const SDET_TICKET_REGEX = useMemo(
    () => /^https:\/\/entrata\.atlassian\.net\/browse\/SDET-\d+\/?$/,
    [],
  );

  const devJiraTrimmed = (devJiraLink ?? '').trim();
  const sdetJiraTrimmed = (sdetJiraLink ?? '').trim();

  // ---------- 4. Effects (run after commit) ----------
  // Sync form state from details only when each value actually changed (avoids redundant setState on single-field WS updates).
  useEffect(() => {
    if (!details) return;
    const nextNotes = details.notes || '';
    const nextDevJira = details.r_and_d_task || '';
    const nextSdetJira = details.sdet_task || '';
    const nextReviewed = !!details.mark_as_reviewed;
    setNotes((prev) => (prev !== nextNotes ? nextNotes : prev));
    setDevJiraLink((prev) => (prev !== nextDevJira ? nextDevJira : prev));
    setSdetJiraLink((prev) => (prev !== nextSdetJira ? nextSdetJira : prev));
    setReviewed((prev) => (prev !== nextReviewed ? nextReviewed : prev));
  }, [details]);

  useEffect(() => {
    if (!details || USERS.length === 0) return;
    const nextUser = details.assigned_to
      ? USERS.find((u) => u.name === details.assigned_to) || null
      : null;
    setSelectedUser((prev) => (prev !== nextUser ? nextUser : prev));
  }, [details, USERS]);

  useEffect(() => {
    const handleClick = (e) => {
      if (
        rootDropdownRef.current &&
        !rootDropdownRef.current.contains(e.target)
      )
        setRootDropdown(false);
    };
    if (rootDropdown) {
      document.addEventListener('mousedown', handleClick);
      setRootHighlightedIndex(-1);
    }
    return () => document.removeEventListener('mousedown', handleClick);
  }, [rootDropdown]);

  useEffect(() => {
    const handleClick = (e) => {
      if (
        assignDropdownRef.current &&
        !assignDropdownRef.current.contains(e.target)
      )
        setAssignDropdown(false);
    };
    if (assignDropdown) {
      document.addEventListener('mousedown', handleClick);
      setHighlightedIndex(0);
    }
    return () => document.removeEventListener('mousedown', handleClick);
  }, [assignDropdown]);

  /** Clear any pending error-message timeouts on unmount to avoid setState on unmounted component. */
  useEffect(() => {
    return () => {
      errorTimeoutsRef.current.forEach(clearTimeout);
      errorTimeoutsRef.current = [];
    };
  }, []);

  // ---------- 5. Helpers (used by handlers) ----------
  /**
   * Sends a PATCH to bulkUpdateEndpoint for the current test. Throws on non-OK.
   *
   * @param {Object} updates - Field updates to send (e.g. { assigned_to, root_cause, notes })
   * @returns {Promise<Object>} Response JSON
   */
  const bulkUpdate = async (updates) => {
    if (!details?.uid || !bulkUpdateEndpoint) return;
    const res = await authenticatedFetch(bulkUpdateEndpoint, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ testUids: [details.uid], updates }),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || 'Update failed');
    }
    return res.json();
  };

  /**
   * Shows an error message in a section for 5s then clears it.
   *
   * @param {(msg: string) => void} setter - State setter for the error message
   * @param {string} message - Error text to show
   * @returns {void}
   */
  const showSectionError = (setter, message) => {
    setter(message);
    const id = setTimeout(() => {
      setter('');
      errorTimeoutsRef.current = errorTimeoutsRef.current.filter(
        (t) => t !== id,
      );
    }, 5000);
    errorTimeoutsRef.current.push(id);
  };

  // ---------- 6. Event handlers ----------
  /**
   * Assigns or unassigns the test. Blocks unassign when test is reviewed.
   *
   * @param {{ id: string, name: string } | null} user - Selected user or null for Unassigned
   * @returns {Promise<void>}
   */
  const handleAssignUser = async (user) => {
    setAssignError('');
    if (!user && details?.mark_as_reviewed) {
      setAssignDropdown(false);
      showSectionError(
        setAssignError,
        'Cannot unassign while this test is marked as reviewed. Mark it as not reviewed to unassign.',
      );
      return;
    }
    const assignedTo = user ? user.name : null;
    const previousUser = selectedUser;
    setSelectedUser(user);
    setAssignDropdown(false);
    try {
      await bulkUpdate({ assigned_to: assignedTo });
      onUpdate({ assigned_to: assignedTo });
    } catch (err) {
      setSelectedUser(previousUser);
      showSectionError(setAssignError, 'Error assigning user: ' + err.message);
    }
  };

  /**
   * Updates root cause via API. Blocks setting to Unassigned when test is reviewed.
   *
   * @param {string | null} selectedRootCause - Selected cause or null for Unassigned
   * @returns {Promise<void>}
   */
  const handleUpdateRootCause = async (selectedRootCause) => {
    setRootDropdown(false);
    setRootCauseError('');
    if (!selectedRootCause && details?.mark_as_reviewed) {
      showSectionError(
        setRootCauseError,
        'Cannot set root cause to Unassigned when test is marked as reviewed.',
      );
      return;
    }
    try {
      await bulkUpdate({ root_cause: selectedRootCause || null });
      onUpdate({ root_cause: selectedRootCause });
    } catch (err) {
      showSectionError(
        setRootCauseError,
        'Error updating root cause: ' + err.message,
      );
    }
  };

  /**
   * Validates DEV Jira URL and saves via API. Shows inline error if invalid.
   *
   * @returns {Promise<void>}
   */
  const attemptSaveDevJira = async () => {
    if (devJiraTrimmed === '' || !DEV_TICKET_REGEX.test(devJiraTrimmed)) {
      setDevJiraError(true);
      return;
    }
    setDevJiraError(false);
    const originalValue = details?.r_and_d_task;
    try {
      await bulkUpdate({ r_and_d_task: devJiraTrimmed });
      onUpdate({ r_and_d_task: devJiraTrimmed });
      setDevJiraEditing(false);
      setDevJiraSuccessMsg('DEV Jira link saved successfully!');
      setTimeout(() => setDevJiraSuccessMsg(''), 2000);
    } catch (err) {
      setDevJiraLink(originalValue || '');
      alert('Error saving DEV Jira link: ' + err.message);
    }
  };

  /**
   * Removes DEV Jira link via API. Blocks when test is reviewed.
   *
   * @returns {Promise<void>}
   */
  const handleRemoveDevJira = async () => {
    setDevJiraLockError('');
    if (details?.mark_as_reviewed) {
      showSectionError(
        setDevJiraLockError,
        'Cannot remove Jira tickets while this test is marked as reviewed. Mark it as not reviewed to remove them.',
      );
      return;
    }
    const originalValue = details?.r_and_d_task;
    try {
      await bulkUpdate({ r_and_d_task: null });
      setDevJiraLink('');
      onUpdate({ r_and_d_task: null });
      setDevJiraSuccessMsg('DEV Jira link removed successfully!');
      setTimeout(() => setDevJiraSuccessMsg(''), 2000);
    } catch (err) {
      setDevJiraLink(originalValue || '');
      onUpdate({ r_and_d_task: originalValue ?? null });
      alert('Error removing DEV Jira link: ' + err.message);
    }
  };

  /**
   * Validates SDET Jira URL and saves via API. Shows inline error if invalid.
   *
   * @returns {Promise<void>}
   */
  const attemptSaveSdetJira = async () => {
    if (sdetJiraTrimmed === '' || !SDET_TICKET_REGEX.test(sdetJiraTrimmed)) {
      setSdetJiraError(true);
      return;
    }
    setSdetJiraError(false);
    const originalValue = details?.sdet_task;
    try {
      await bulkUpdate({ sdet_task: sdetJiraTrimmed });
      onUpdate({ sdet_task: sdetJiraTrimmed });
      setSdetJiraEditing(false);
      setSdetJiraSuccessMsg('SDET Jira link saved successfully!');
      setTimeout(() => setSdetJiraSuccessMsg(''), 2000);
    } catch (err) {
      setSdetJiraLink(originalValue || '');
      alert('Error saving SDET Jira link: ' + err.message);
    }
  };

  /**
   * Removes SDET Jira link via API. Blocks when test is reviewed.
   *
   * @returns {Promise<void>}
   */
  const handleRemoveSdetJira = async () => {
    setSdetJiraLockError('');
    if (details?.mark_as_reviewed) {
      showSectionError(
        setSdetJiraLockError,
        'Cannot remove Jira tickets while this test is marked as reviewed. Mark it as not reviewed to remove them.',
      );
      return;
    }
    const originalValue = details?.sdet_task;
    try {
      await bulkUpdate({ sdet_task: null });
      setSdetJiraLink('');
      onUpdate({ sdet_task: null });
      setSdetJiraSuccessMsg('SDET Jira link removed successfully!');
      setTimeout(() => setSdetJiraSuccessMsg(''), 2000);
    } catch (err) {
      setSdetJiraLink(originalValue || '');
      onUpdate({ sdet_task: originalValue ?? null });
      alert('Error removing SDET Jira link: ' + err.message);
    }
  };

  /**
   * Saves current notes via API. Blocks clearing notes when test is reviewed.
   *
   * @returns {Promise<void>}
   */
  const handleSaveNotes = async () => {
    setNotesError('');
    if (details?.mark_as_reviewed && notes.trim() === '') {
      showSectionError(
        setNotesError,
        'Cannot remove notes while this test is marked as reviewed. Mark it as not reviewed to remove notes.',
      );
      return;
    }
    try {
      await bulkUpdate({ notes: notes || null });
      onUpdate({ notes });
      setNotesEditing(false);
      setNotesSuccessMsg('Notes saved successfully!');
      setTimeout(() => setNotesSuccessMsg(''), 2000);
    } catch (err) {
      alert('Error saving notes: ' + err.message);
    }
  };

  /**
   * Reverts notes to details.notes and exits edit mode. No API call.
   *
   * @returns {void}
   */
  const handleCancelNotes = () => {
    setNotes(details?.notes || '');
    setNotesEditing(false);
  };

  /**
   * Clears notes via API. Blocks when test is reviewed.
   *
   * @returns {Promise<void>}
   */
  const handleClearNotes = async () => {
    setNotesError('');
    if (details?.mark_as_reviewed) {
      showSectionError(
        setNotesError,
        'Cannot remove notes while this test is marked as reviewed. Mark it as not reviewed to remove notes.',
      );
      return;
    }
    try {
      await bulkUpdate({ notes: null });
      setNotes('');
      onUpdate({ notes: '' });
      setNotesSuccessMsg('Notes cleared successfully!');
      setTimeout(() => setNotesSuccessMsg(''), 2000);
    } catch (err) {
      alert('Error clearing notes: ' + err.message);
    }
  };

  /**
   * Toggles reviewed status. Requires assignee, root cause, and (notes or Jira) before allowing reviewed.
   * On success when marking reviewed, navigates back to list.
   *
   * @returns {Promise<void>}
   */
  const handleToggleReviewed = async () => {
    const newReviewed = !reviewed;
    setReviewError('');
    const hasRootCause =
      !!details?.root_cause && details.root_cause !== 'Unassigned';
    const hasAssignee =
      !!details?.assigned_to && String(details.assigned_to).trim().length > 0;
    const hasNotes =
      !!details?.notes && String(details.notes).trim().length > 0;
    const hasJira =
      (details?.r_and_d_task &&
        String(details.r_and_d_task).trim().length > 0) ||
      (details?.sdet_task && String(details.sdet_task).trim().length > 0);
    const hasNotesOrJira = hasNotes || hasJira;

    if (newReviewed && (!hasAssignee || !hasRootCause || !hasNotesOrJira)) {
      const missing = [];
      if (!hasAssignee) missing.push('an assignee');
      if (!hasRootCause) missing.push('a root cause');
      if (!hasNotesOrJira) missing.push('either notes or a Jira ticket');

      const message =
        missing.length === 1
          ? `Please add ${missing[0]} before marking this test as reviewed.`
          : `Please add ${missing.slice(0, -1).join(', ')} and ${
              missing[missing.length - 1]
            } before marking this test as reviewed.`;

      setReviewError(message);
      setTimeout(() => setReviewError(''), 5000);
      return;
    }
    setReviewed(newReviewed);
    try {
      await bulkUpdate({ reviewed: newReviewed ? 'reviewed' : 'pending' });
      onUpdate({ mark_as_reviewed: newReviewed });
      if (newReviewed && navigate) {
        // Navigate back to list
        const batchUidToUse = batchTimeFromUrl || details?.batch_uid;
        const destination = batchUidToUse
          ? `/ui/batch?batch_uid=${encodeURIComponent(batchUidToUse)}`
          : '/ui/batch';
        navigate(destination);
      }
    } catch (err) {
      setReviewed(!newReviewed);
      setReviewError('Error: ' + err.message);
      setTimeout(() => setReviewError(''), 5000);
    }
  };

  // ---------- 7. Derived for render ----------
  const currentUserInList = currentUser
    ? USERS.find(
        (u) =>
          u.id === currentUser.username ||
          u.name ===
            `${(currentUser.given_name || '').trim()} ${(currentUser.family_name || '').trim()}`.trim(),
      ) || null
    : null;
  const filteredUsers = USERS.filter(
    (u) =>
      u.name.toLowerCase().includes(searchUser.toLowerCase()) &&
      (!selectedUser || u.id !== selectedUser.id) &&
      (!currentUserInList || u.id !== currentUserInList.id),
  );

  // ---------- 8. Render ----------
  return (
    <div className='failure-actions'>
      {/* Block: Assign failure to — dropdown to pick assignee; search + Unassigned + user list */}
      <div
        className={`sidebar-section ${assignDropdown ? 'dropdown-expanded' : ''}`}
      >
        <div className='callout secondary dev-jira-modern no-border-left'>
          <div className='media-object'>
            <div className='media-object-section main-section'>
              <h6 className='jira-title'>Assign failure to</h6>
              <div className='jira-display-inline'>
                <div className='jira-link-row'>
                  <div
                    className='dropdown'
                    ref={assignDropdownRef}
                    onClick={
                      canEdit ? () => setAssignDropdown((v) => !v) : undefined
                    }
                    style={{
                      cursor: canEdit ? 'pointer' : 'not-allowed',
                      opacity: canEdit ? 1 : 0.6,
                    }}
                  >
                    <div className='dropdown-selected jira-link-modern'>
                      {selectedUser ? (
                        <div className='user-row'>
                          <AssignableUserAvatar user={selectedUser} />
                          <span className='jira-text'>{selectedUser.name}</span>
                        </div>
                      ) : (
                        <span className='jira-text'>Select user</span>
                      )}
                      {canEdit && (
                        <span className='dropdown-arrow jira-external'>▼</span>
                      )}
                    </div>
                    {assignDropdown && canEdit && (
                      <div
                        ref={assignDropdownListRef}
                        className='dropdown-list'
                        onClick={(e) => e.stopPropagation()}
                      >
                        {usersLoading ? (
                          <div
                            className='dropdown-item'
                            style={{
                              textAlign: 'center',
                              padding: '1rem',
                              color: '#666',
                            }}
                          >
                            Loading users...
                          </div>
                        ) : (
                          <>
                            <input
                              ref={assignSearchInputRef}
                              className='dropdown-search'
                              placeholder='Search'
                              value={searchUser}
                              onChange={(e) => setSearchUser(e.target.value)}
                            />
                            {currentUserInList && (
                              <div
                                className={`dropdown-item ${highlightedIndex === 0 ? 'highlighted' : ''}`}
                                onClick={() =>
                                  handleAssignUser(currentUserInList)
                                }
                                onMouseEnter={() => setHighlightedIndex(0)}
                              >
                                <div className='user-row'>
                                  <AssignableUserAvatar
                                    user={currentUserInList}
                                  />
                                  <span>
                                    {currentUserInList.name} (Assigned to me)
                                  </span>
                                </div>
                              </div>
                            )}
                            <div
                              className={`dropdown-item ${highlightedIndex === (currentUserInList ? 1 : 0) ? 'highlighted' : ''}`}
                              onClick={() => handleAssignUser(null)}
                              onMouseEnter={() =>
                                setHighlightedIndex(currentUserInList ? 1 : 0)
                              }
                            >
                              Unassigned
                            </div>
                            {filteredUsers.map((user, index) => (
                              <div
                                key={user.id}
                                className={`dropdown-item ${highlightedIndex === index + (currentUserInList ? 2 : 1) ? 'highlighted' : ''}`}
                                onClick={() => handleAssignUser(user)}
                                onMouseEnter={() =>
                                  setHighlightedIndex(
                                    index + (currentUserInList ? 2 : 1),
                                  )
                                }
                              >
                                <div className='user-row'>
                                  <AssignableUserAvatar user={user} />
                                  <span>{user.name}</span>
                                </div>
                              </div>
                            ))}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
              {assignError && <div className='form-error'>{assignError}</div>}
            </div>
          </div>
        </div>
      </div>

      {/* Block: Root Cause — dropdown to pick cause; Unassigned + ROOT_CAUSES list */}
      <div
        className={`sidebar-section ${rootDropdown ? 'dropdown-expanded' : ''}`}
      >
        <div className='callout secondary dev-jira-modern no-border-left'>
          <div className='media-object'>
            <div className='media-object-section main-section'>
              <h6 className='jira-title'>Root Cause</h6>
              <div className='jira-display-inline'>
                <div className='jira-link-row'>
                  <div
                    className='dropdown'
                    ref={rootDropdownRef}
                    onClick={
                      canEdit ? () => setRootDropdown((v) => !v) : undefined
                    }
                    style={{
                      cursor: canEdit ? 'pointer' : 'not-allowed',
                      opacity: canEdit ? 1 : 0.6,
                    }}
                  >
                    <div className='dropdown-selected jira-link-modern'>
                      <span className='jira-text'>
                        {details?.root_cause || 'Select root cause'}
                      </span>
                      {canEdit && (
                        <span className='dropdown-arrow jira-external'>▼</span>
                      )}
                    </div>
                    {rootDropdown && canEdit && (
                      <div
                        ref={rootDropdownListRef}
                        className='dropdown-list'
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div
                          className={`dropdown-item ${rootHighlightedIndex === 0 ? 'highlighted' : ''}`}
                          onClick={() => handleUpdateRootCause(null)}
                          onMouseEnter={() => setRootHighlightedIndex(0)}
                        >
                          Unassigned
                        </div>
                        {ROOT_CAUSES.map((cause, index) => (
                          <div
                            key={cause}
                            className={`dropdown-item ${rootHighlightedIndex === index + 1 ? 'highlighted' : ''}`}
                            onClick={() => handleUpdateRootCause(cause)}
                            onMouseEnter={() =>
                              setRootHighlightedIndex(index + 1)
                            }
                          >
                            {cause}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                {rootCauseError && (
                  <div className='form-error root-cause-error-message'>
                    {rootCauseError}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Block: DEV Jira Ticket — view link or inline edit; Add/Edit/Remove with validation */}
      <div className='sidebar-section'>
        <div className='callout secondary dev-jira-modern no-border-left'>
          <div className='media-object'>
            <div className='media-object-section main-section'>
              <h6 className='jira-title'>
                DEV Jira Ticket
                {details?.r_and_d_task_status &&
                  ` - ${details.r_and_d_task_status}`}
              </h6>
              {devJiraSuccessMsg && (
                <div className='test-notes-success-msg'>
                  {devJiraSuccessMsg}
                </div>
              )}
              {devJiraEditing ? (
                <>
                  <div className='input-group jira-edit-inline'>
                    <input
                      className='input-group-field'
                      type='url'
                      placeholder='Enter Jira URL...'
                      value={devJiraLink}
                      onChange={(e) => {
                        setDevJiraLink(e.target.value);
                        if (devJiraError) setDevJiraError(false);
                      }}
                      aria-invalid={devJiraError}
                      autoFocus
                      onKeyDown={(e) =>
                        e.key === 'Enter' &&
                        (e.preventDefault(), attemptSaveDevJira())
                      }
                    />
                    <div className='input-group-button'>
                      <button
                        onClick={attemptSaveDevJira}
                        className='button success small'
                        title='Save'
                      >
                        ✓
                      </button>
                      <button
                        onClick={() => {
                          setDevJiraEditing(false);
                          setDevJiraError(false);
                        }}
                        className='button secondary small'
                        title='Cancel'
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  {devJiraError && (
                    <div className='form-error'>
                      {devJiraTrimmed === ''
                        ? 'Ticket URL cannot be empty'
                        : 'Please enter a valid ticket URL'}
                    </div>
                  )}
                </>
              ) : (
                <div className='jira-display-inline'>
                  {details?.r_and_d_task ? (
                    <div className='jira-link-row'>
                      <a
                        href={details.r_and_d_task}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='jira-link-modern'
                      >
                        <span className='jira-text'>
                          {details.r_and_d_task.length > 40
                            ? `${details.r_and_d_task.substring(0, 40)}...`
                            : details.r_and_d_task}
                        </span>
                        <span className='jira-external'>↗</span>
                      </a>
                      {canEdit && (
                        <div className='jira-actions-inline'>
                          <button
                            onClick={() => {
                              setDevJiraEditing(true);
                              setDevJiraError(false);
                            }}
                            className='button small secondary'
                            title='Edit'
                          >
                            ✎
                          </button>
                          <button
                            onClick={handleRemoveDevJira}
                            className='button small alert'
                            title='Remove'
                          >
                            ✕
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className='jira-empty-inline'>
                      <span className='empty-text'>No ticket assigned</span>
                      {canEdit && (
                        <button
                          onClick={() => {
                            setDevJiraEditing(true);
                            setDevJiraError(false);
                          }}
                          className='button small primary'
                        >
                          + Add
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
              {devJiraLockError && (
                <div className='form-error'>{devJiraLockError}</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Block: SDET Jira Ticket — view link or inline edit; Add/Edit/Remove with validation */}
      <div className='sidebar-section'>
        <div className='callout secondary sdet-jira-modern no-border-left'>
          <div className='media-object'>
            <div className='media-object-section main-section'>
              <h6 className='jira-title'>
                SDET Jira Ticket
                {details?.sdet_task_status && ` - ${details.sdet_task_status}`}
              </h6>
              {sdetJiraSuccessMsg && (
                <div className='test-notes-success-msg'>
                  {sdetJiraSuccessMsg}
                </div>
              )}
              {sdetJiraEditing ? (
                <>
                  <div className='input-group jira-edit-inline'>
                    <input
                      className='input-group-field'
                      type='url'
                      placeholder='Enter Jira URL...'
                      value={sdetJiraLink}
                      onChange={(e) => {
                        setSdetJiraLink(e.target.value);
                        if (sdetJiraError) setSdetJiraError(false);
                      }}
                      aria-invalid={sdetJiraError}
                      autoFocus
                      onKeyDown={(e) =>
                        e.key === 'Enter' &&
                        (e.preventDefault(), attemptSaveSdetJira())
                      }
                    />
                    <div className='input-group-button'>
                      <button
                        onClick={attemptSaveSdetJira}
                        className='button success small'
                        title='Save'
                      >
                        ✓
                      </button>
                      <button
                        onClick={() => {
                          setSdetJiraEditing(false);
                          setSdetJiraError(false);
                        }}
                        className='button secondary small'
                        title='Cancel'
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                  {sdetJiraError && (
                    <div className='form-error'>
                      {sdetJiraTrimmed === ''
                        ? 'Ticket URL cannot be empty'
                        : 'Please enter a valid ticket URL'}
                    </div>
                  )}
                </>
              ) : (
                <div className='jira-display-inline'>
                  {details?.sdet_task ? (
                    <div className='jira-link-row'>
                      <a
                        href={details.sdet_task}
                        target='_blank'
                        rel='noopener noreferrer'
                        className='jira-link-modern'
                      >
                        <span className='jira-text'>
                          {details.sdet_task.length > 40
                            ? `${details.sdet_task.substring(0, 40)}...`
                            : details.sdet_task}
                        </span>
                        <span className='jira-external'>↗</span>
                      </a>
                      {canEdit && (
                        <div className='jira-actions-inline'>
                          <button
                            onClick={() => {
                              setSdetJiraEditing(true);
                              setSdetJiraError(false);
                            }}
                            className='button small secondary'
                            title='Edit'
                          >
                            ✎
                          </button>
                          <button
                            onClick={handleRemoveSdetJira}
                            className='button small alert'
                            title='Remove'
                          >
                            ✕
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className='jira-empty-inline'>
                      <span className='empty-text'>No ticket assigned</span>
                      {canEdit && (
                        <button
                          onClick={() => {
                            setSdetJiraEditing(true);
                            setSdetJiraError(false);
                          }}
                          className='button small primary'
                        >
                          + Add
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
              {sdetJiraLockError && (
                <div className='form-error'>{sdetJiraLockError}</div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Block: Notes — view (with linkify) or inline edit; Add/Edit/Clear */}
      <div className='sidebar-section'>
        <div className='callout secondary dev-jira-modern no-border-left'>
          <div className='media-object'>
            <div className='media-object-section main-section'>
              <h6 className='jira-title'>Notes</h6>
              {notesSuccessMsg && (
                <div className='test-notes-success-msg'>{notesSuccessMsg}</div>
              )}
              {notesEditing ? (
                <div className='input-group jira-edit-inline'>
                  <textarea
                    className='input-group-field'
                    rows={1}
                    placeholder='Add your notes here...'
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    autoFocus
                    onKeyDown={(e) =>
                      e.key === 'Enter' &&
                      !e.shiftKey &&
                      (e.preventDefault(), handleSaveNotes())
                    }
                  />
                  <div className='input-group-button'>
                    <button
                      onClick={handleSaveNotes}
                      className='button success small'
                      title='Save'
                    >
                      ✓
                    </button>
                    <button
                      onClick={handleCancelNotes}
                      className='button secondary small'
                      title='Cancel'
                    >
                      ✕
                    </button>
                  </div>
                </div>
              ) : (
                <div className='jira-display-inline'>
                  {notes ? (
                    <div className='jira-link-row'>
                      <div className='jira-notes-display'>
                        <span className='jira-text'>
                          {notes
                            .split(/(https?:\/\/[^\s]+)/g)
                            .map((part, index) =>
                              /^https?:\/\/[^\s]+$/.test(part) ? (
                                <a
                                  key={index}
                                  href={part}
                                  target='_blank'
                                  rel='noopener noreferrer'
                                >
                                  {part}
                                </a>
                              ) : (
                                <span key={index}>{part}</span>
                              ),
                            )}
                        </span>
                      </div>
                      {canEdit && (
                        <div className='jira-actions-inline'>
                          <button
                            onClick={() => setNotesEditing(true)}
                            className='button small secondary'
                            title='Edit'
                          >
                            ✎
                          </button>
                          <button
                            onClick={handleClearNotes}
                            className='button small alert'
                            title='Clear'
                          >
                            ✕
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className='jira-empty-inline'>
                      <span className='empty-text'>No notes added</span>
                      {canEdit && (
                        <button
                          onClick={() => setNotesEditing(true)}
                          className='button small primary'
                        >
                          + Add
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )}
              {notesError && <div className='form-error'>{notesError}</div>}
            </div>
          </div>
        </div>
      </div>

      {/* Block: Review Status — toggle "Mark as reviewed"; shows Pending/Complete badge */}
      <div className='sidebar-section'>
        <div className='callout secondary reviewed-modern no-border-left'>
          <div className='media-object'>
            <div className='media-object-section main-section'>
              <h6 className='review-title'>Review Status</h6>
              <div className='review-control-inline'>
                {canEdit && (
                  <div className='switch-container'>
                    <div className='switch small'>
                      <input
                        className='switch-input'
                        id='taap-reviewed-switch'
                        type='checkbox'
                        checked={reviewed}
                        onChange={handleToggleReviewed}
                      />
                      <label
                        className='switch-paddle'
                        htmlFor='taap-reviewed-switch'
                      >
                        <span className='show-for-sr'>Mark As Reviewed</span>
                      </label>
                    </div>
                    <span className='review-status-text'>
                      {reviewed ? 'Reviewed' : 'Pending Review'}
                    </span>
                  </div>
                )}
                {!canEdit && (
                  <span className='review-status-text'>
                    {reviewed ? 'Reviewed' : 'Pending Review'}
                  </span>
                )}
                <div className='review-status-badge'>
                  <span className={`label ${reviewed ? 'success' : 'warning'}`}>
                    {reviewed ? '✓ Complete' : 'Pending'}
                  </span>
                </div>
              </div>
              {reviewError && (
                <div className='form-error review-error-message'>
                  {reviewError}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default AssignmentPanel;
