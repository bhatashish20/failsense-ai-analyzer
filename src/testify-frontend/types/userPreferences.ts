import type { DicebearStyleId } from '../../shared/dicebearStyles.js';
import type { ProfileAvatarMode } from '../../shared/profileAvatar.js';
import type { ThemeId } from '../../shared/theme.js';

/** Mirrors `UserPreferencesJson` from backend preferences API. */
export type UserPreferencesState = {
  theme?: ThemeId;
  showHolidays?: boolean;
  displayTimeZone?: string | null;
  profilePictureKey?: string | null;
  /** Computed by GET/POST `/me/preferences` when `profilePictureKey` is set. */
  profilePictureUrl?: string | null;
  profileAvatarMode?: ProfileAvatarMode;
  profileAvatarGeneratedStyle?: DicebearStyleId;
  /** Random seed for generated avatar; null/empty = account default (sub/email). */
  profileAvatarDicebearSeed?: string | null;
  /** Face `baseColor` hex without `#`. */
  profileAvatarGeneratedBaseColor?: string | null;
  /** DiceBear canvas: 6-digit hex without `#`. */
  profileAvatarGeneratedBackgroundColor?: string | null;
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
  /** Solid `#rrggbb` for initials background; null = default gradient. */
  profileAvatarInitialsColor?: string | null;
};
