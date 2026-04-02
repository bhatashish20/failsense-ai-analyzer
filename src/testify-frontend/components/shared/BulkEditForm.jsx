import React, { useEffect, useRef, useState } from 'react';
import ROOT_CAUSES from '../../../data/root-causes';
import '../../styles/shared/bulk-edit-form.css';
import { useAuth } from '../../context/AuthContext';
import AssignableUserAvatar from '../../features/profile-avatar/AssignableUserAvatar';
import { useAssignableUsers } from '../../hooks/useAssignableUsers';

const BulkEditForm = ({ onSave, onCancel, selectedCount = 0 }) => {
  const { users: USERS, loading: usersLoading } = useAssignableUsers();
  const { user: currentUser } = useAuth();

  const [formData, setFormData] = useState({
    assigned_to: 'no-change',
    reviewed: 'no-change', // String with options: 'no-change', 'reviewed', 'not-reviewed'
    root_cause: 'no-change',
    devJiraTicket: 'no-change',
    sdetJiraTicket: 'no-change',
    notes: 'no-change',
  });

  // Edit states for text inputs
  const [fieldStates, setFieldStates] = useState({
    devJiraTicket: {
      isEditing: false,
      isDeleting: false,
      placeholder: 'No Change',
    },
    sdetJiraTicket: {
      isEditing: false,
      isDeleting: false,
      placeholder: 'No Change',
    },
    notes: { isEditing: false, isDeleting: false, placeholder: 'No Change' },
  });

  // Dropdown states
  const [assignDropdown, setAssignDropdown] = useState(false);
  const [rootDropdown, setRootDropdown] = useState(false);
  const [searchUser, setSearchUser] = useState('');
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [rootHighlightedIndex, setRootHighlightedIndex] = useState(-1);
  const [devJiraError, setDevJiraError] = useState(false);
  const [sdetJiraError, setSdetJiraError] = useState(false);
  const assignDropdownRef = useRef(null);
  const assignCloseTimeoutRef = useRef(null);
  const rootDropdownRef = useRef(null);
  const rootCloseTimeoutRef = useRef(null);
  const assignSearchInputRef = useRef(null);
  const assignDropdownListRef = useRef(null);
  const rootDropdownListRef = useRef(null);
  const devJiraInputRef = useRef(null);
  const sdetJiraInputRef = useRef(null);
  const notesTextareaRef = useRef(null);

  // ========== Validation ==========
  const DEV_TICKET_REGEX =
    /^https:\/\/entrata\.atlassian\.net\/browse\/(?!SDET-)[A-Z]{2,12}-\d+\/?$/;
  const SDET_TICKET_REGEX =
    /^https:\/\/entrata\.atlassian\.net\/browse\/SDET-\d+\/?$/;
  const isDevJiraValid =
    formData.devJiraTicket === 'no-change' ||
    formData.devJiraTicket === '' ||
    DEV_TICKET_REGEX.test(formData.devJiraTicket.trim());
  const isSdetJiraValid =
    formData.sdetJiraTicket === 'no-change' ||
    formData.sdetJiraTicket === '' ||
    SDET_TICKET_REGEX.test(formData.sdetJiraTicket.trim());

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

  // Close dropdowns when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (
        assignDropdownRef.current &&
        !assignDropdownRef.current.contains(event.target)
      ) {
        setAssignDropdown(false);
      }
      if (
        rootDropdownRef.current &&
        !rootDropdownRef.current.contains(event.target)
      ) {
        setRootDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Clean up dropdown close timeouts on unmount
  useEffect(() => {
    return () => {
      if (assignCloseTimeoutRef.current) {
        clearTimeout(assignCloseTimeoutRef.current);
      }
      if (rootCloseTimeoutRef.current) {
        clearTimeout(rootCloseTimeoutRef.current);
      }
    };
  }, []);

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
        const filteredUsers = USERS.filter((u) => {
          const selectedUser =
            formData.assigned_to && formData.assigned_to !== 'no-change'
              ? USERS.find((user) => user.name === formData.assigned_to)
              : null;
          return (
            u.name.toLowerCase().includes(searchUser.toLowerCase()) &&
            (!selectedUser || u.id !== selectedUser.id) &&
            (!currentUserInList || u.id !== currentUserInList.id)
          );
        });
        // Set highlighted index based on what matches
        if (
          currentUserInList &&
          currentUserInList.name
            .toLowerCase()
            .includes(searchUser.toLowerCase())
        ) {
          setHighlightedIndex(0); // Current user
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
        // If search is empty, highlight current user (if exists) or "No Change"
        setHighlightedIndex(currentUserInList ? 0 : 0);
      }
    }
  }, [
    assignDropdown,
    searchUser,
    formData.assigned_to,
    currentUserInList,
    USERS,
  ]);

  // Add keyboard navigation for assign dropdown
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (!assignDropdown) return;

      // Calculate filteredUsers inside the effect to avoid dependency issues
      const currentFilteredUsers = USERS.filter((u) => {
        const selectedUser =
          formData.assigned_to && formData.assigned_to !== 'no-change'
            ? USERS.find((user) => user.name === formData.assigned_to)
            : null;
        return (
          u.name.toLowerCase().includes(searchUser.toLowerCase()) &&
          (!selectedUser || u.id !== selectedUser.id) &&
          (!currentUserInList || u.id !== currentUserInList.id)
        );
      });

      // Build options array: currentUser (if exists), 'no-change', 'Unassigned', then filtered users
      const allOptions = [];
      if (currentUserInList) {
        allOptions.push(currentUserInList);
      }
      allOptions.push('no-change');
      allOptions.push('Unassigned');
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
            const selectedOption = allOptions[highlightedIndex];
            if (selectedOption === 'no-change') {
              handleAssignUser('no-change');
            } else if (selectedOption === 'Unassigned') {
              handleAssignUser('Unassigned');
            } else if (
              selectedOption &&
              typeof selectedOption === 'object' &&
              selectedOption.name
            ) {
              // It's a user object
              handleAssignUser(selectedOption);
            }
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
    formData.assigned_to,
    currentUserInList,
    USERS,
  ]);

  // Add keyboard navigation for root cause dropdown
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (!rootDropdown) return;

      const allRootOptions = ['no-change', 'Unassigned', ...ROOT_CAUSES];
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
            const selectedOption = allRootOptions[rootHighlightedIndex];
            handleRootCause(selectedOption);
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

  // Auto-focus text inputs when editing is enabled
  useEffect(() => {
    if (fieldStates.devJiraTicket.isEditing && devJiraInputRef.current) {
      setTimeout(() => {
        devJiraInputRef.current.focus();
      }, 0);
    }
  }, [fieldStates.devJiraTicket.isEditing]);

  useEffect(() => {
    if (fieldStates.sdetJiraTicket.isEditing && sdetJiraInputRef.current) {
      setTimeout(() => {
        sdetJiraInputRef.current.focus();
      }, 0);
    }
  }, [fieldStates.sdetJiraTicket.isEditing]);

  useEffect(() => {
    if (fieldStates.notes.isEditing && notesTextareaRef.current) {
      setTimeout(() => {
        notesTextareaRef.current.focus();
      }, 0);
    }
  }, [fieldStates.notes.isEditing]);

  // Filter users for dropdown
  // Filter users, excluding selected user and current user (to avoid duplication)
  const filteredUsers = USERS.filter((u) => {
    const selectedUser =
      formData.assigned_to && formData.assigned_to !== 'no-change'
        ? USERS.find((user) => user.name === formData.assigned_to)
        : null;
    return (
      u.name.toLowerCase().includes(searchUser.toLowerCase()) &&
      (!selectedUser || u.id !== selectedUser.id) &&
      (!currentUserInList || u.id !== currentUserInList.id)
    );
  });

  const handleAssignMouseLeave = () => {
    assignCloseTimeoutRef.current = setTimeout(() => {
      setAssignDropdown(false);
    }, 200);
  };

  const handleAssignMouseEnter = () => {
    if (assignCloseTimeoutRef.current) {
      clearTimeout(assignCloseTimeoutRef.current);
      assignCloseTimeoutRef.current = null;
    }
  };

  const handleRootMouseLeave = () => {
    rootCloseTimeoutRef.current = setTimeout(() => {
      setRootDropdown(false);
    }, 200);
  };

  const handleRootMouseEnter = () => {
    if (rootCloseTimeoutRef.current) {
      clearTimeout(rootCloseTimeoutRef.current);
      rootCloseTimeoutRef.current = null;
    }
  };

  const handleAssignUser = (value) => {
    if (assignCloseTimeoutRef.current) {
      clearTimeout(assignCloseTimeoutRef.current);
      assignCloseTimeoutRef.current = null;
    }
    // value can be: 'no-change', 'Unassigned', or a user object
    const nextAssignedTo =
      value === 'no-change' || value === 'Unassigned'
        ? value
        : value && value.name
          ? value.name
          : 'no-change';
    setFormData((prev) => ({ ...prev, assigned_to: nextAssignedTo }));
    setAssignDropdown(false);
  };

  const handleRootCause = (cause) => {
    if (rootCloseTimeoutRef.current) {
      clearTimeout(rootCloseTimeoutRef.current);
      rootCloseTimeoutRef.current = null;
    }
    setFormData((prev) => ({ ...prev, root_cause: cause }));
    setRootDropdown(false);
  };

  // Handle edit/reset action for text fields
  const handleEditToggle = (fieldName) => {
    setFieldStates((prev) => {
      const currentState = prev[fieldName];
      if (currentState.isEditing) {
        // Reset: clear field and return to initial state
        setFormData((formDataPrev) => ({
          ...formDataPrev,
          [fieldName]: 'no-change',
        }));
        // Clear any validation errors
        if (fieldName === 'devJiraTicket') setDevJiraError(false);
        if (fieldName === 'sdetJiraTicket') setSdetJiraError(false);
        return {
          ...prev,
          [fieldName]: {
            isEditing: false,
            isDeleting: false,
            placeholder: 'No Change',
          },
        };
      } else {
        // Edit: enable field with appropriate placeholder
        const placeholderText = {
          devJiraTicket: 'Add Dev Jira Task URL',
          sdetJiraTicket: 'Add SDET Jira Task URL',
          notes: 'Add notes',
        };
        return {
          ...prev,
          [fieldName]: {
            isEditing: true,
            isDeleting: false,
            placeholder: placeholderText[fieldName],
          },
        };
      }
    });
  };

  // Handle delete/reset action for text fields
  const handleDeleteToggle = (fieldName) => {
    setFieldStates((prev) => {
      const currentState = prev[fieldName];
      if (currentState.isDeleting) {
        // Reset: clear field and return to initial state
        setFormData((formDataPrev) => ({
          ...formDataPrev,
          [fieldName]: 'no-change',
        }));
        // Clear any validation errors
        if (fieldName === 'devJiraTicket') setDevJiraError(false);
        if (fieldName === 'sdetJiraTicket') setSdetJiraError(false);
        return {
          ...prev,
          [fieldName]: {
            isEditing: false,
            isDeleting: false,
            placeholder: 'No Change',
          },
        };
      } else {
        // Delete: disable field and set clear placeholder
        setFormData((formDataPrev) => ({ ...formDataPrev, [fieldName]: '' }));
        // Clear any validation errors
        if (fieldName === 'devJiraTicket') setDevJiraError(false);
        if (fieldName === 'sdetJiraTicket') setSdetJiraError(false);
        return {
          ...prev,
          [fieldName]: {
            isEditing: false,
            isDeleting: true,
            placeholder: 'Clear existing value(s)',
          },
        };
      }
    });
  };

  // Check if the form is valid for submission
  const isFormValid =
    selectedCount > 0 &&
    (formData.assigned_to !== 'no-change' ||
      formData.root_cause !== 'no-change' ||
      formData.reviewed !== 'no-change' ||
      formData.devJiraTicket !== 'no-change' ||
      formData.sdetJiraTicket !== 'no-change' ||
      formData.notes !== 'no-change');

  const handleSubmit = (e) => {
    e.preventDefault();

    // Check for Jira validation errors and show them without submitting
    let hasValidationErrors = false;

    if (
      !isDevJiraValid &&
      formData.devJiraTicket !== 'no-change' &&
      fieldStates.devJiraTicket.isEditing
    ) {
      setDevJiraError(true);
      hasValidationErrors = true;
    }

    if (
      !isSdetJiraValid &&
      formData.sdetJiraTicket !== 'no-change' &&
      fieldStates.sdetJiraTicket.isEditing
    ) {
      setSdetJiraError(true);
      hasValidationErrors = true;
    }

    // Only submit if there are no validation errors
    if (!hasValidationErrors) {
      onSave(formData);
    }
  };

  return (
    <div className='bulk-edit-form'>
      <form onSubmit={handleSubmit}>
        <div className='form-group assign-to'>
          <label className='form-label'>Assign To</label>
          <div
            className='dropdown'
            ref={assignDropdownRef}
            onMouseLeave={handleAssignMouseLeave}
            onMouseEnter={handleAssignMouseEnter}
          >
            <div
              className='dropdown-selected'
              onClick={() => setAssignDropdown(!assignDropdown)}
            >
              {(() => {
                if (
                  !formData.assigned_to ||
                  formData.assigned_to === 'no-change'
                ) {
                  return <span>No Change</span>;
                }
                if (formData.assigned_to === 'Unassigned') {
                  return <span>Unassigned</span>;
                }
                const user = USERS.find((u) => u.name === formData.assigned_to);
                return user ? (
                  <div className='user-row'>
                    <AssignableUserAvatar user={user} />
                    <span>{user.name}</span>
                  </div>
                ) : (
                  <span>{formData.assigned_to}</span>
                );
              })()}
              <span className='dropdown-arrow'>▼</span>
            </div>
            {assignDropdown && (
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
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          // Use the currently highlighted item
                          if (highlightedIndex >= 0) {
                            const filteredUsers = USERS.filter((u) => {
                              const selectedUser =
                                formData.assigned_to &&
                                formData.assigned_to !== 'no-change'
                                  ? USERS.find(
                                      (user) =>
                                        user.name === formData.assigned_to,
                                    )
                                  : null;
                              return (
                                u.name
                                  .toLowerCase()
                                  .includes(searchUser.toLowerCase()) &&
                                (!selectedUser || u.id !== selectedUser.id) &&
                                (!currentUserInList ||
                                  u.id !== currentUserInList.id)
                              );
                            });
                            // Build options array: currentUser (if exists), 'no-change', 'Unassigned', then filtered users
                            const allOptions = [];
                            if (currentUserInList) {
                              allOptions.push(currentUserInList);
                            }
                            allOptions.push('no-change');
                            allOptions.push('Unassigned');
                            allOptions.push(...filteredUsers);

                            if (highlightedIndex < allOptions.length) {
                              const selectedOption =
                                allOptions[highlightedIndex];
                              if (selectedOption === 'no-change') {
                                handleAssignUser('no-change');
                              } else if (selectedOption === 'Unassigned') {
                                handleAssignUser('Unassigned');
                              } else if (
                                selectedOption &&
                                typeof selectedOption === 'object' &&
                                selectedOption.name
                              ) {
                                handleAssignUser(selectedOption);
                              }
                            }
                          } else if (searchUser.trim() === '') {
                            // If search is empty, assign to current user if exists, otherwise "No Change"
                            if (currentUserInList) {
                              handleAssignUser(currentUserInList);
                            } else {
                              handleAssignUser('no-change');
                            }
                          }
                        }
                      }}
                    />
                    {currentUserInList && (
                      <div
                        key='assign-to-me'
                        className={`dropdown-item ${highlightedIndex === 0 ? 'highlighted' : ''}`}
                        onClick={() => handleAssignUser(currentUserInList)}
                        onMouseEnter={() => setHighlightedIndex(0)}
                      >
                        <div className='user-row'>
                          <AssignableUserAvatar user={currentUserInList} />
                          <span>{currentUserInList.name} (Assign to me)</span>
                        </div>
                      </div>
                    )}
                    <div
                      key='no-change'
                      className={`dropdown-item ${highlightedIndex === (currentUserInList ? 1 : 0) ? 'highlighted' : ''}`}
                      onClick={() => handleAssignUser('no-change')}
                      onMouseEnter={() =>
                        setHighlightedIndex(currentUserInList ? 1 : 0)
                      }
                    >
                      No Change
                    </div>
                    <div
                      key='unassigned'
                      className={`dropdown-item ${highlightedIndex === (currentUserInList ? 2 : 1) ? 'highlighted' : ''}`}
                      onClick={() => handleAssignUser('Unassigned')}
                      onMouseEnter={() =>
                        setHighlightedIndex(currentUserInList ? 2 : 1)
                      }
                    >
                      Unassigned
                    </div>
                    {filteredUsers.map((user, index) => (
                      <div
                        key={user.id}
                        className={`dropdown-item ${highlightedIndex === index + (currentUserInList ? 3 : 2) ? 'highlighted' : ''}`}
                        onClick={() => handleAssignUser(user)}
                        onMouseEnter={() =>
                          setHighlightedIndex(
                            index + (currentUserInList ? 3 : 2),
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

        <div className='form-group review-status'>
          <label className='form-label'>Review Status</label>
          <div className='radio-group'>
            <label className='radio-option'>
              <input
                type='radio'
                name='reviewStatus'
                value='no-change'
                checked={formData.reviewed === 'no-change'}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, reviewed: e.target.value }))
                }
              />
              <span className='radio-label'>No Change</span>
            </label>
            <label className='radio-option'>
              <input
                type='radio'
                name='reviewStatus'
                value='reviewed'
                checked={formData.reviewed === 'reviewed'}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, reviewed: e.target.value }))
                }
              />
              <span className='radio-label'>Reviewed</span>
            </label>
            <label className='radio-option'>
              <input
                type='radio'
                name='reviewStatus'
                value='not-reviewed'
                checked={formData.reviewed === 'not-reviewed'}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, reviewed: e.target.value }))
                }
              />
              <span className='radio-label'>Not Reviewed</span>
            </label>
          </div>
        </div>

        {!assignDropdown && (
          <div className='form-group root-cause-dropdown'>
            <label className='form-label'>Root Cause</label>
            <div
              className='dropdown'
              ref={rootDropdownRef}
              onMouseLeave={handleRootMouseLeave}
              onMouseEnter={handleRootMouseEnter}
            >
              <div
                className='dropdown-selected'
                onClick={() => setRootDropdown(!rootDropdown)}
              >
                {formData.root_cause && formData.root_cause !== 'no-change'
                  ? formData.root_cause
                  : 'No Change'}
                <span className='dropdown-arrow'>▼</span>
              </div>
              {rootDropdown && (
                <div
                  ref={rootDropdownListRef}
                  className='dropdown-list'
                  onClick={(e) => e.stopPropagation()}
                >
                  <div
                    key='no-change'
                    className={`dropdown-item ${rootHighlightedIndex === 0 ? 'highlighted' : ''}`}
                    onClick={() => handleRootCause('no-change')}
                    onMouseEnter={() => setRootHighlightedIndex(0)}
                  >
                    No Change
                  </div>
                  <div
                    key='unassigned'
                    className={`dropdown-item ${rootHighlightedIndex === 1 ? 'highlighted' : ''}`}
                    onClick={() => handleRootCause('Unassigned')}
                    onMouseEnter={() => setRootHighlightedIndex(1)}
                  >
                    Unassigned
                  </div>
                  {ROOT_CAUSES.map((cause, index) => (
                    <div
                      key={cause}
                      className={`dropdown-item ${rootHighlightedIndex === index + 2 ? 'highlighted' : ''}`}
                      onClick={() => handleRootCause(cause)}
                      onMouseEnter={() => setRootHighlightedIndex(index + 2)}
                    >
                      {cause}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className='form-group dev-jira'>
          <label className='form-label' htmlFor='devJiraTicket'>
            Dev Jira Ticket
          </label>
          <div className='input-with-actions'>
            <input
              ref={devJiraInputRef}
              type='text'
              id='devJiraTicket'
              value={
                fieldStates.devJiraTicket.isEditing
                  ? formData.devJiraTicket === 'no-change'
                    ? ''
                    : formData.devJiraTicket
                  : ''
              }
              onChange={(e) => {
                setFormData((prev) => ({
                  ...prev,
                  devJiraTicket: e.target.value,
                }));
                if (devJiraError) setDevJiraError(false);
              }}
              className='form-input'
              placeholder={fieldStates.devJiraTicket.placeholder}
              disabled={!fieldStates.devJiraTicket.isEditing}
              aria-invalid={devJiraError && !isDevJiraValid}
            />
            <div className='field-actions'>
              <button
                type='button'
                className={`action-button edit-button ${fieldStates.devJiraTicket.isEditing ? 'reset-mode' : ''}`}
                onClick={() => handleEditToggle('devJiraTicket')}
                title={
                  fieldStates.devJiraTicket.isEditing ? 'Reset' : 'Bulk Edit'
                }
              >
                {fieldStates.devJiraTicket.isEditing ? '↻' : '✎'}
              </button>
              <button
                type='button'
                className={`action-button delete-button ${fieldStates.devJiraTicket.isDeleting ? 'reset-mode' : ''}`}
                onClick={() => handleDeleteToggle('devJiraTicket')}
                title={
                  fieldStates.devJiraTicket.isDeleting ? 'Reset' : 'Bulk Clear'
                }
              >
                {fieldStates.devJiraTicket.isDeleting ? '↻' : '✕'}
              </button>
            </div>
          </div>
          {devJiraError &&
            !isDevJiraValid &&
            formData.devJiraTicket.trim() !== '' &&
            fieldStates.devJiraTicket.isEditing && (
              <div className='form-error'>Please enter a valid ticket URL</div>
            )}
        </div>

        <div className='form-group sdet-jira'>
          <label className='form-label' htmlFor='sdetJiraTicket'>
            SDET Jira Ticket
          </label>
          <div className='input-with-actions'>
            <input
              ref={sdetJiraInputRef}
              type='text'
              id='sdetJiraTicket'
              value={
                fieldStates.sdetJiraTicket.isEditing
                  ? formData.sdetJiraTicket === 'no-change'
                    ? ''
                    : formData.sdetJiraTicket
                  : ''
              }
              onChange={(e) => {
                setFormData((prev) => ({
                  ...prev,
                  sdetJiraTicket: e.target.value,
                }));
                if (sdetJiraError) setSdetJiraError(false);
              }}
              className='form-input'
              placeholder={fieldStates.sdetJiraTicket.placeholder}
              disabled={!fieldStates.sdetJiraTicket.isEditing}
              aria-invalid={sdetJiraError && !isSdetJiraValid}
            />
            <div className='field-actions'>
              <button
                type='button'
                className={`action-button edit-button ${fieldStates.sdetJiraTicket.isEditing ? 'reset-mode' : ''}`}
                onClick={() => handleEditToggle('sdetJiraTicket')}
                title={
                  fieldStates.sdetJiraTicket.isEditing ? 'Reset' : 'Bulk Edit'
                }
              >
                {fieldStates.sdetJiraTicket.isEditing ? '↻' : '✎'}
              </button>
              <button
                type='button'
                className={`action-button delete-button ${fieldStates.sdetJiraTicket.isDeleting ? 'reset-mode' : ''}`}
                onClick={() => handleDeleteToggle('sdetJiraTicket')}
                title={
                  fieldStates.sdetJiraTicket.isDeleting ? 'Reset' : 'Bulk Clear'
                }
              >
                {fieldStates.sdetJiraTicket.isDeleting ? '↻' : '✕'}
              </button>
            </div>
          </div>
          {sdetJiraError &&
            !isSdetJiraValid &&
            formData.sdetJiraTicket.trim() !== '' &&
            fieldStates.sdetJiraTicket.isEditing && (
              <div className='form-error'>Please enter a valid ticket URL</div>
            )}
        </div>

        <div className='form-group notes-area'>
          <label className='form-label' htmlFor='notes'>
            Notes
          </label>
          <div className='input-with-actions'>
            <textarea
              ref={notesTextareaRef}
              id='notes'
              value={
                fieldStates.notes.isEditing
                  ? formData.notes === 'no-change'
                    ? ''
                    : formData.notes
                  : ''
              }
              onChange={(e) =>
                setFormData((prev) => ({ ...prev, notes: e.target.value }))
              }
              className='form-textarea'
              placeholder={fieldStates.notes.placeholder}
              disabled={!fieldStates.notes.isEditing}
              rows={2}
            />
            <div className='field-actions'>
              <button
                type='button'
                className={`action-button edit-button ${fieldStates.notes.isEditing ? 'reset-mode' : ''}`}
                onClick={() => handleEditToggle('notes')}
                title={fieldStates.notes.isEditing ? 'Reset' : 'Bulk Edit'}
              >
                {fieldStates.notes.isEditing ? '↻' : '✎'}
              </button>
              <button
                type='button'
                className={`action-button delete-button ${fieldStates.notes.isDeleting ? 'reset-mode' : ''}`}
                onClick={() => handleDeleteToggle('notes')}
                title={fieldStates.notes.isDeleting ? 'Reset' : 'Bulk Clear'}
              >
                {fieldStates.notes.isDeleting ? '↻' : '✕'}
              </button>
            </div>
          </div>
        </div>

        <div className='form-group form-actions'>
          <div className='form-actions-buttons'>
            <button type='button' className='cancel-button' onClick={onCancel}>
              Cancel
            </button>
            <button
              type='submit'
              className={`save-button ${!isFormValid ? 'disabled' : ''}`}
              disabled={!isFormValid}
            >
              Apply Bulk Changes
              <br />({selectedCount} selected)
            </button>
          </div>
        </div>
      </form>
    </div>
  );
};

export default BulkEditForm;
