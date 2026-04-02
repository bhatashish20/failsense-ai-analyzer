import { Navigate, NavLink, Outlet } from 'react-router-dom';
import { Permission } from '../../../shared/rbac.js';
import { useAuth } from '../../context/AuthContext';
import MainLayout from '../../layout/MainLayout';
import '../../styles/shared/users.css';

const SettingsLayout = () => {
  const { hasPermission } = useAuth();

  if (!hasPermission(Permission.USERS_VIEW)) {
    return <Navigate to='/test-runs' replace />;
  }

  return (
    <MainLayout>
      <div className='settings-container'>
        <nav className='settings-subnav' aria-label='Settings sections'>
          <ul className='settings-subnav-list'>
            <li>
              <NavLink
                to='/settings/users'
                className={({ isActive }) =>
                  `settings-subnav-link ${isActive ? 'active' : ''}`
                }
                end={false}
              >
                Users
              </NavLink>
            </li>
            {hasPermission(Permission.PRODUCT_ASSIGNMENT_VIEW) ? (
              <li>
                <NavLink
                  to='/settings/manage-product-assignment'
                  className={({ isActive }) =>
                    `settings-subnav-link ${isActive ? 'active' : ''}`
                  }
                >
                  Product Assignment
                </NavLink>
              </li>
            ) : null}
          </ul>
        </nav>
        <div className='settings-subpage-content'>
          <Outlet />
        </div>
      </div>
    </MainLayout>
  );
};

// Default: redirect /settings to /settings/users
export const SettingsIndexRedirect = () => (
  <Navigate to='/settings/users' replace />
);

export default SettingsLayout;
