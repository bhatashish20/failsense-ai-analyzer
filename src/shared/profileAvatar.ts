export const PROFILE_AVATAR_MODES = ['photo', 'initials', 'generated'] as const;

export type ProfileAvatarMode = (typeof PROFILE_AVATAR_MODES)[number];

export function isProfileAvatarMode(v: unknown): v is ProfileAvatarMode {
  return (
    typeof v === 'string' &&
    (PROFILE_AVATAR_MODES as readonly string[]).includes(v)
  );
}
