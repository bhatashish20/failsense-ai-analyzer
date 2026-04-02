import { type RefObject, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

import type { ProfileAvatarMode } from '../../../shared/profileAvatar.js';
import { useUserPreferences } from '../../context/UserPreferencesContext';
import type { UserPreferencesState } from '../../types/userPreferences';
import ProfileAvatar from '../profile-avatar/ProfileAvatar';
import type { AuthUserDisplay } from './Types';

const HEADER_AVATAR_SIZE = 36;

export type HeaderUserMenuProps = {
  user: AuthUserDisplay;
  dropdownOpen: boolean;
  setDropdownOpen: (open: boolean) => void;
  dropdownRef: RefObject<HTMLDivElement | null>;
  onLogout: () => void | Promise<void>;
};

const HeaderUserMenu = ({
  user,
  dropdownOpen,
  setDropdownOpen,
  dropdownRef,
  onLogout,
}: HeaderUserMenuProps) => {
  const navigate = useNavigate();
  const { preferences: prefsRaw } = useUserPreferences();
  const preferences = prefsRaw as UserPreferencesState;

  const avatarProps = useMemo(() => {
    const rawMode = preferences.profileAvatarMode as
      | ProfileAvatarMode
      | 'lorelei'
      | 'beam'
      | undefined;
    const mode: ProfileAvatarMode =
      rawMode === 'lorelei' || rawMode === 'beam'
        ? 'generated'
        : (rawMode ?? 'initials');
    return {
      mode,
      profilePictureUrl: preferences.profilePictureUrl ?? null,
      profileAvatarDicebearSeed: preferences.profileAvatarDicebearSeed ?? null,
      profileAvatarGeneratedBaseColor:
        preferences.profileAvatarGeneratedBaseColor ?? null,
      profileAvatarGeneratedBackgroundColor:
        preferences.profileAvatarGeneratedBackgroundColor ?? null,
      profileAvatarGeneratedMouth:
        preferences.profileAvatarGeneratedMouth ?? null,
      profileAvatarGeneratedMouthColor:
        preferences.profileAvatarGeneratedMouthColor ?? null,
      profileAvatarGeneratedEyes:
        preferences.profileAvatarGeneratedEyes ?? null,
      profileAvatarGeneratedEyesColor:
        preferences.profileAvatarGeneratedEyesColor ?? null,
      profileAvatarGeneratedEyebrows:
        preferences.profileAvatarGeneratedEyebrows ?? null,
      profileAvatarGeneratedEyebrowsColor:
        preferences.profileAvatarGeneratedEyebrowsColor ?? null,
      profileAvatarGeneratedHair:
        preferences.profileAvatarGeneratedHair ?? null,
      profileAvatarGeneratedHairColor:
        preferences.profileAvatarGeneratedHairColor ?? null,
      profileAvatarGeneratedShirt:
        preferences.profileAvatarGeneratedShirt ?? null,
      profileAvatarGeneratedShirtColor:
        preferences.profileAvatarGeneratedShirtColor ?? null,
      profileAvatarGeneratedFacialHair:
        preferences.profileAvatarGeneratedFacialHair ?? null,
      profileAvatarGeneratedFacialHairColor:
        preferences.profileAvatarGeneratedFacialHairColor ?? null,
      profileAvatarGeneratedGlasses:
        preferences.profileAvatarGeneratedGlasses ?? null,
      profileAvatarGeneratedGlassesColor:
        preferences.profileAvatarGeneratedGlassesColor ?? null,
      profileAvatarGeneratedEarrings:
        preferences.profileAvatarGeneratedEarrings ?? null,
      profileAvatarGeneratedEarringColor:
        preferences.profileAvatarGeneratedEarringColor ?? null,
      profileAvatarInitialsColor:
        preferences.profileAvatarInitialsColor ?? null,
    };
  }, [preferences]);

  return (
    <div className='user-profile-container' ref={dropdownRef}>
      <div
        className='user-profile'
        onClick={() => setDropdownOpen(!dropdownOpen)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          cursor: 'pointer',
        }}
      >
        <ProfileAvatar
          user={user}
          mode={avatarProps.mode}
          profilePictureUrl={avatarProps.profilePictureUrl}
          profileAvatarDicebearSeed={avatarProps.profileAvatarDicebearSeed}
          profileAvatarGeneratedBaseColor={
            avatarProps.profileAvatarGeneratedBaseColor
          }
          profileAvatarGeneratedBackgroundColor={
            avatarProps.profileAvatarGeneratedBackgroundColor
          }
          profileAvatarGeneratedMouth={avatarProps.profileAvatarGeneratedMouth}
          profileAvatarGeneratedMouthColor={
            avatarProps.profileAvatarGeneratedMouthColor
          }
          profileAvatarGeneratedEyes={avatarProps.profileAvatarGeneratedEyes}
          profileAvatarGeneratedEyesColor={
            avatarProps.profileAvatarGeneratedEyesColor
          }
          profileAvatarGeneratedEyebrows={
            avatarProps.profileAvatarGeneratedEyebrows
          }
          profileAvatarGeneratedEyebrowsColor={
            avatarProps.profileAvatarGeneratedEyebrowsColor
          }
          profileAvatarGeneratedHair={avatarProps.profileAvatarGeneratedHair}
          profileAvatarGeneratedHairColor={
            avatarProps.profileAvatarGeneratedHairColor
          }
          profileAvatarGeneratedShirt={avatarProps.profileAvatarGeneratedShirt}
          profileAvatarGeneratedShirtColor={
            avatarProps.profileAvatarGeneratedShirtColor
          }
          profileAvatarGeneratedFacialHair={
            avatarProps.profileAvatarGeneratedFacialHair
          }
          profileAvatarGeneratedFacialHairColor={
            avatarProps.profileAvatarGeneratedFacialHairColor
          }
          profileAvatarGeneratedGlasses={
            avatarProps.profileAvatarGeneratedGlasses
          }
          profileAvatarGeneratedGlassesColor={
            avatarProps.profileAvatarGeneratedGlassesColor
          }
          profileAvatarGeneratedEarrings={
            avatarProps.profileAvatarGeneratedEarrings
          }
          profileAvatarGeneratedEarringColor={
            avatarProps.profileAvatarGeneratedEarringColor
          }
          profileAvatarInitialsColor={avatarProps.profileAvatarInitialsColor}
          size={HEADER_AVATAR_SIZE}
          className='header-user-menu__avatar'
        />
        <div className='user-info'>
          <span className='user-name'>
            {user.given_name || ''} {user.family_name || ''}
          </span>
        </div>
        <svg
          className={`user-dropdown-arrow ${dropdownOpen ? 'open' : ''}`}
          width='16'
          height='16'
          viewBox='0 0 24 24'
          fill='none'
          stroke='currentColor'
          strokeWidth='2'
          strokeLinecap='round'
          strokeLinejoin='round'
          aria-hidden
        >
          <polyline points='6 9 12 15 18 9' />
        </svg>
      </div>
      {dropdownOpen && (
        <div className='user-dropdown-menu'>
          <button
            type='button'
            className='user-dropdown-item'
            onClick={(e) => {
              if (e.metaKey || e.ctrlKey) {
                e.preventDefault();
                const base = import.meta.env.BASE_URL || '/';
                const path =
                  base === '/'
                    ? '/preferences'
                    : `${base.replace(/\/$/, '')}/preferences`;
                window.open(
                  `${window.location.origin}${path}`,
                  '_blank',
                  'noopener,noreferrer',
                );
                setDropdownOpen(false);
                return;
              }
              setDropdownOpen(false);
              navigate('/preferences');
            }}
          >
            Preferences
          </button>
          <button
            type='button'
            className='user-dropdown-item'
            onClick={() => {
              void onLogout();
            }}
          >
            Logout
          </button>
        </div>
      )}
    </div>
  );
};

export default HeaderUserMenu;
