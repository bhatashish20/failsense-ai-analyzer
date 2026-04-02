import { createAvatar } from '@dicebear/core';
import * as dicebearGeneratedStyle from '@dicebear/micah';
import { useCallback, useMemo, useState } from 'react';
import {
  dicebearGeneratedAvatarOptions,
  effectiveGeneratedAvatarLook,
} from '../../../shared/generatedAvatarOptions.js';
import type { ProfileAvatarMode } from '../../../shared/profileAvatar.js';
import { textColorForAvatarInitialsBackground } from '../../../shared/profileAvatarInitialsColor.js';

export type ProfileAvatarUser = {
  email?: string;
  given_name?: string;
  family_name?: string;
  sub?: string;
  /** Full display name — used for initials when given/family are empty (e.g. "Gaurav Algur" → GA). */
  name?: string;
};

function initialsFromFullName(full: string): string | null {
  const parts = full.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    const a = parts[0][0] ?? '';
    const b = parts[parts.length - 1][0] ?? '';
    const s = `${a}${b}`.toUpperCase();
    return s || null;
  }
  if (parts.length === 1) {
    const w = parts[0];
    if (w.length >= 2) return w.slice(0, 2).toUpperCase();
    if (w.length === 1) return w.toUpperCase();
  }
  return null;
}

function initialsForUser(user: ProfileAvatarUser): string {
  const g = (user.given_name ?? '').trim();
  const f = (user.family_name ?? '').trim();
  const email = (user.email ?? '').trim();
  const displayName = (user.name ?? '').trim();
  if (g && f) {
    return `${g[0] ?? ''}${f[0] ?? ''}`.toUpperCase();
  }
  if (g.length >= 2) {
    return g.slice(0, 2).toUpperCase();
  }
  if (g.length === 1) {
    return g.toUpperCase();
  }
  if (displayName) {
    const fromName = initialsFromFullName(displayName);
    if (fromName) return fromName;
  }
  if (email.length >= 2) {
    return email.slice(0, 2).toUpperCase();
  }
  if (email.length === 1) {
    return email.toUpperCase();
  }
  return '?';
}

function seedForGenerated(user: ProfileAvatarUser): string {
  return user.sub || user.email || 'user';
}

export type ProfileAvatarProps = {
  user: ProfileAvatarUser;
  mode: ProfileAvatarMode | undefined;
  profilePictureUrl?: string | null;
  /** Overrides the default seed (user id / email) for generated avatars. */
  profileAvatarDicebearSeed?: string | null;
  /** Face `baseColor` hex (no #); invalid/missing uses default skin. */
  profileAvatarGeneratedBaseColor?: string | null;
  profileAvatarGeneratedMouth?: string | null;
  profileAvatarGeneratedMouthColor?: string | null;
  profileAvatarGeneratedEyes?: string | null;
  profileAvatarGeneratedEyesColor?: string | null;
  profileAvatarGeneratedEyebrows?: string | null;
  profileAvatarGeneratedEyebrowsColor?: string | null;
  profileAvatarGeneratedHair?: string | null;
  profileAvatarGeneratedHairColor?: string | null;
  profileAvatarGeneratedShirt?: string | null;
  profileAvatarGeneratedShirtColor?: string | null;
  profileAvatarGeneratedFacialHair?: string | null;
  profileAvatarGeneratedFacialHairColor?: string | null;
  profileAvatarGeneratedGlasses?: string | null;
  profileAvatarGeneratedGlassesColor?: string | null;
  profileAvatarGeneratedEarrings?: string | null;
  profileAvatarGeneratedEarringColor?: string | null;
  /** DiceBear canvas background (hex); null uses default white. */
  profileAvatarGeneratedBackgroundColor?: string | null;
  /** Solid hex background for initials; null/undefined = default green gradient. */
  profileAvatarInitialsColor?: string | null;
  size: number;
  className?: string;
};

