import { useMemo } from 'react';

import type { ProfileAvatarMode } from '../../../shared/profileAvatar.js';
import type { UserPreferencesState } from '../../types/userPreferences';
import ProfileAvatar from './ProfileAvatar';

const USERS_TABLE_AVATAR_SIZE = 32;

export type AdminUserRowForAvatar = Pick<
  UserPreferencesState,
  | 'profilePictureUrl'
  | 'profileAvatarMode'
  | 'profileAvatarDicebearSeed'
  | 'profileAvatarGeneratedBaseColor'
  | 'profileAvatarGeneratedBackgroundColor'
  | 'profileAvatarGeneratedMouth'
  | 'profileAvatarGeneratedMouthColor'
  | 'profileAvatarGeneratedEyes'
  | 'profileAvatarGeneratedEyesColor'
  | 'profileAvatarGeneratedEyebrows'
  | 'profileAvatarGeneratedEyebrowsColor'
  | 'profileAvatarGeneratedHair'
  | 'profileAvatarGeneratedHairColor'
  | 'profileAvatarGeneratedShirt'
  | 'profileAvatarGeneratedShirtColor'
  | 'profileAvatarGeneratedFacialHair'
  | 'profileAvatarGeneratedFacialHairColor'
  | 'profileAvatarGeneratedGlasses'
  | 'profileAvatarGeneratedGlassesColor'
  | 'profileAvatarGeneratedEarrings'
  | 'profileAvatarGeneratedEarringColor'
  | 'profileAvatarInitialsColor'
> & {
  firstName?: string;
  lastName?: string;
  email?: string;
  sub?: string;
};

export default function UserRowAvatar({
  user,
}: {
  user: AdminUserRowForAvatar;
}) {
  const avatarProps = useMemo(() => {
    const rawMode = user.profileAvatarMode as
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
      profilePictureUrl: user.profilePictureUrl ?? null,
      profileAvatarDicebearSeed: user.profileAvatarDicebearSeed ?? null,
      profileAvatarGeneratedBaseColor:
        user.profileAvatarGeneratedBaseColor ?? null,
      profileAvatarGeneratedBackgroundColor:
        user.profileAvatarGeneratedBackgroundColor ?? null,
      profileAvatarGeneratedMouth: user.profileAvatarGeneratedMouth ?? null,
      profileAvatarGeneratedMouthColor:
        user.profileAvatarGeneratedMouthColor ?? null,
      profileAvatarGeneratedEyes: user.profileAvatarGeneratedEyes ?? null,
      profileAvatarGeneratedEyesColor:
        user.profileAvatarGeneratedEyesColor ?? null,
      profileAvatarGeneratedEyebrows:
        user.profileAvatarGeneratedEyebrows ?? null,
      profileAvatarGeneratedEyebrowsColor:
        user.profileAvatarGeneratedEyebrowsColor ?? null,
      profileAvatarGeneratedHair: user.profileAvatarGeneratedHair ?? null,
      profileAvatarGeneratedHairColor:
        user.profileAvatarGeneratedHairColor ?? null,
      profileAvatarGeneratedShirt: user.profileAvatarGeneratedShirt ?? null,
      profileAvatarGeneratedShirtColor:
        user.profileAvatarGeneratedShirtColor ?? null,
      profileAvatarGeneratedFacialHair:
        user.profileAvatarGeneratedFacialHair ?? null,
      profileAvatarGeneratedFacialHairColor:
        user.profileAvatarGeneratedFacialHairColor ?? null,
      profileAvatarGeneratedGlasses: user.profileAvatarGeneratedGlasses ?? null,
      profileAvatarGeneratedGlassesColor:
        user.profileAvatarGeneratedGlassesColor ?? null,
      profileAvatarGeneratedEarrings:
        user.profileAvatarGeneratedEarrings ?? null,
      profileAvatarGeneratedEarringColor:
        user.profileAvatarGeneratedEarringColor ?? null,
      profileAvatarInitialsColor: user.profileAvatarInitialsColor ?? null,
    };
  }, [user]);

  const profileUser = useMemo(
    () => ({
      given_name: user.firstName,
      family_name: user.lastName,
      email: user.email,
      sub: user.sub,
    }),
    [user.firstName, user.lastName, user.email, user.sub],
  );

  return (
    <ProfileAvatar
      user={profileUser}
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
      profileAvatarGeneratedGlasses={avatarProps.profileAvatarGeneratedGlasses}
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
      size={USERS_TABLE_AVATAR_SIZE}
      className='users-table__avatar'
    />
  );
}
