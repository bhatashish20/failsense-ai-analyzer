import { eq, inArray, sql } from 'drizzle-orm';
import {
  DEFAULT_DICEBEAR_STYLE,
  DICEBEAR_SEED_MAX_LENGTH,
  normalizeDicebearStyleId,
} from '../../../shared/dicebearStyles.js';
import {
  normalizeGeneratedAvatarBackgroundColor,
  normalizeGeneratedAvatarEarringColor,
  normalizeGeneratedAvatarEarringsChoice,
  normalizeGeneratedAvatarEyebrowsColor,
  normalizeGeneratedAvatarEyebrowsId,
  normalizeGeneratedAvatarEyesColor,
  normalizeGeneratedAvatarEyesId,
  normalizeGeneratedAvatarFacialHairChoice,
  normalizeGeneratedAvatarFacialHairColor,
  normalizeGeneratedAvatarGlassesChoice,
  normalizeGeneratedAvatarGlassesColor,
  normalizeGeneratedAvatarHairColor,
  normalizeGeneratedAvatarHairId,
  normalizeGeneratedAvatarMouthColor,
  normalizeGeneratedAvatarMouthId,
  normalizeGeneratedAvatarShirtColor,
  normalizeGeneratedAvatarShirtId,
} from '../../../shared/generatedAvatarOptions.js';
import { normalizeGeneratedAvatarBaseColor } from '../../../shared/generatedAvatarSkin.js';
import { isProfileAvatarMode } from '../../../shared/profileAvatar.js';
import { normalizeProfileAvatarInitialsColor } from '../../../shared/profileAvatarInitialsColor.js';
import { isThemeId } from '../../../shared/theme.js';
import { LogCategory, logError } from '../../../utils/log-util.js';
import { publicUrlForProfilePictureKey } from '../../services/profile-picture-s3.js';
import { db } from '../index.js';
import { type UserPreferencesJson, userPreferences } from '../schema.js';

/** Avatar-related fields for list views (e.g. admin users table), keyed by Cognito `sub`. */
export type UserAvatarPreferencesRow = {
  profilePictureUrl: string | null;
  profileAvatarMode?: UserPreferencesJson['profileAvatarMode'];
  profileAvatarGeneratedStyle?: UserPreferencesJson['profileAvatarGeneratedStyle'];
  profileAvatarDicebearSeed?: string | null;
  profileAvatarGeneratedBaseColor?: string | null;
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
  profileAvatarInitialsColor?: string | null;
};

