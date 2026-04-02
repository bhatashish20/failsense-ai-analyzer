// ===================== Imports =====================
import { useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Permission } from '../../../shared/rbac.js';
import { useAuth } from '../../context/AuthContext';
import '../../styles/shared/sidebar.css';

// ===================== Component =====================
const Sidebar = () => {
  // ========== State ==========
  const [isExpanded] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();
  const { hasPermission } = useAuth();

  // ========== Menu Data ==========
  const menuItems = [
    {
      id: 'test-results',
      label: 'Test Results',
      path: '/test-runs',
      icon: (
        <svg width='20' height='20' viewBox='0 0 20 20' fill='none'>
          <path
            d='M3 4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V4ZM3 10a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2ZM3 16a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v2a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-2Z'
            fill='currentColor'
          />
        </svg>
      ),
    },
    {
      id: 'reports',
      label: (
        <>
          <span>Reports</span>{' '}
          <span className='coming-soon'>(Coming Soon)</span>
        </>
      ),
      path: null,
      icon: (
        <svg width='20' height='20' viewBox='0 0 20 20' fill='none'>
          <path
            d='M2 4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V4Z'
            stroke='currentColor'
            strokeWidth='2'
            fill='none'
          />
          <path
            d='M8 8h4M8 12h4M8 16h2'
            stroke='currentColor'
            strokeWidth='2'
            strokeLinecap='round'
          />
        </svg>
      ),
    },
    {
      id: 'scheduled-runs',
      label: 'Scheduled Runs',
      path: '/scheduled-runs',
      icon: (
        <svg width='20' height='20' viewBox='0 0 20 20' fill='none'>
          <circle
            cx='10'
            cy='10'
            r='8'
            stroke='currentColor'
            strokeWidth='2'
            fill='none'
          />
          <path
            d='M10 5v5l3.5 3.5'
            stroke='currentColor'
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
          />
        </svg>
      ),
    },
    {
      id: 'settings',
      label: 'Settings',
      path: '/settings',
      icon: (
        <svg
          width='20'
          height='20'
          viewBox='0 0 24 24'
          fill='none'
          stroke='currentColor'
          strokeWidth='2'
          strokeLinecap='round'
          strokeLinejoin='round'
          aria-hidden
        >
          <path d='M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z' />
          <circle cx='12' cy='12' r='3' />
        </svg>
      ),
    },
  ];

  // ========== Render ==========
  return (
    <div className={`sidebar ${isExpanded ? 'expanded' : 'collapsed'}`}>
      <div className='sidebar-header'>
        <div className='logo'>
          <div className='logo-icon'>T</div>
          {isExpanded && <span className='logo-text'>Testify</span>}
        </div>
      </div>

      <nav className='sidebar-nav'>
        <ul className='nav-list'>
          {menuItems
            .filter(
              (item) =>
                !(
                  item.id === 'settings' &&
                  !hasPermission(Permission.USERS_VIEW)
                ),
            )
            .map((item) => {
              const isActive =
                item.path &&
                (location.pathname === item.path ||
                  (item.id === 'settings' &&
                    location.pathname.startsWith('/settings')));
              const isScheduledDisabled =
                item.id === 'scheduled-runs' &&
                !hasPermission(Permission.SCHEDULED_RUNS_VIEW);
              const isDisabled = isScheduledDisabled;
              return (
                <li
                  key={item.id}
                  className={`nav-item ${isActive ? 'active' : ''}`}
                  title={
                    !isExpanded
                      ? item.id === 'reports'
                        ? 'Reports'
                        : item.id === 'settings'
                          ? 'Settings'
                          : typeof item.label === 'string'
                            ? item.label
                            : 'Menu item'
                      : ''
                  }
                >
                  <a
                    href={item.path ?? `${location.pathname}${location.search}`}
                    className={`nav-link ${isDisabled ? 'disabled' : ''}`}
                    onClick={(e) => {
                      if (!item.path) {
                        e.preventDefault();
                        return;
                      }
                      if (e.metaKey || e.ctrlKey) return;
                      e.preventDefault();
                      if (!isDisabled) {
                        navigate(item.path);
                      }
                    }}
                  >
                    <span className='nav-icon'>{item.icon}</span>
                    {isExpanded && (
                      <span className='nav-label'>{item.label}</span>
                    )}
                  </a>
                </li>
              );
            })}
        </ul>
      </nav>
    </div>
  );
};

// ===================== Export =====================
export default Sidebar;
