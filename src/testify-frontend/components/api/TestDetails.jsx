// ===================== Imports =====================
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import '../../styles/ui/test-details.css';
import '../../styles/shared/global.css';

import ROOT_CAUSES from '../../../data/root-causes';
import { Permission } from '../../../shared/rbac.js';
import { useAuth } from '../../context/AuthContext';
import { useUserPreferences } from '../../context/UserPreferencesContext';
import config from '../../endpoints';
import AssignableUserAvatar from '../../features/profile-avatar/AssignableUserAvatar';
import { useAssignableUsers } from '../../hooks/useAssignableUsers';
import socket from '../../services/socket.js';
import authenticatedFetch from '../../utils/authenticatedFetch';
import { formatTimestampForDisplayWithZone } from '../../utils/formatStartTimeWithTimezones';
import {
  getApiRandDCopyText,
  getApiSdetCopyText,
} from '../../utils/testDetailsCopyText';

// ===================== Component =====================
const APITestDetails = () => {
  // ========== Router & State ==========
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const testId = searchParams.get('testId');
  const batchTime = searchParams.get('batchTime');
  const { hasPermission, user: currentUser } = useAuth();
  const canEdit = hasPermission(Permission.TEST_RUNS_EDIT_DETAILS);
  const { users: USERS, loading: usersLoading } = useAssignableUsers();
  const { preferences } = useUserPreferences();
  const displayTimeZone =
    preferences.displayTimeZone === undefined ||
    preferences.displayTimeZone === null
      ? null
      : preferences.displayTimeZone;

  const [testDetails, setTestDetails] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [assignDropdown, setAssignDropdown] = useState(false);
  const [selectedUser, setSelectedUser] = useState(null);
  const [searchUser, setSearchUser] = useState('');
  const [reviewed, setReviewed] = useState(false);
  const [rootDropdown, setRootDropdown] = useState(false);
  const [notes, setNotes] = useState('');
  const [notesSuccessMsg, setNotesSuccessMsg] = useState('');
  const [devJiraSuccessMsg, setDevJiraSuccessMsg] = useState('');
  const [sdetJiraSuccessMsg, setSdetJiraSuccessMsg] = useState('');
  const [devJiraEditing, setDevJiraEditing] = useState(false);
  const [sdetJiraEditing, setSdetJiraEditing] = useState(false);
  const [notesEditing, setNotesEditing] = useState(false);
  const [devJiraLink, setDevJiraLink] = useState('');
  const [sdetJiraLink, setSdetJiraLink] = useState('');
  const [endpointCopied, setEndpointCopied] = useState(false);
  const [detailsCopiedForSDET, setDetailsCopiedForSDET] = useState(false);
  const [detailsCopiedForRAndD, setDetailsCopiedForRAndD] = useState(false);
  const handleCopyEndpoint = async () => {
    try {
      await navigator.clipboard.writeText(testDetails?.endpoint || '');
      setEndpointCopied(true);
      setTimeout(() => setEndpointCopied(false), 2000);
    } catch (err) {
      console.error('Failed to copy endpoint:', err);
    }
  };

  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [rootHighlightedIndex, setRootHighlightedIndex] = useState(-1);
  const [devJiraError, setDevJiraError] = useState(false);
  const [sdetJiraError, setSdetJiraError] = useState(false);
  const [assignError, setAssignError] = useState('');
  const [notesError, setNotesError] = useState('');
  const [devJiraLockError, setDevJiraLockError] = useState('');
  const [sdetJiraLockError, setSdetJiraLockError] = useState('');
  const [reviewError, setReviewError] = useState('');
  const [rootCauseError, setRootCauseError] = useState('');

  const testRunDisplay = useMemo(
    () =>
      formatTimestampForDisplayWithZone(
        testDetails?.time_of_test_run,
        displayTimeZone,
      ),
    [testDetails?.time_of_test_run, displayTimeZone],
  );

  const rootDropdownRef = useRef(null);
  const assignDropdownRef = useRef(null);
  const assignSearchInputRef = useRef(null);
  const assignDropdownListRef = useRef(null);
  const rootDropdownListRef = useRef(null);

  // ========== Validation ==========
  const DEV_TICKET_REGEX =
    /^https:\/\/entrata\.atlassian\.net\/browse\/(?!SDET-)[A-Z]{2,12}-\d+\/?$/;
  const SDET_TICKET_REGEX =
    /^https:\/\/entrata\.atlassian\.net\/browse\/SDET-\d+\/?$/;
  const isDevJiraValid =
    devJiraLink.trim() === '' || DEV_TICKET_REGEX.test(devJiraLink.trim());
  const isSdetJiraValid =
    sdetJiraLink.trim() === '' || SDET_TICKET_REGEX.test(sdetJiraLink.trim());

  // ========== Utility Functions ==========
  /**
   * Scrolls the dropdown list to ensure the highlighted item is visible
   * @param {React.RefObject} dropdownListRef - Reference to the dropdown list container
   * @param {number} highlightedIndex - Index of the highlighted item
   */
  const scrollToHighlightedItem = (dropdownListRef, highlightedIndex) => {
    if (!dropdownListRef.current || highlightedIndex < 0) return;

    const dropdownList = dropdownListRef.current;
    const items = dropdownList.querySelectorAll('.dropdown-item');
    const highlightedItem = items[highlightedIndex];

    if (highlightedItem) {
      const listHeight = dropdownList.clientHeight;
      const itemHeight = highlightedItem.offsetHeight;
      const itemTop = highlightedItem.offsetTop;
      const scrollTop = dropdownList.scrollTop;

      // Check if item is above the visible area
      if (itemTop < scrollTop) {
        dropdownList.scrollTop = itemTop;
      }
      // Check if item is below the visible area
      else if (itemTop + itemHeight > scrollTop + listHeight) {
        dropdownList.scrollTop = itemTop + itemHeight - listHeight;
      }
    }
  };

  // ========== Effects ==========
  useEffect(() => {
    const fetchTestDetails = async () => {
      try {
        setLoading(true); // Ensure loading is true when fetching starts
        const res = await authenticatedFetch(
          `${config.endpoints.apiTestById}/${testId}`,
        );
        if (!res.ok) {
          let errorMsg = 'Failed to fetch API test details';
          let details = '';
          try {
            const errJson = await res.json();
            if (typeof errJson === 'object') {
              if (errJson.error) {
                if (typeof errJson.error === 'string') {
                  errorMsg = errJson.error;
                } else if (
                  typeof errJson.error === 'object' &&
                  errJson.error.message
                ) {
                  errorMsg = errJson.error.message;
                  if (errJson.error.code) {
                    details = `Code: ${errJson.error.code}`;
                  }
                }
              }
              if (errJson.details) {
                details = `Details: ${errJson.details}`;
              }
            }
          } catch (jsonErr) {
            // ignore JSON parse errors
          }
          setError(details ? `${errorMsg}\n${details}` : errorMsg);
          return;
        }
        const data = await res.json();
        setTestDetails(data);
      } catch (err) {
        setError(err.message);
      } finally {
        setLoading(false);
      }
    };

    if (testId) {
      fetchTestDetails();
    } else {
      setError('No test ID provided');
      setLoading(false);
    }

    // WebSocket listener for assignment updates
    socket.on('api-test-assigned-updated', (payload) => {
      if (payload.testId === testId) {
        console.log(
          '[WS] API Test assignment updated, applying targeted update',
        );
        const user = payload.assigned_to
          ? USERS.find((u) => u.name === payload.assigned_to) || null
          : null;

        setSelectedUser(user);

        // Update the test details object too
        setTestDetails((prev) =>
          prev ? { ...prev, assigned_to: payload.assigned_to } : prev,
        );
      }
    });

    // Cleanup: remove the listeners when the component unmounts
    return () => {
      console.log('[WS] API Test assigned updated, removing listeners...');
      socket.off('api-test-assigned-updated');
    };
  }, [testId]);

  // Initialize state when testDetails changes
  useEffect(() => {
    if (testDetails) {
      setNotes(testDetails.notes || '');
      setReviewed(!!testDetails.mark_as_reviewed);
      setDevJiraLink(testDetails.r_and_d_task || '');
      setSdetJiraLink(testDetails.sdet_task || '');
    }
  }, [testDetails]);

  // Set selectedUser when both testDetails and USERS are available
  useEffect(() => {
    if (testDetails && USERS.length > 0) {
      if (testDetails.assigned_to) {
        const user = USERS.find((u) => u.name === testDetails.assigned_to);
        setSelectedUser(user || null);
      } else {
        setSelectedUser(null);
      }
    }
  }, [testDetails, USERS]);

  // Close root cause dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        rootDropdownRef.current &&
        !rootDropdownRef.current.contains(event.target)
      ) {
        setRootDropdown(false);
      }
    };
    if (rootDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
      // Reset highlighted index when dropdown opens
      setRootHighlightedIndex(-1);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [rootDropdown]);

  // Close assign dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        assignDropdownRef.current &&
        !assignDropdownRef.current.contains(event.target)
      ) {
        setAssignDropdown(false);
      }
    };
    if (assignDropdown) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [assignDropdown]);

  // Find current user in assignable users list (needed for dropdown)
  const currentUserInList = currentUser
    ? USERS.find(
        (u) =>
          u.id === currentUser.username ||
          u.name ===
            `${currentUser.given_name || ''} ${currentUser.family_name || ''}`.trim(),
      )
    : null;

  // Auto-focus the search input when assign dropdown opens and highlight first match
  useEffect(() => {
    if (assignDropdown && assignSearchInputRef.current) {
      // Use setTimeout to ensure the input is rendered before focusing
      setTimeout(() => {
        assignSearchInputRef.current.focus();
      }, 0);

      // Find the first matching user and highlight it
      if (searchUser.trim() !== '') {
        const filteredUsers = USERS.filter(
          (u) =>
            u.name.toLowerCase().includes(searchUser.toLowerCase()) &&
            (!selectedUser || u.id !== selectedUser.id) &&
            (!currentUserInList || u.id !== currentUserInList.id),
        );
        // Set highlighted index to the first matching user
        // If current user matches search, highlight them (index 0), otherwise highlight first filtered user
        if (
          currentUserInList &&
          currentUserInList.name
            .toLowerCase()
            .includes(searchUser.toLowerCase())
        ) {
          setHighlightedIndex(0);
        } else {
          setHighlightedIndex(
            filteredUsers.length > 0
              ? currentUserInList
                ? 2
                : 1
              : currentUserInList
                ? 1
                : 0,
          );
        }
      } else {
        // If search is empty, highlight current user (if exists) or "Unassigned"
        setHighlightedIndex(currentUserInList ? 0 : 0);
      }
    }
  }, [assignDropdown, searchUser, selectedUser, currentUserInList, USERS]);

  // Add keyboard navigation for assign dropdown
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (!assignDropdown) return;

      // Calculate filteredUsers inside the effect to avoid dependency issues
      const currentFilteredUsers = USERS.filter(
        (u) =>
          u.name.toLowerCase().includes(searchUser.toLowerCase()) &&
          (!selectedUser || u.id !== selectedUser.id) &&
          (!currentUserInList || u.id !== currentUserInList.id),
      );

      // Build options array: currentUser (if exists), null (Unassigned), then filtered users
      const allOptions = [];
      if (currentUserInList) {
        allOptions.push(currentUserInList);
      }
      allOptions.push(null); // null for "Unassigned" option
      allOptions.push(...currentFilteredUsers);

      const maxIndex = allOptions.length - 1;

      switch (event.key) {
        case 'ArrowDown':
          event.preventDefault();
          setHighlightedIndex((prev) => {
            const newIndex = prev < maxIndex ? prev + 1 : prev;
            // Scroll to the highlighted item after state update
            setTimeout(
              () => scrollToHighlightedItem(assignDropdownListRef, newIndex),
              0,
            );
            return newIndex;
          });
          break;
        case 'ArrowUp':
          event.preventDefault();
          setHighlightedIndex((prev) => {
            const newIndex = prev > 0 ? prev - 1 : prev;
            // Scroll to the highlighted item after state update
            setTimeout(
              () => scrollToHighlightedItem(assignDropdownListRef, newIndex),
              0,
            );
            return newIndex;
          });
          break;
        case 'Enter':
          event.preventDefault();
          if (highlightedIndex >= 0 && highlightedIndex <= maxIndex) {
            handleAssignUser(allOptions[highlightedIndex]);
          }
          break;
        case 'Escape':
          event.preventDefault();
          setAssignDropdown(false);
          break;
        default:
          break;
      }
    };

    if (assignDropdown) {
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [
    assignDropdown,
    highlightedIndex,
    searchUser,
    selectedUser,
    currentUserInList,
    USERS,
  ]);

  // Add keyboard navigation for root cause dropdown
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (!rootDropdown) return;

      const allRootOptions = [null, ...ROOT_CAUSES]; // null for "Unassigned" option
      const maxIndex = allRootOptions.length - 1;

      switch (event.key) {
        case 'ArrowDown':
          event.preventDefault();
          setRootHighlightedIndex((prev) => {
            const newIndex = prev < maxIndex ? prev + 1 : prev;
            // Scroll to the highlighted item after state update
            setTimeout(
              () => scrollToHighlightedItem(rootDropdownListRef, newIndex),
              0,
            );
            return newIndex;
          });
          break;
        case 'ArrowUp':
          event.preventDefault();
          setRootHighlightedIndex((prev) => {
            const newIndex = prev > 0 ? prev - 1 : prev;
            // Scroll to the highlighted item after state update
            setTimeout(
              () => scrollToHighlightedItem(rootDropdownListRef, newIndex),
              0,
            );
            return newIndex;
          });
          break;
        case 'Enter':
          event.preventDefault();
          if (rootHighlightedIndex >= 0 && rootHighlightedIndex <= maxIndex) {
            handleUpdateRootCause(allRootOptions[rootHighlightedIndex]);
          }
          break;
        case 'Escape':
          event.preventDefault();
          setRootDropdown(false);
          break;
        default:
          break;
      }
    };

    if (rootDropdown) {
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [rootDropdown, rootHighlightedIndex]);

  // ========== Handlers ==========
  const showSectionError = (setter, message) => {
    setter(message);
    setTimeout(() => setter(''), 5000);
  };

  // Save notes handler
  const handleSaveNotes = async () => {
    setNotesError('');
    if (testDetails?.mark_as_reviewed && notes.trim() === '') {
      showSectionError(
        setNotesError,
        'Cannot remove notes while this test is marked as reviewed. Mark it as not reviewed to remove notes.',
      );
      return;
    }
    try {
      const res = await authenticatedFetch(
        `${config.endpoints.updateAPITestNotes}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ testId, notes }),
        },
      );
      if (!res.ok) throw new Error('Failed to save notes');
      setTestDetails((prev) => {
        if (!prev) return prev;
        return { ...prev, notes };
      });
      setNotesEditing(false);
      setNotesSuccessMsg('Notes saved successfully!');
      setTimeout(() => setNotesSuccessMsg(''), 2000);
    } catch (err) {
      alert('Error saving notes: ' + err.message);
    }
  };

  // Cancel notes editing handler
  const handleCancelNotes = () => {
    setNotes(testDetails.notes || '');
    setNotesEditing(false);
  };

  // Clear notes handler
  const handleClearNotes = async () => {
    setNotesError('');
    if (testDetails?.mark_as_reviewed) {
      showSectionError(
        setNotesError,
        'Cannot remove notes while this test is marked as reviewed. Mark it as not reviewed to remove notes.',
      );
      return;
    }
    setNotes('');
    try {
      const res = await authenticatedFetch(
        `${config.endpoints.updateAPITestNotes}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ testId, notes: '' }),
        },
      );
      if (!res.ok) throw new Error('Failed to clear notes');
      setTestDetails((prev) => ({ ...prev, notes: '' }));
      setNotesSuccessMsg('Notes cleared successfully!');
      setTimeout(() => setNotesSuccessMsg(''), 2000);
    } catch (err) {
      alert('Error clearing notes: ' + err.message);
    }
  };

  // Save DEV Jira link
  const handleSaveDevJira = async () => {
    // Check for empty string first
    if (devJiraLink.trim() === '') {
      setDevJiraError(true);
      // Clear error after 3 seconds
      setTimeout(() => setDevJiraError(false), 3000);
      return;
    }
    // Then check for valid format
    if (!isDevJiraValid) {
      setDevJiraError(true);
      // Clear error after 3 seconds
      setTimeout(() => setDevJiraError(false), 3000);
      return;
    }
    try {
      const res = await authenticatedFetch(
        `${config.endpoints.updateAPITestRandDTask}/${testId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ r_and_d_task: devJiraLink || null }),
        },
      );
      if (!res.ok) throw new Error('Failed to save DEV Jira link');
      setTestDetails((prev) => ({ ...prev, r_and_d_task: devJiraLink }));
      setDevJiraEditing(false);
      setDevJiraError(false);
      setDevJiraSuccessMsg('DEV Jira link saved successfully!');
      setTimeout(() => setDevJiraSuccessMsg(''), 2000);
    } catch (err) {
      alert('Error saving DEV Jira link: ' + err.message);
    }
  };

  // Remove DEV Jira link
  const handleRemoveDevJira = async () => {
    setDevJiraLockError('');
    if (testDetails?.mark_as_reviewed) {
      showSectionError(
        setDevJiraLockError,
        'Cannot remove Jira tickets while this test is marked as reviewed. Mark it as not reviewed to remove them.',
      );
      return;
    }
    try {
      const res = await authenticatedFetch(
        `${config.endpoints.updateAPITestRandDTask}/${testId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ r_and_d_task: null }),
        },
      );
      if (!res.ok) throw new Error('Failed to remove DEV Jira link');
      setTestDetails((prev) => ({ ...prev, r_and_d_task: null }));
      setDevJiraLink('');
      setDevJiraError(false);
      setDevJiraSuccessMsg('DEV Jira link removed successfully!');
      setTimeout(() => setDevJiraSuccessMsg(''), 2000);
    } catch (err) {
      alert('Error removing DEV Jira link: ' + err.message);
    }
  };

  // Save SDET Jira link
  const handleSaveSdetJira = async () => {
    // Check for empty string first
    if (sdetJiraLink.trim() === '') {
      setSdetJiraError(true);
      // Clear error after 3 seconds
      setTimeout(() => setSdetJiraError(false), 3000);
      return;
    }
    // Then check for valid format
    if (!isSdetJiraValid) {
      setSdetJiraError(true);
      // Clear error after 3 seconds
      setTimeout(() => setSdetJiraError(false), 3000);
      return;
    }
    try {
      const res = await authenticatedFetch(
        `${config.endpoints.updateAPITestSdetTask}/${testId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sdet_task: sdetJiraLink || null }),
        },
      );
      if (!res.ok) throw new Error('Failed to save SDET Jira link');
      setTestDetails((prev) => ({ ...prev, sdet_task: sdetJiraLink }));
      setSdetJiraEditing(false);
      setSdetJiraError(false);
      setSdetJiraSuccessMsg('SDET Jira link saved successfully!');
      setTimeout(() => setSdetJiraSuccessMsg(''), 2000);
    } catch (err) {
      alert('Error saving SDET Jira link: ' + err.message);
    }
  };

  // Remove SDET Jira link
  const handleRemoveSdetJira = async () => {
    setSdetJiraLockError('');
    if (testDetails?.mark_as_reviewed) {
      showSectionError(
        setSdetJiraLockError,
        'Cannot remove Jira tickets while this test is marked as reviewed. Mark it as not reviewed to remove them.',
      );
      return;
    }
    try {
      const res = await authenticatedFetch(
        `${config.endpoints.updateAPITestSdetTask}/${testId}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sdet_task: null }),
        },
      );
      if (!res.ok) throw new Error('Failed to remove SDET Jira link');
      setTestDetails((prev) => ({ ...prev, sdet_task: null }));
      setSdetJiraLink('');
      setSdetJiraSuccessMsg('SDET Jira link removed successfully!');
      setTimeout(() => setSdetJiraSuccessMsg(''), 2000);
    } catch (err) {
      alert('Error removing SDET Jira link: ' + err.message);
    }
  };

  // Filter users for dropdown
  // Filter users, excluding selected user and current user (to avoid duplication)
  const filteredUsers = USERS.filter(
    (u) =>
      u.name.toLowerCase().includes(searchUser.toLowerCase()) &&
      (!selectedUser || u.id !== selectedUser.id) &&
      (!currentUserInList || u.id !== currentUserInList.id),
  );

  const handleAssignUser = async (user) => {
    setAssignError('');
    if (!user && testDetails?.mark_as_reviewed) {
      setAssignDropdown(false);
      showSectionError(
        setAssignError,
        'Cannot unassign while this test is marked as reviewed. Mark it as not reviewed to unassign.',
      );
      return;
    }
    const assignedTo = user ? user.name : null;
    setSelectedUser(user);
    setAssignDropdown(false);
    try {
      const res = await authenticatedFetch(
        `${config.endpoints.updateAPITestAssignedTo}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ testId: testId, assigned_to: assignedTo }),
        },
      );
      if (!res.ok) throw new Error('Failed to update assigned user');
      setTestDetails((prev) => ({ ...prev, assigned_to: assignedTo }));
    } catch (err) {
      alert('Error assigning user: ' + err.message);
    }
  };

  // Handler for updating root cause
  const handleUpdateRootCause = async (selectedRootCause) => {
    setRootDropdown(false);

    // Clear any previous error messages
    setRootCauseError('');

    // Validation: Don't allow setting root cause to null/Unassigned if test is marked as reviewed
    if (!selectedRootCause && testDetails.mark_as_reviewed) {
      setRootCauseError(
        'Cannot set root cause to Unassigned when test is marked as reviewed.',
      );
      // Clear the error message after 5 seconds
      setTimeout(() => setRootCauseError(''), 5000);
      return;
    }

    try {
      const res = await authenticatedFetch(
        `${config.endpoints.updateAPITestRootCause}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            testId: testId,
            rootCause: selectedRootCause,
          }),
        },
      );
      if (!res.ok) throw new Error('Failed to update root cause');
      setTestDetails((prev) => ({ ...prev, root_cause: selectedRootCause }));
    } catch (err) {
      setRootCauseError(`Error updating root cause: ${err.message}`);
      // Clear the error message after 5 seconds
      setTimeout(() => setRootCauseError(''), 5000);
    }
  };

  // Handler for toggling reviewed checkbox and saving to backend
  const handleToggleReviewed = async () => {
    const newReviewedState = !reviewed;

    // Clear any previous error messages
    setReviewError('');

    // Validation: Require assignee, root cause, and either notes or a Jira ticket when marking as reviewed
    const hasRootCause =
      !!testDetails.root_cause && testDetails.root_cause !== 'Unassigned';
    const hasAssignee =
      !!testDetails.assigned_to && testDetails.assigned_to.trim().length > 0;
    const hasNotes = !!testDetails.notes && testDetails.notes.trim().length > 0;
    const hasJira =
      (testDetails.r_and_d_task &&
        testDetails.r_and_d_task.trim().length > 0) ||
      (testDetails.sdet_task && testDetails.sdet_task.trim().length > 0);
    const hasNotesOrJira = hasNotes || hasJira;

    if (
      newReviewedState &&
      (!hasAssignee || !hasRootCause || !hasNotesOrJira)
    ) {
      const missing = [];
      if (!hasAssignee) missing.push('an assignee');
      if (!hasRootCause) missing.push('a root cause');
      if (!hasNotesOrJira) missing.push('either notes or a Jira ticket');

      const message =
        missing.length === 1
          ? `Please add ${missing[0]} before marking this test as reviewed.`
          : `Please add ${missing.slice(0, -1).join(', ')} and ${missing[missing.length - 1]} before marking this test as reviewed.`;

      setReviewError(message);
      // Clear the error message after 5 seconds
      setTimeout(() => setReviewError(''), 5000);
      return;
    }

    setReviewed(newReviewedState);
    try {
      const res = await authenticatedFetch(
        `${config.endpoints.updateAPITestMarkAsReviewed}/${testId}`,
        {
          method: 'PATCH',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ mark_as_reviewed: newReviewedState }),
        },
      );
      if (!res.ok) throw new Error('Failed to update review status');
      setTestDetails((prev) => ({
        ...prev,
        mark_as_reviewed: newReviewedState,
      }));

      // Navigate back to the list if marked as reviewed
      if (newReviewedState) {
        navigateBackToList();
      }
    } catch (err) {
      setReviewError(`Error: ${err.message}`);
      // Clear the error message after 5 seconds
      setTimeout(() => setReviewError(''), 5000);
      // Revert the state if the API call failed
      setReviewed(!newReviewedState);
    }
  };

  // Function to navigate back to the API failing tests list
  const navigateBackToList = () => {
    const destination = batchTime
      ? `/api-failing-tests?batchTime=${encodeURIComponent(batchTime)}`
      : '/api-failing-tests';
    navigate(destination);
  };

  // Copy formatted failure details for SDET task (API run)
  const handleCopyTestFailureDetailsForSDET = async () => {
    if (!testDetails) return;
    try {
      const detailsText = getApiSdetCopyText(testDetails, displayTimeZone);
      await navigator.clipboard.writeText(detailsText);
      setDetailsCopiedForSDET(true);
      setTimeout(() => setDetailsCopiedForSDET(false), 1000);
    } catch (err) {
      console.error('Failed to copy details for SDET:', err);
    }
  };

  // Copy formatted failure details for R&D task (API run)
  const handleCopyTestFailureDetailsForRAndD = async () => {
    if (!testDetails) return;
    try {
      const detailsText = getApiRandDCopyText(testDetails, displayTimeZone);
      await navigator.clipboard.writeText(detailsText);
      setDetailsCopiedForRAndD(true);
      setTimeout(() => setDetailsCopiedForRAndD(false), 1000);
    } catch (err) {
      console.error('Failed to copy details for R&D:', err);
    }
  };

  // ========== Render ==========
  if (loading) {
    return (
      <div className='loading-container'>
        <div className='loading-banner'>Loading API test details...</div>
      </div>
    );
  }
  if (!testDetails && !error) return <p>No details found.</p>;

  return (
    <div className='test-details-layout'>
      <div className='test-details-main'>
        {error ? (
          <div className='error-message-box'>
            <span className='error-icon' role='img' aria-label='Error'>
              ⚠️
            </span>
            <div className='error-content'>
              <div className='error-title'>
                Oops! Something went wrong while loading API test details.
              </div>
              <div className='error-details'>
                {error ||
                  'Please try again or contact support if the problem persists.'}
              </div>
              <button
                className='retry-button'
                onClick={() => window.location.reload()}
              >
                Retry
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className='test-details-meta-row'>
              <div>
                <span className='meta-label'>Type of Run</span>
                <span className='meta-value'>
                  {testDetails.type_of_run || 'None'}
                </span>
              </div>
              <div>
                <span className='meta-label'>Date</span>
                <span className='meta-value'>
                  {testRunDisplay.date === 'N/A' ? '' : testRunDisplay.date}
                </span>
              </div>
              <div>
                <span className='meta-label'>Test Run Time</span>
                <span className='meta-value'>
                  {testRunDisplay.time === 'N/A'
                    ? ''
                    : `${testRunDisplay.time} ${testRunDisplay.zoneLabel}`}
                </span>
              </div>
              <div>
                <span className='meta-label'>Environment</span>
                <span className='meta-value'>{testDetails.environment}</span>
              </div>
            </div>
            <div className='test-details-title'>
              <div className='callout test-title-modern'>
                <div className='media-object'>
                  <div className='media-object-section main-section'>
                    <h6 className='title-label'>API Test Name</h6>
                    <div className='test-name-display'>
                      <h4 className='test-name'>{testDetails.test_name}</h4>
                      <button
                        className='button tiny secondary copy-name-btn'
                        onClick={() =>
                          navigator.clipboard.writeText(testDetails.test_name)
                        }
                        title='Copy test name to clipboard'
                      >
                        <svg
                          width='14'
                          height='14'
                          viewBox='0 0 24 24'
                          fill='none'
                          stroke='currentColor'
                          strokeWidth='2'
                          strokeLinecap='round'
                          strokeLinejoin='round'
                        >
                          <path d='M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71'></path>
                          <path d='M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71'></path>
                        </svg>
                      </button>
                      <button
                        className='button tiny secondary action-btn'
                        onClick={handleCopyTestFailureDetailsForSDET}
                        title='Copy failure details for SDET task'
                      >
                        <svg
                          width='14'
                          height='14'
                          viewBox='0 0 24 24'
                          fill='none'
                          stroke='currentColor'
                          strokeWidth='2'
                          strokeLinecap='round'
                          strokeLinejoin='round'
                        >
                          <rect
                            x='9'
                            y='9'
                            width='13'
                            height='13'
                            rx='2'
                            ry='2'
                          ></rect>
                          <path d='M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'></path>
                        </svg>
                        <span style={{ marginLeft: '4px' }}>SDET</span>
                        {detailsCopiedForSDET && (
                          <span className='copy-feedback'>Copied!</span>
                        )}
                      </button>
                      <button
                        className='button tiny secondary action-btn'
                        onClick={handleCopyTestFailureDetailsForRAndD}
                        title='Copy failure details for R&D task'
                      >
                        <svg
                          width='14'
                          height='14'
                          viewBox='0 0 24 24'
                          fill='none'
                          stroke='currentColor'
                          strokeWidth='2'
                          strokeLinecap='round'
                          strokeLinejoin='round'
                        >
                          <rect
                            x='9'
                            y='9'
                            width='13'
                            height='13'
                            rx='2'
                            ry='2'
                          ></rect>
                          <path d='M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1'></path>
                        </svg>
                        <span style={{ marginLeft: '4px' }}>R&D</span>
                        {detailsCopiedForRAndD && (
                          <span className='copy-feedback'>Copied!</span>
                        )}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div className='test-details-scroll-section'>
              <div className='test-details-list'>
                <div className='failure-row'>
                  <div className='failure-row-left'>
                    {/* API Failure Details Card */}
                    <div className='callout primary'>
                      <div className='grid-x grid-margin-x'>
                        <div className='cell small-12 medium-6'>
                          <h5>Failure Message</h5>
                          <p className='lead'>
                            {testDetails.failure_message || 'None'}
                          </p>
                        </div>
                        <div className='cell small-12 medium-6'>
                          <div className='failure-url-cell'>
                            <h5>API Endpoint</h5>
                            <div className='input-group'>
                              <input
                                className='input-group-field'
                                type='text'
                                value={testDetails.endpoint || 'None'}
                                readOnly
                              />
                              <div className='input-group-button'>
                                <button
                                  className='button secondary'
                                  onClick={handleCopyEndpoint}
                                  title='Copy endpoint'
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
                                    <path d='M9 17H7A5 5 0 0 1 7 7h2'></path>
                                    <path d='M15 7h2a5 5 0 1 1 0 10h-2'></path>
                                    <line x1='8' y1='12' x2='16' y2='12'></line>
                                  </svg>
                                </button>
                              </div>
                              {endpointCopied && (
                                <span className='input-group-field-message'>
                                  Copied!
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className='cell small-12'>
                          <h5>Request Payload</h5>
                          <pre className='code-block'>
                            {testDetails.request_payload || 'None'}
                          </pre>
                        </div>
                        <div className='cell small-12'>
                          <h5>Response Body</h5>
                          <pre className='code-block'>
                            {testDetails.response_body || 'None'}
                          </pre>
                        </div>
                      </div>
                    </div>

                    {/* API Test Identification Card */}
                    <div className='callout organization-card'>
                      <h5>API Test Identification</h5>
                      <div className='grid-x grid-margin-x'>
                        <div className='cell small-12 medium-6'>
                          <div className='stat'>
                            <h6>Duration</h6>
                            <div className='stat-number'>
                              {testDetails.duration}ms
                            </div>
                          </div>
                        </div>
                        <div className='cell small-12 medium-6'>
                          <div className='stat'>
                            <h6>Test File</h6>
                            <div className='stat-number breakword'>
                              {testDetails.test_file_name || 'None'}
                            </div>
                          </div>
                        </div>
                        <div className='cell small-12 medium-6'>
                          <div className='stat'>
                            <h6>Response Status Code</h6>
                            <div className='stat-number'>
                              <span
                                className={`label ${testDetails.response_status_code >= 200 && testDetails.response_status_code < 300 ? 'success' : 'alert'}`}
                              >
                                {testDetails.response_status_code || 'None'}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Test Organization Card */}
                    <div className='callout organization-card'>
                      <h5>Test Organization</h5>
                      <div className='grid-x grid-margin-x'>
                        <div className='cell small-12 medium-6'>
                          <div className='stat'>
                            <h6>Test Suite</h6>
                            <div className='stat-number'>
                              {testDetails.suite || 'None'}
                            </div>
                          </div>
                        </div>
                        <div className='cell small-12 medium-6'>
                          <div className='stat'>
                            <h6>Test Component</h6>
                            <div className='stat-number'>
                              {testDetails.component || 'None'}
                            </div>
                          </div>
                        </div>
                        <div className='cell small-12 medium-6'>
                          <div className='stat'>
                            <h6>Test Product</h6>
                            <div className='stat-number'>
                              {testDetails.product || 'None'}
                            </div>
                          </div>
                        </div>
                        <div className='cell small-12 medium-6'>
                          <div className='stat'>
                            <h6>Test Level</h6>
                            <div className='stat-number'>
                              {testDetails.test_level || 'None'}
                            </div>
                          </div>
                        </div>
                        <div className='cell small-12'>
                          <div className='stat'>
                            <h6>Test Description</h6>
                            <div className='stat-number'>
                              {testDetails.test_description || 'None'}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                  <div className='failure-actions'>
                    {/* Assign User */}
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
                                    canEdit
                                      ? () => setAssignDropdown((v) => !v)
                                      : undefined
                                  }
                                  style={{
                                    cursor: canEdit ? 'pointer' : 'not-allowed',
                                    opacity: canEdit ? 1 : 0.6,
                                  }}
                                >
                                  <div className='dropdown-selected jira-link-modern'>
                                    {selectedUser ? (
                                      <div className='user-row'>
                                        <AssignableUserAvatar
                                          user={selectedUser}
                                          size={32}
                                        />
                                        <span className='jira-text'>
                                          {selectedUser.name}
                                        </span>
                                      </div>
                                    ) : (
                                      <span className='jira-text'>
                                        Select user
                                      </span>
                                    )}
                                    {canEdit && (
                                      <span className='dropdown-arrow jira-external'>
                                        ▼
                                      </span>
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
                                            onChange={(e) =>
                                              setSearchUser(e.target.value)
                                            }
                                            onKeyDown={(e) => {
                                              if (e.key === 'Enter') {
                                                e.preventDefault();
                                                // Use the currently highlighted item
                                                if (highlightedIndex >= 0) {
                                                  const filteredUsers =
                                                    USERS.filter(
                                                      (u) =>
                                                        u.name
                                                          .toLowerCase()
                                                          .includes(
                                                            searchUser.toLowerCase(),
                                                          ) &&
                                                        (!selectedUser ||
                                                          u.id !==
                                                            selectedUser.id) &&
                                                        (!currentUserInList ||
                                                          u.id !==
                                                            currentUserInList.id),
                                                    );
                                                  // Build options array: currentUser (if exists), null (Unassigned), then filtered users
                                                  const allOptions = [];
                                                  if (currentUserInList) {
                                                    allOptions.push(
                                                      currentUserInList,
                                                    );
                                                  }
                                                  allOptions.push(null);
                                                  allOptions.push(
                                                    ...filteredUsers,
                                                  );

                                                  if (
                                                    highlightedIndex <
                                                    allOptions.length
                                                  ) {
                                                    handleAssignUser(
                                                      allOptions[
                                                        highlightedIndex
                                                      ],
                                                    );
                                                  }
                                                } else if (
                                                  searchUser.trim() === ''
                                                ) {
                                                  // If search is empty, assign to current user if exists, otherwise unassigned
                                                  if (currentUserInList) {
                                                    handleAssignUser(
                                                      currentUserInList,
                                                    );
                                                  } else {
                                                    handleAssignUser(null);
                                                  }
                                                }
                                              }
                                            }}
                                          />
                                          {currentUserInList && (
                                            <div
                                              key='assign-to-me'
                                              className={`dropdown-item ${highlightedIndex === 0 ? 'highlighted' : ''}`}
                                              onClick={() =>
                                                handleAssignUser(
                                                  currentUserInList,
                                                )
                                              }
                                              onMouseEnter={() =>
                                                setHighlightedIndex(0)
                                              }
                                            >
                                              <div className='user-row'>
                                                <AssignableUserAvatar
                                                  user={currentUserInList}
                                                  size={32}
                                                />
                                                <span>
                                                  {currentUserInList.name}{' '}
                                                  (Assign to me)
                                                </span>
                                              </div>
                                            </div>
                                          )}
                                          <div
                                            key='unassigned'
                                            className={`dropdown-item ${highlightedIndex === (currentUserInList ? 1 : 0) ? 'highlighted' : ''}`}
                                            onClick={() =>
                                              handleAssignUser(null)
                                            }
                                            onMouseEnter={() =>
                                              setHighlightedIndex(
                                                currentUserInList ? 1 : 0,
                                              )
                                            }
                                          >
                                            Unassigned
                                          </div>
                                          {filteredUsers.map((user, index) => (
                                            <div
                                              key={user.id}
                                              className={`dropdown-item ${highlightedIndex === index + (currentUserInList ? 2 : 1) ? 'highlighted' : ''}`}
                                              onClick={() =>
                                                handleAssignUser(user)
                                              }
                                              onMouseEnter={() =>
                                                setHighlightedIndex(
                                                  index +
                                                    (currentUserInList ? 2 : 1),
                                                )
                                              }
                                            >
                                              <div className='user-row'>
                                                <AssignableUserAvatar
                                                  user={user}
                                                  size={32}
                                                />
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
                              {assignError && (
                                <div className='form-error'>{assignError}</div>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Root Cause */}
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
                                    canEdit
                                      ? () => setRootDropdown((v) => !v)
                                      : undefined
                                  }
                                  style={{
                                    cursor: canEdit ? 'pointer' : 'not-allowed',
                                    opacity: canEdit ? 1 : 0.6,
                                  }}
                                >
                                  <div className='dropdown-selected jira-link-modern'>
                                    <span className='jira-text'>
                                      {testDetails.root_cause ||
                                        'Select root cause'}
                                    </span>
                                    {canEdit && (
                                      <span className='dropdown-arrow jira-external'>
                                        ▼
                                      </span>
                                    )}
                                  </div>
                                  {rootDropdown && canEdit && (
                                    <div
                                      ref={rootDropdownListRef}
                                      className='dropdown-list'
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <div
                                        key='unassigned'
                                        className={`dropdown-item ${rootHighlightedIndex === 0 ? 'highlighted' : ''}`}
                                        onClick={() =>
                                          handleUpdateRootCause(null)
                                        }
                                        onMouseEnter={() =>
                                          setRootHighlightedIndex(0)
                                        }
                                      >
                                        Unassigned
                                      </div>
                                      {ROOT_CAUSES.map((cause, index) => (
                                        <div
                                          key={cause}
                                          className={`dropdown-item ${rootHighlightedIndex === index + 1 ? 'highlighted' : ''}`}
                                          onClick={() =>
                                            handleUpdateRootCause(cause)
                                          }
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

                    {/* DEV Jira Link */}
                    <div className='sidebar-section'>
                      <div className='callout secondary dev-jira-modern no-border-left'>
                        <div className='media-object'>
                          <div className='media-object-section main-section'>
                            <h6 className='jira-title'>
                              DEV Jira Ticket
                              {testDetails?.r_and_d_task_status &&
                                ` - ${testDetails.r_and_d_task_status}`}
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
                                    aria-invalid={
                                      devJiraError && !isDevJiraValid
                                    }
                                    autoFocus
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleSaveDevJira();
                                      }
                                    }}
                                  />
                                  <div className='input-group-button'>
                                    <button
                                      onClick={handleSaveDevJira}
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
                                    {devJiraLink.trim() === ''
                                      ? 'Ticket URL cannot be empty'
                                      : 'Please enter a valid ticket URL'}
                                  </div>
                                )}
                              </>
                            ) : (
                              <div className='jira-display-inline'>
                                {testDetails.r_and_d_task ? (
                                  <div className='jira-link-row'>
                                    <a
                                      href={testDetails.r_and_d_task}
                                      target='_blank'
                                      rel='noopener noreferrer'
                                      className='jira-link-modern'
                                    >
                                      <span className='jira-text'>
                                        {testDetails.r_and_d_task.length > 40
                                          ? `${testDetails.r_and_d_task.substring(0, 40)}...`
                                          : testDetails.r_and_d_task}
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
                                          className='button tiny secondary'
                                          title='Edit'
                                        >
                                          ✏️
                                        </button>
                                        <button
                                          onClick={handleRemoveDevJira}
                                          className='button tiny alert'
                                          title='Remove'
                                        >
                                          🗑️
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div className='jira-empty-inline'>
                                    <span className='empty-text'>
                                      No ticket assigned
                                    </span>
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
                              <div className='form-error'>
                                {devJiraLockError}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* SDET Jira Link */}
                    <div className='sidebar-section'>
                      <div className='callout secondary dev-jira-modern no-border-left'>
                        <div className='media-object'>
                          <div className='media-object-section main-section'>
                            <h6 className='jira-title'>
                              SDET Jira Ticket
                              {testDetails?.sdet_task_status &&
                                ` - ${testDetails.sdet_task_status}`}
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
                                      if (sdetJiraError)
                                        setSdetJiraError(false);
                                    }}
                                    aria-invalid={
                                      sdetJiraError && !isSdetJiraValid
                                    }
                                    autoFocus
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter') {
                                        e.preventDefault();
                                        handleSaveSdetJira();
                                      }
                                    }}
                                  />
                                  <div className='input-group-button'>
                                    <button
                                      onClick={handleSaveSdetJira}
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
                                    {sdetJiraLink.trim() === ''
                                      ? 'Ticket URL cannot be empty'
                                      : 'Please enter a valid SDET ticket URL'}
                                  </div>
                                )}
                              </>
                            ) : (
                              <div className='jira-display-inline'>
                                {testDetails.sdet_task ? (
                                  <div className='jira-link-row'>
                                    <a
                                      href={testDetails.sdet_task}
                                      target='_blank'
                                      rel='noopener noreferrer'
                                      className='jira-link-modern'
                                    >
                                      <span className='jira-text'>
                                        {testDetails.sdet_task.length > 40
                                          ? `${testDetails.sdet_task.substring(0, 40)}...`
                                          : testDetails.sdet_task}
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
                                          className='button tiny secondary'
                                          title='Edit'
                                        >
                                          ✏️
                                        </button>
                                        <button
                                          onClick={handleRemoveSdetJira}
                                          className='button tiny alert'
                                          title='Remove'
                                        >
                                          🗑️
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                ) : (
                                  <div className='jira-empty-inline'>
                                    <span className='empty-text'>
                                      No ticket assigned
                                    </span>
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
                              <div className='form-error'>
                                {sdetJiraLockError}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Notes Section */}
                    <div className='sidebar-section'>
                      <div className='callout secondary dev-jira-modern no-border-left'>
                        <div className='media-object'>
                          <div className='media-object-section main-section'>
                            <h6 className='jira-title'>Notes</h6>
                            {notesSuccessMsg && (
                              <div className='test-notes-success-msg'>
                                {notesSuccessMsg}
                              </div>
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
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.shiftKey) {
                                      e.preventDefault();
                                      handleSaveNotes();
                                    }
                                  }}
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
                                          .map((part, index) => {
                                            if (
                                              /^https?:\/\/[^\s]+$/.test(part)
                                            ) {
                                              return (
                                                <a
                                                  key={index}
                                                  href={part}
                                                  target='_blank'
                                                  rel='noopener noreferrer'
                                                >
                                                  {part}
                                                </a>
                                              );
                                            }
                                            return (
                                              <span key={index}>{part}</span>
                                            );
                                          })}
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
                                    <span className='empty-text'>
                                      No notes added
                                    </span>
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
                            {notesError && (
                              <div className='form-error'>{notesError}</div>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Reviewed Status */}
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
                                      id='reviewed-switch'
                                      type='checkbox'
                                      checked={reviewed}
                                      onChange={handleToggleReviewed}
                                    />
                                    <label
                                      className='switch-paddle'
                                      htmlFor='reviewed-switch'
                                    >
                                      <span className='show-for-sr'>
                                        Mark As Reviewed
                                      </span>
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
                                <span
                                  className={`label ${reviewed ? 'success' : 'warning'}`}
                                >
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
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

// ===================== Export =====================
export default APITestDetails;
