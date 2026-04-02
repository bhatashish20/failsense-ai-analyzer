import { useMemo } from 'react';

import type { ProfileAvatarMode } from '../../../shared/profileAvatar.js';
import ProfileAvatar from './ProfileAvatar';
import type { AdminUserRowForAvatar } from './UserRowAvatar';

export type AssignableUserAvatarProps = {
  /** Assignable rows include `name` (and mocks may only have id + name). */
  user: AdminUserRowForAvatar & { name?: string };
  size?: number;
  className?: string;
};

export default function AssignableUserAvatar({
  user,
  size = 24,
  className = 'user-avatar',
}: AssignableUserAvatarProps) {
  const mode = useMemo((): ProfileAvatarMode => {
    const raw = user.profileAvatarMode as
      | ProfileAvatarMode
      | 'lorelei'
      | 'beam'
      | undefined;
    if (raw === 'lorelei' || raw === 'beam') {
      return 'generated';
    }
    return raw ?? 'initials';
  }, [user.profileAvatarMode]);

  const profileUser = useMemo(
    () => ({
      given_name: user.firstName,
      family_name: user.lastName,
      email: user.email,
      sub: user.sub,
      name: user.name,
    }),
    [user.firstName, user.lastName, user.email, user.sub, user.name],
  );

  return (
    <ProfileAvatar
      user={profileUser}
      mode={mode}
      profilePictureUrl={user.profilePictureUrl ?? null}
      profileAvatarDicebearSeed={user.profileAvatarDicebearSeed ?? null}
      profileAvatarGeneratedBaseColor={
        user.profileAvatarGeneratedBaseColor ?? null
      }
      profileAvatarGeneratedBackgroundColor={
        user.profileAvatarGeneratedBackgroundColor ?? null
      }
      profileAvatarGeneratedMouth={user.profileAvatarGeneratedMouth ?? null}
      profileAvatarGeneratedMouthColor={
        user.profileAvatarGeneratedMouthColor ?? null
      }
      profileAvatarGeneratedEyes={user.profileAvatarGeneratedEyes ?? null}
      profileAvatarGeneratedEyesColor={
        user.profileAvatarGeneratedEyesColor ?? null
      }
      profileAvatarGeneratedEyebrows={
        user.profileAvatarGeneratedEyebrows ?? null
      }
      profileAvatarGeneratedEyebrowsColor={
        user.profileAvatarGeneratedEyebrowsColor ?? null
      }
      profileAvatarGeneratedHair={user.profileAvatarGeneratedHair ?? null}
      profileAvatarGeneratedHairColor={
        user.profileAvatarGeneratedHairColor ?? null
      }
      profileAvatarGeneratedShirt={user.profileAvatarGeneratedShirt ?? null}
      profileAvatarGeneratedShirtColor={
        user.profileAvatarGeneratedShirtColor ?? null
      }
      profileAvatarGeneratedFacialHair={
        user.profileAvatarGeneratedFacialHair ?? null
      }
      profileAvatarGeneratedFacialHairColor={
        user.profileAvatarGeneratedFacialHairColor ?? null
      }
      profileAvatarGeneratedGlasses={user.profileAvatarGeneratedGlasses ?? null}
      profileAvatarGeneratedGlassesColor={
        user.profileAvatarGeneratedGlassesColor ?? null
      }
      profileAvatarGeneratedEarrings={
        user.profileAvatarGeneratedEarrings ?? null
      }
      profileAvatarGeneratedEarringColor={
        user.profileAvatarGeneratedEarringColor ?? null
      }
      profileAvatarInitialsColor={user.profileAvatarInitialsColor ?? null}
      size={size}
      className={className}
    />
  );
}