/** Known preference keys are stored; extra jsonb keys are dropped. */
function pickCanonicalPreferences(raw: unknown): UserPreferencesJson {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const o = raw as Record<string, unknown>;
  const out: UserPreferencesJson = {};

  if ('theme' in o && typeof o.theme === 'string' && isThemeId(o.theme)) {
    out.theme = o.theme;
  }

  if ('displayTimeZone' in o) {
    if (o.displayTimeZone === null) {
      out.displayTimeZone = null;
    } else if (typeof o.displayTimeZone === 'string') {
      out.displayTimeZone = o.displayTimeZone;
    }
  }

  if ('showHolidays' in o && typeof o.showHolidays === 'boolean') {
    out.showHolidays = o.showHolidays;
  }

  if ('profilePictureKey' in o) {
    if (o.profilePictureKey === null) {
      out.profilePictureKey = null;
    } else if (
      typeof o.profilePictureKey === 'string' &&
      o.profilePictureKey.length > 0
    ) {
      out.profilePictureKey = o.profilePictureKey;
    }
  }

  if ('profileAvatarGeneratedStyle' in o) {
    const s = o.profileAvatarGeneratedStyle;
    if (typeof s === 'string') {
      const n = normalizeDicebearStyleId(s);
      if (n) {
        out.profileAvatarGeneratedStyle = n;
      }
    }
  }

  if ('profileAvatarMode' in o) {
    const m = o.profileAvatarMode;
    if (m === 'beam' || m === 'lorelei') {
      out.profileAvatarMode = 'generated';
      if (!out.profileAvatarGeneratedStyle) {
        out.profileAvatarGeneratedStyle = DEFAULT_DICEBEAR_STYLE;
      }
    } else if (isProfileAvatarMode(m)) {
      out.profileAvatarMode = m;
    }
  }

  if (
    out.profileAvatarMode === 'generated' &&
    !out.profileAvatarGeneratedStyle
  ) {
    out.profileAvatarGeneratedStyle = DEFAULT_DICEBEAR_STYLE;
  }

  if ('profileAvatarDicebearSeed' in o) {
    const s = o.profileAvatarDicebearSeed;
    if (s === null) {
      out.profileAvatarDicebearSeed = null;
    } else if (typeof s === 'string') {
      const t = s.trim();
      if (t.length === 0) {
        out.profileAvatarDicebearSeed = null;
      } else if (t.length <= DICEBEAR_SEED_MAX_LENGTH) {
        out.profileAvatarDicebearSeed = t;
      }
    }
  }

  if ('profileAvatarGeneratedBaseColor' in o) {
    const s = o.profileAvatarGeneratedBaseColor;
    if (s === null) {
      out.profileAvatarGeneratedBaseColor = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarBaseColor(s);
      if (n) {
        out.profileAvatarGeneratedBaseColor = n;
      }
    }
  }

  if ('profileAvatarGeneratedBackgroundColor' in o) {
    const s = o.profileAvatarGeneratedBackgroundColor;
    if (s === null) {
      out.profileAvatarGeneratedBackgroundColor = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarBackgroundColor(s);
      if (n) {
        out.profileAvatarGeneratedBackgroundColor = n;
      }
    }
  }

  if ('profileAvatarGeneratedMouth' in o) {
    const s = o.profileAvatarGeneratedMouth;
    if (s === null) {
      out.profileAvatarGeneratedMouth = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarMouthId(s);
      if (n) {
        out.profileAvatarGeneratedMouth = n;
      }
    }
  }

  if ('profileAvatarGeneratedMouthColor' in o) {
    const s = o.profileAvatarGeneratedMouthColor;
    if (s === null) {
      out.profileAvatarGeneratedMouthColor = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarMouthColor(s);
      if (n) {
        out.profileAvatarGeneratedMouthColor = n;
      }
    }
  }

  if ('profileAvatarGeneratedEyes' in o) {
    const s = o.profileAvatarGeneratedEyes;
    if (s === null) {
      out.profileAvatarGeneratedEyes = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarEyesId(s);
      if (n) {
        out.profileAvatarGeneratedEyes = n;
      }
    }
  }

  if ('profileAvatarGeneratedEyesColor' in o) {
    const s = o.profileAvatarGeneratedEyesColor;
    if (s === null) {
      out.profileAvatarGeneratedEyesColor = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarEyesColor(s);
      if (n !== null) {
        out.profileAvatarGeneratedEyesColor = n;
      }
    }
  }

  if ('profileAvatarGeneratedEyebrows' in o) {
    const s = o.profileAvatarGeneratedEyebrows;
    if (s === null) {
      out.profileAvatarGeneratedEyebrows = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarEyebrowsId(s);
      if (n) {
        out.profileAvatarGeneratedEyebrows = n;
      }
    }
  }

  if ('profileAvatarGeneratedEyebrowsColor' in o) {
    const s = o.profileAvatarGeneratedEyebrowsColor;
    if (s === null) {
      out.profileAvatarGeneratedEyebrowsColor = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarEyebrowsColor(s);
      if (n) {
        out.profileAvatarGeneratedEyebrowsColor = n;
      }
    }
  }

  if ('profileAvatarGeneratedHair' in o) {
    const s = o.profileAvatarGeneratedHair;
    if (s === null) {
      out.profileAvatarGeneratedHair = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarHairId(s);
      if (n) {
        out.profileAvatarGeneratedHair = n;
      }
    }
  }

  if ('profileAvatarGeneratedHairColor' in o) {
    const s = o.profileAvatarGeneratedHairColor;
    if (s === null) {
      out.profileAvatarGeneratedHairColor = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarHairColor(s);
      if (n) {
        out.profileAvatarGeneratedHairColor = n;
      }
    }
  }

  if ('profileAvatarGeneratedShirt' in o) {
    const s = o.profileAvatarGeneratedShirt;
    if (s === null) {
      out.profileAvatarGeneratedShirt = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarShirtId(s);
      if (n) {
        out.profileAvatarGeneratedShirt = n;
      }
    }
  }

  if ('profileAvatarGeneratedShirtColor' in o) {
    const s = o.profileAvatarGeneratedShirtColor;
    if (s === null) {
      out.profileAvatarGeneratedShirtColor = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarShirtColor(s);
      if (n) {
        out.profileAvatarGeneratedShirtColor = n;
      }
    }
  }

  if ('profileAvatarGeneratedFacialHair' in o) {
    const s = o.profileAvatarGeneratedFacialHair;
    if (s === null) {
      out.profileAvatarGeneratedFacialHair = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarFacialHairChoice(s);
      if (n) {
        out.profileAvatarGeneratedFacialHair = n;
      }
    }
  }

  if ('profileAvatarGeneratedFacialHairColor' in o) {
    const s = o.profileAvatarGeneratedFacialHairColor;
    if (s === null) {
      out.profileAvatarGeneratedFacialHairColor = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarFacialHairColor(s);
      if (n) {
        out.profileAvatarGeneratedFacialHairColor = n;
      }
    }
  }

  if ('profileAvatarGeneratedGlasses' in o) {
    const s = o.profileAvatarGeneratedGlasses;
    if (s === null) {
      out.profileAvatarGeneratedGlasses = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarGlassesChoice(s);
      if (n) {
        out.profileAvatarGeneratedGlasses = n;
      }
    }
  }

  if ('profileAvatarGeneratedGlassesColor' in o) {
    const s = o.profileAvatarGeneratedGlassesColor;
    if (s === null) {
      out.profileAvatarGeneratedGlassesColor = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarGlassesColor(s);
      if (n) {
        out.profileAvatarGeneratedGlassesColor = n;
      }
    }
  }

  if ('profileAvatarGeneratedEarrings' in o) {
    const s = o.profileAvatarGeneratedEarrings;
    if (s === null) {
      out.profileAvatarGeneratedEarrings = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarEarringsChoice(s);
      if (n) {
        out.profileAvatarGeneratedEarrings = n;
      }
    }
  }

  if ('profileAvatarGeneratedEarringColor' in o) {
    const s = o.profileAvatarGeneratedEarringColor;
    if (s === null) {
      out.profileAvatarGeneratedEarringColor = null;
    } else if (typeof s === 'string') {
      const n = normalizeGeneratedAvatarEarringColor(s);
      if (n) {
        out.profileAvatarGeneratedEarringColor = n;
      }
    }
  }

  if ('profileAvatarInitialsColor' in o) {
    const s = o.profileAvatarInitialsColor;
    if (s === null) {
      out.profileAvatarInitialsColor = null;
    } else if (typeof s === 'string') {
      const n = normalizeProfileAvatarInitialsColor(s);
      if (n) {
        out.profileAvatarInitialsColor = n;
      }
    }
  }

  if (out.profileAvatarMode === 'generated') {
    out.profileAvatarGeneratedStyle = DEFAULT_DICEBEAR_STYLE;
  }

  return out;
}