export default function ProfileAvatar({
  user,
  mode,
  profilePictureUrl,
  profileAvatarDicebearSeed,
  profileAvatarGeneratedBaseColor,
  profileAvatarGeneratedMouth,
  profileAvatarGeneratedMouthColor,
  profileAvatarGeneratedEyes,
  profileAvatarGeneratedEyesColor,
  profileAvatarGeneratedEyebrows,
  profileAvatarGeneratedEyebrowsColor,
  profileAvatarGeneratedHair,
  profileAvatarGeneratedHairColor,
  profileAvatarGeneratedShirt,
  profileAvatarGeneratedShirtColor,
  profileAvatarGeneratedFacialHair,
  profileAvatarGeneratedFacialHairColor,
  profileAvatarGeneratedGlasses,
  profileAvatarGeneratedGlassesColor,
  profileAvatarGeneratedEarrings,
  profileAvatarGeneratedEarringColor,
  profileAvatarGeneratedBackgroundColor,
  profileAvatarInitialsColor,
  size,
  className,
}: ProfileAvatarProps) {
  const [photoFailed, setPhotoFailed] = useState(false);
  const onPhotoError = useCallback(() => {
    setPhotoFailed(true);
  }, []);

  const resolvedMode: ProfileAvatarMode =
    (mode as ProfileAvatarMode | 'beam' | 'lorelei' | undefined) === 'beam' ||
    (mode as ProfileAvatarMode | 'lorelei' | undefined) === 'lorelei'
      ? 'generated'
      : (mode ?? 'initials');

  const defaultSeed = seedForGenerated(user);
  const effectiveSeed =
    typeof profileAvatarDicebearSeed === 'string' &&
    profileAvatarDicebearSeed.trim().length > 0
      ? profileAvatarDicebearSeed.trim()
      : defaultSeed;

  const generatedDataUri = useMemo(() => {
    const look = effectiveGeneratedAvatarLook({
      profileAvatarGeneratedBaseColor,
      profileAvatarGeneratedMouth,
      profileAvatarGeneratedMouthColor,
      profileAvatarGeneratedEyes,
      profileAvatarGeneratedEyesColor,
      profileAvatarGeneratedEyebrows,
      profileAvatarGeneratedEyebrowsColor,
      profileAvatarGeneratedHair,
      profileAvatarGeneratedHairColor,
      profileAvatarGeneratedShirt,
      profileAvatarGeneratedShirtColor,
      profileAvatarGeneratedFacialHair,
      profileAvatarGeneratedFacialHairColor,
      profileAvatarGeneratedGlasses,
      profileAvatarGeneratedGlassesColor,
      profileAvatarGeneratedEarrings,
      profileAvatarGeneratedEarringColor,
      profileAvatarGeneratedBackgroundColor,
    });
    return createAvatar(dicebearGeneratedStyle, {
      seed: effectiveSeed,
      size,
      backgroundColor: [look.backgroundColor],
      ...dicebearGeneratedAvatarOptions(look),
    }).toDataUri();
  }, [
    effectiveSeed,
    size,
    profileAvatarGeneratedBackgroundColor,
    profileAvatarGeneratedBaseColor,
    profileAvatarGeneratedMouth,
    profileAvatarGeneratedMouthColor,
    profileAvatarGeneratedEyes,
    profileAvatarGeneratedEyesColor,
    profileAvatarGeneratedEyebrows,
    profileAvatarGeneratedEyebrowsColor,
    profileAvatarGeneratedHair,
    profileAvatarGeneratedHairColor,
    profileAvatarGeneratedShirt,
    profileAvatarGeneratedShirtColor,
    profileAvatarGeneratedFacialHair,
    profileAvatarGeneratedFacialHairColor,
    profileAvatarGeneratedGlasses,
    profileAvatarGeneratedGlassesColor,
    profileAvatarGeneratedEarrings,
    profileAvatarGeneratedEarringColor,
  ]);

  const showPhoto =
    resolvedMode === 'photo' &&
    typeof profilePictureUrl === 'string' &&
    profilePictureUrl.length > 0 &&
    !photoFailed;

  if (showPhoto) {
    return (
      <img
        src={profilePictureUrl}
        alt=''
        width={size}
        height={size}
        className={className ?? 'profile-avatar__img'}
        onError={onPhotoError}
      />
    );
  }

  if (resolvedMode === 'photo') {
    const photoFallbackInitials = initialsForUser(user);
    return (
      <span
        className={['profile-avatar__photo-placeholder', className ?? '']
          .filter(Boolean)
          .join(' ')}
        style={{
          width: size,
          height: size,
          fontSize: `clamp(0.75rem, ${size * 0.28}px, 3rem)`,
        }}
        aria-hidden
      >
        {photoFallbackInitials}
      </span>
    );
  }

  if (resolvedMode === 'generated') {
    return (
      <img
        src={generatedDataUri}
        alt=''
        width={size}
        height={size}
        className={className ?? 'profile-avatar__generated'}
      />
    );
  }

  const initials = initialsForUser(user);
  const initialsBg =
    typeof profileAvatarInitialsColor === 'string' &&
    profileAvatarInitialsColor.trim().length > 0
      ? profileAvatarInitialsColor.trim()
      : null;
  const initialsStyle = {
    width: size,
    height: size,
    display: 'inline-flex' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    ...(initialsBg
      ? {
          background: initialsBg,
          color: textColorForAvatarInitialsBackground(initialsBg),
        }
      : {
          background:
            'linear-gradient(135deg, var(--color-green-400), var(--color-green-300))',
          color: 'var(--color-white-100)',
        }),
  };
  return (
    <span
      className={className ?? 'profile-avatar__initials'}
      style={initialsStyle}
      aria-hidden
    >
      {initials}
    </span>
  );
}
