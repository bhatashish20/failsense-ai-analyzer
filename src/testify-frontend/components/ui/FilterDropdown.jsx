import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import '../../styles/ui/filter-dropdown.css';

const FilterDropdown = forwardRef(
  (
    {
      label,
      options = [],
      selectedValues = [],
      onChange,
      id,
      autoFocus = false,
      getOptionLabel,
    },
    ref,
  ) => {
    const [dropdownWidth, setDropdownWidth] = useState(0);
    const headerRef = useRef(null);
    const closeTimeoutRef = useRef(null);

    const resolveLabel = (value) =>
      getOptionLabel != null
        ? getOptionLabel(value)
        : value === null || value === undefined || value === ''
          ? 'UNASSIGNED'
          : String(value);

    // Calculate the width needed for the longest option
    useEffect(() => {
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d');
      context.font = '0.875rem system-ui, -apple-system, sans-serif'; // Match your CSS font

      let maxWidth = 0;
      // Check width of each option
      options.forEach((option) => {
        const text =
          getOptionLabel != null
            ? getOptionLabel(option)
            : option === null || option === undefined || option === ''
              ? 'UNASSIGNED'
              : String(option);
        const metrics = context.measureText(text);
        maxWidth = Math.max(maxWidth, metrics.width);
      });

      // Add padding for checkbox and margins (24px for checkbox, 24px for padding)
      const totalWidth = Math.max(
        maxWidth + 48,
        headerRef.current?.offsetWidth || 0,
      );
      setDropdownWidth(totalWidth);
    }, [options, getOptionLabel]);
    const [isOpen, setIsOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [highlightedIndex, setHighlightedIndex] = useState(-1);
    const dropdownRef = useRef(null);
    const searchInputRef = useRef(null);
    const optionsContainerRef = useRef(null);
    const allSelected =
      options.length > 0 && selectedValues.length === options.length;

    // Expose focus method to parent via ref
    useImperativeHandle(ref, () => ({
      focus: () => {
        headerRef.current?.focus();
      },
    }));

    // Filter options based on search term
    const filteredOptions = options.filter((option) =>
      option.toLowerCase().includes(searchTerm.toLowerCase()),
    );

    // Auto-focus on mount if autoFocus is true
    useEffect(() => {
      if (autoFocus && headerRef.current) {
        headerRef.current.focus();
      }
    }, [autoFocus]);

    // Clean up timeout on unmount
    useEffect(() => {
      return () => {
        if (closeTimeoutRef.current) {
          clearTimeout(closeTimeoutRef.current);
        }
      };
    }, []);

    // Auto-highlight first match when search term changes
    useEffect(() => {
      if (isOpen && searchTerm.trim() !== '') {
        // If there's a search term and we have filtered results, highlight the first one
        if (filteredOptions.length > 0) {
          setHighlightedIndex(0);
        } else {
          setHighlightedIndex(-1);
        }
      } else if (isOpen && searchTerm.trim() === '') {
        // If search is empty, highlight "All" option
        setHighlightedIndex(-1);
      }
    }, [searchTerm, isOpen, filteredOptions.length]);

    // Handle clicking outside to close dropdown (keeping this as a fallback)
    useEffect(() => {
      const handleClickOutside = (event) => {
        if (
          dropdownRef.current &&
          !dropdownRef.current.contains(event.target)
        ) {
          setIsOpen(false);
        }
      };

      document.addEventListener('mousedown', handleClickOutside);
      return () =>
        document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    // Auto-focus search input when dropdown opens
    useEffect(() => {
      if (isOpen && searchInputRef.current) {
        // Use setTimeout to ensure the input is rendered before focusing
        setTimeout(() => {
          searchInputRef.current.focus();
          setSearchTerm(''); // Clear search term when opening
        }, 0);
      } else {
        // Reset when closing
        setSearchTerm('');
        setHighlightedIndex(-1);
      }
    }, [isOpen]);

    const handleToggleAll = () => {
      if (allSelected) {
        onChange([]); // Deselect all
      } else {
        onChange(options); // Select all
      }
    };

    const handleOptionClick = (option) => {
      const newSelectedValues = selectedValues.includes(option)
        ? selectedValues.filter((value) => value !== option)
        : [...selectedValues, option];
      onChange(newSelectedValues);
    };

    const toggleDropdown = () => setIsOpen(!isOpen);

    // Keyboard handler for dropdown header
    const handleHeaderKeyDown = (e) => {
      switch (e.key) {
        case 'Enter':
        case ' ':
        case 'ArrowDown':
          e.preventDefault();
          setIsOpen(true);
          break;
        case 'Escape':
          setIsOpen(false);
          break;
        default:
          break;
      }
    };

    // Keyboard handler for search input
    const handleSearchKeyDown = (e) => {
      const itemCount = filteredOptions.length;

      switch (e.key) {
        case 'ArrowDown':
          e.preventDefault();
          setHighlightedIndex((prev) =>
            prev < itemCount - 1 ? prev + 1 : prev,
          );
          break;
        case 'ArrowUp':
          e.preventDefault();
          setHighlightedIndex((prev) => {
            // Allow going back to "All" option
            if (prev > 0) return prev - 1;
            if (prev === 0) return -1;
            return prev;
          });
          break;
        case 'Enter':
          e.preventDefault();
          if (highlightedIndex === -1) {
            // If no item highlighted, toggle "All"
            handleToggleAll();
          } else if (highlightedIndex >= 0 && highlightedIndex < itemCount) {
            // Toggle the highlighted option
            handleOptionClick(filteredOptions[highlightedIndex]);
          }
          break;
        case 'Escape':
          e.preventDefault();
          setIsOpen(false);
          break;
        case ' ':
          // Allow space in search input but also toggle if highlighted
          if (highlightedIndex >= 0 && highlightedIndex < itemCount) {
            e.preventDefault();
            handleOptionClick(filteredOptions[highlightedIndex]);
          }
          break;
        default:
          // Don't reset highlight when typing - let the search effect handle it
          break;
      }
    };

    // Scroll highlighted item into view
    useEffect(() => {
      if (highlightedIndex >= 0 && optionsContainerRef.current) {
        const highlightedElement =
          optionsContainerRef.current.children[highlightedIndex + 1]; // +1 for "All" option
        if (highlightedElement) {
          highlightedElement.scrollIntoView({
            block: 'nearest',
            behavior: 'smooth',
          });
        }
      }
    }, [highlightedIndex]);

    const handleMouseLeave = () => {
      // Set a timeout to close the dropdown after a short delay (200ms)
      closeTimeoutRef.current = setTimeout(() => {
        setIsOpen(false);
      }, 200);
    };

    const handleMouseEnter = () => {
      // Clear the timeout if the mouse re-enters the dropdown
      if (closeTimeoutRef.current) {
        clearTimeout(closeTimeoutRef.current);
        closeTimeoutRef.current = null;
      }
    };

    const getDisplayValue = () => {
      if (selectedValues.length === 0) return 'All';
      if (selectedValues.length === 1) {
        return resolveLabel(selectedValues[0]);
      }
      return `${selectedValues.length} selected`;
    };

    return (
      <div
        className='filter-item'
        ref={dropdownRef}
        onMouseLeave={handleMouseLeave}
        onMouseEnter={handleMouseEnter}
      >
        <label htmlFor={id}>{label}</label>
        <div className='custom-dropdown'>
          <div
            ref={headerRef}
            className='dropdown-header'
            onClick={toggleDropdown}
            onKeyDown={handleHeaderKeyDown}
            tabIndex={0}
            role='button'
            aria-haspopup='listbox'
            aria-expanded={isOpen}
            aria-label={`${label} filter, ${getDisplayValue()}`}
          >
            <span
              className='selected-value'
              style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}
            >
              {getDisplayValue()}
            </span>
            <span className={`arrow ${isOpen ? 'open' : ''}`}>▼</span>
          </div>

          {isOpen && (
            <div
              className='dropdown-content'
              role='listbox'
              aria-label={`${label} options`}
              style={{
                minWidth: `${Math.max(dropdownWidth, headerRef.current?.offsetWidth || 200, 250)}px`,
              }}
            >
              <div className='search-container'>
                <input
                  ref={searchInputRef}
                  type='text'
                  placeholder='Search...'
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  onClick={(e) => e.stopPropagation()}
                  aria-label={`Search ${label} options`}
                />
              </div>

              <div className='options-container' ref={optionsContainerRef}>
                <label
                  className={`option-item all-option ${highlightedIndex === -1 ? 'highlighted' : ''}`}
                  onMouseEnter={() => setHighlightedIndex(-1)}
                >
                  <input
                    type='checkbox'
                    checked={allSelected}
                    onChange={handleToggleAll}
                    tabIndex={-1}
                  />
                  <span>All</span>
                </label>

                {filteredOptions.map((option, index) => (
                  <label
                    key={option}
                    className={`option-item ${highlightedIndex === index ? 'highlighted' : ''}`}
                    onMouseEnter={() => setHighlightedIndex(index)}
                  >
                    <input
                      type='checkbox'
                      checked={selectedValues.includes(option)}
                      onChange={() => handleOptionClick(option)}
                      tabIndex={-1}
                    />
                    <span>{resolveLabel(option)}</span>
                  </label>
                ))}

                {filteredOptions.length === 0 && (
                  <div className='no-results'>No matches found</div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    );
  },
);

FilterDropdown.displayName = 'FilterDropdown';

export default FilterDropdown;