export async function getUserAvatarPreferencesBySubs(
  subs: string[],
): Promise<Map<string, UserAvatarPreferencesRow>> {
  const unique = [
    ...new Set(
      subs.filter((s) => typeof s === 'string' && s.trim().length > 0),
    ),
  ];
  if (unique.length === 0) {
    return new Map();
  }
  try {
    const rows = await db
      .select({
        cognitoSub: userPreferences.cognitoSub,
        preferences: userPreferences.preferences,
      })
      .from(userPreferences)
      .where(inArray(userPreferences.cognitoSub, unique));

    const map = new Map<string, UserAvatarPreferencesRow>();
    for (const row of rows) {
      const prefs = pickCanonicalPreferences(row.preferences ?? {});
      const key = prefs.profilePictureKey;
      const profilePictureUrl =
        typeof key === 'string' && key.length > 0
          ? publicUrlForProfilePictureKey(key)
          : null;
      map.set(row.cognitoSub, {
        profilePictureUrl,
        profileAvatarMode: prefs.profileAvatarMode,
        profileAvatarGeneratedStyle: prefs.profileAvatarGeneratedStyle,
        profileAvatarDicebearSeed: prefs.profileAvatarDicebearSeed ?? null,
        profileAvatarGeneratedBaseColor:
          prefs.profileAvatarGeneratedBaseColor ?? null,
        profileAvatarGeneratedBackgroundColor:
          prefs.profileAvatarGeneratedBackgroundColor ?? null,
        profileAvatarGeneratedMouth: prefs.profileAvatarGeneratedMouth ?? null,
        profileAvatarGeneratedMouthColor:
          prefs.profileAvatarGeneratedMouthColor ?? null,
        profileAvatarGeneratedEyes: prefs.profileAvatarGeneratedEyes ?? null,
        profileAvatarGeneratedEyesColor:
          prefs.profileAvatarGeneratedEyesColor ?? null,
        profileAvatarGeneratedEyebrows:
          prefs.profileAvatarGeneratedEyebrows ?? null,
        profileAvatarGeneratedEyebrowsColor:
          prefs.profileAvatarGeneratedEyebrowsColor ?? null,
        profileAvatarGeneratedHair: prefs.profileAvatarGeneratedHair ?? null,
        profileAvatarGeneratedHairColor:
          prefs.profileAvatarGeneratedHairColor ?? null,
        profileAvatarGeneratedShirt: prefs.profileAvatarGeneratedShirt ?? null,
        profileAvatarGeneratedShirtColor:
          prefs.profileAvatarGeneratedShirtColor ?? null,
        profileAvatarGeneratedFacialHair:
          prefs.profileAvatarGeneratedFacialHair ?? null,
        profileAvatarGeneratedFacialHairColor:
          prefs.profileAvatarGeneratedFacialHairColor ?? null,
        profileAvatarGeneratedGlasses:
          prefs.profileAvatarGeneratedGlasses ?? null,
        profileAvatarGeneratedGlassesColor:
          prefs.profileAvatarGeneratedGlassesColor ?? null,
        profileAvatarGeneratedEarrings:
          prefs.profileAvatarGeneratedEarrings ?? null,
        profileAvatarGeneratedEarringColor:
          prefs.profileAvatarGeneratedEarringColor ?? null,
        profileAvatarInitialsColor: prefs.profileAvatarInitialsColor ?? null,
      });
    }
    return map;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `getUserAvatarPreferencesBySubs failed: ${(error as Error).message}`,
    );
    throw error;
  }
}

