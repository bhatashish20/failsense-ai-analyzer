import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import '../../styles/shared/header.css';
import { buildBreadcrumbs } from './BuildBreadcrumbs';
import HeaderBreadcrumbs from './HeaderBreadcrumbs';
import HeaderHolidayRegion from './HeaderHolidayRegion';
import HeaderThemeToggle, { type ResolvedTheme } from './HeaderThemeToggle';
import HeaderUserMenu from './HeaderUserMenu';

type LogoutAndRedirectFn = (options?: {
  preserveReturnTo?: boolean;
}) => Promise<void>;

const Header = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { user, logoutAndRedirect: logoutAndRedirectRaw } = useAuth();
  const logoutAndRedirect = logoutAndRedirectRaw as LogoutAndRedirectFn;
  const { resolvedLightDark, toggleTheme } = useTheme();
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        event.target instanceof Node &&
        !dropdownRef.current.contains(event.target)
      ) {
        setDropdownOpen(false);
      }
    };

    if (dropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [dropdownOpen]);

  const handleLogout = async () => {
    await logoutAndRedirect({ preserveReturnTo: false });
    setDropdownOpen(false);
  };

  const breadcrumbs = buildBreadcrumbs(
    location.pathname,
    location.search,
    searchParams,
  );

  return (
    <header className='header'>
      <div className='header-content header-content-flex'>
        <HeaderBreadcrumbs items={breadcrumbs} navigate={navigate} />
        <HeaderHolidayRegion />
        <div className='header-right'>
          {!user && (
            <HeaderThemeToggle
              resolvedLightDark={resolvedLightDark as ResolvedTheme}
              toggleTheme={toggleTheme}
            />
          )}
          {user && (
            <HeaderUserMenu
              user={user}
              dropdownOpen={dropdownOpen}
              setDropdownOpen={setDropdownOpen}
              dropdownRef={dropdownRef}
              onLogout={handleLogout}
            />
          )}
        </div>
      </div>
    </header>
  );
};

export default Header;