export async function getUserPreferences(
  cognitoSub: string,
): Promise<UserPreferencesJson> {
  try {
    const rows = await db
      .select({ preferences: userPreferences.preferences })
      .from(userPreferences)
      .where(eq(userPreferences.cognitoSub, cognitoSub))
      .limit(1);
    if (rows.length === 0) {
      return {};
    }
    return pickCanonicalPreferences(rows[0].preferences ?? {});
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `getUserPreferences failed: ${(error as Error).message}`,
    );
    throw error;
  }
}

export async function upsertUserPreferences(
  cognitoSub: string,
  patch: Partial<UserPreferencesJson>,
): Promise<UserPreferencesJson> {
  const current = await getUserPreferences(cognitoSub);
  const next = pickCanonicalPreferences({ ...current, ...patch });
  try {
    await db
      .insert(userPreferences)
      .values({
        cognitoSub,
        preferences: next,
      })
      .onConflictDoUpdate({
        target: userPreferences.cognitoSub,
        set: {
          preferences: next,
          updatedAt: sql`CURRENT_TIMESTAMP`,
        },
      });
    return next;
  } catch (error) {
    logError(
      LogCategory.PSQL,
      `upsertUserPreferences failed: ${(error as Error).message}`,
    );
    throw error;
  }
}
