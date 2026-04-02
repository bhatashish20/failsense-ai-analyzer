import express, { type Request, type Response } from 'express';
import type { JWTPayload } from 'jose';
import {
  DEFAULT_DICEBEAR_STYLE,
  DICEBEAR_SEED_MAX_LENGTH,
  normalizeDicebearStyleId,
} from '../../shared/dicebearStyles.js';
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
} from '../../shared/generatedAvatarOptions.js';
import { normalizeGeneratedAvatarBaseColor } from '../../shared/generatedAvatarSkin.js';
import { isProfileAvatarMode } from '../../shared/profileAvatar.js';
import { normalizeProfileAvatarInitialsColor } from '../../shared/profileAvatarInitialsColor.js';
import { isThemeId } from '../../shared/theme.js';
import { authenticate } from '../../utils/auth-middleware.js';
import {
  getUserPreferences,
  upsertUserPreferences,
} from '../db/queries/user-preferences.js';
import type { UserPreferencesJson } from '../db/schema.js';
import {
  deleteProfilePictureObject,
  extensionForContentType,
  isProfilePictureS3Configured,
  isValidProfilePictureKeyForUser,
  presignProfilePictureUpload,
  publicUrlForProfilePictureKey,
} from '../services/profile-picture-s3.js';

export const router = express.Router();

type RequestWithAuth = Request & { auth?: JWTPayload };

export type PreferencesApiResponse = {
  preferences: UserPreferencesJson & {
    profilePictureUrl?: string | null;
  };
  profilePictureUploadsAvailable: boolean;
};

function enrichPreferencesResponse(
  prefs: UserPreferencesJson,
): UserPreferencesJson & { profilePictureUrl?: string | null } {
  const key = prefs.profilePictureKey;
  if (typeof key === 'string' && key.length > 0) {
    return { ...prefs, profilePictureUrl: publicUrlForProfilePictureKey(key) };
  }
  return { ...prefs, profilePictureUrl: null };
}

function parsePreferencesPatch(
  body: unknown,
):
  | { ok: true; patch: Partial<UserPreferencesJson> }
  | { ok: false; error: string } {
  if (body === null || typeof body !== 'object' || Array.isArray(body)) {
    return { ok: false, error: 'Body must be a JSON object' };
  }
  const o = body as Record<string, unknown>;
  const patch: Partial<UserPreferencesJson> = {};

  if ('theme' in o) {
    const v = o.theme;
    if (v === null) {
      return { ok: false, error: 'theme cannot be null' };
    }
    if (v !== undefined) {
      if (typeof v !== 'string' || !isThemeId(v)) {
        return {
          ok: false,
          error: 'theme must be one of: light, dark, system, highContrast',
        };
      }
      patch.theme = v;
    }
  }

  if ('showHolidays' in o) {
    const v = o.showHolidays;
    if (v !== undefined && v !== null && typeof v !== 'boolean') {
      return { ok: false, error: 'showHolidays must be a boolean' };
    }
    if (typeof v === 'boolean') {
      patch.showHolidays = v;
    }
  }

  if ('displayTimeZone' in o) {
    const v = o.displayTimeZone;
    if (v === null) {
      patch.displayTimeZone = null;
    } else if (v !== undefined) {
      if (typeof v !== 'string') {
        return { ok: false, error: 'displayTimeZone must be a string or null' };
      }
      if (v.length > 120) {
        return { ok: false, error: 'displayTimeZone is too long' };
      }
      patch.displayTimeZone = v;
    }
  }

  if ('profilePictureKey' in o) {
    const v = o.profilePictureKey;
    if (v === null) {
      patch.profilePictureKey = null;
    } else if (v !== undefined) {
      if (typeof v !== 'string') {
        return {
          ok: false,
          error: 'profilePictureKey must be a string or null',
        };
      }
      patch.profilePictureKey = v.length === 0 ? null : v;
    }
  }

  if ('profileAvatarGeneratedStyle' in o) {
    const v = o.profileAvatarGeneratedStyle;
    if (v !== undefined) {
      if (typeof v !== 'string') {
        return {
          ok: false,
          error: 'profileAvatarGeneratedStyle must be a string',
        };
      }
      const n = normalizeDicebearStyleId(v);
      if (!n) {
        return {
          ok: false,
          error: 'profileAvatarGeneratedStyle is invalid',
        };
      }
      patch.profileAvatarGeneratedStyle = n;
    }
  }

  if ('profileAvatarDicebearSeed' in o) {
    const v = o.profileAvatarDicebearSeed;
    if (v !== undefined) {
      if (v === null) {
        patch.profileAvatarDicebearSeed = null;
      } else if (typeof v !== 'string') {
        return {
          ok: false,
          error: 'profileAvatarDicebearSeed must be a string or null',
        };
      } else {
        const t = v.trim();
        if (t.length === 0) {
          patch.profileAvatarDicebearSeed = null;
        } else if (t.length > DICEBEAR_SEED_MAX_LENGTH) {
          return {
            ok: false,
            error: `profileAvatarDicebearSeed must be at most ${DICEBEAR_SEED_MAX_LENGTH} characters`,
          };
        } else {
          patch.profileAvatarDicebearSeed = t;
        }
      }
    }
  }

  if ('profileAvatarCustomSvg' in o) {
    patch.profileAvatarCustomSvg = null;
  }

  if ('profileAvatarGeneratedBaseColor' in o) {
    const v = o.profileAvatarGeneratedBaseColor;
    if (v === undefined) {
      /* skip */
    } else if (v === null) {
      patch.profileAvatarGeneratedBaseColor = null;
    } else if (typeof v !== 'string') {
      return {
        ok: false,
        error: 'profileAvatarGeneratedBaseColor must be a string or null',
      };
    } else {
      const n = normalizeGeneratedAvatarBaseColor(v);
      if (n === null && v.trim().length > 0) {
        return {
          ok: false,
          error: 'profileAvatarGeneratedBaseColor is not a supported skin tone',
        };
      }
      patch.profileAvatarGeneratedBaseColor = n;
    }
  }

  if ('profileAvatarGeneratedBackgroundColor' in o) {
    const v = o.profileAvatarGeneratedBackgroundColor;
    if (v === undefined) {
      /* skip */
    } else if (v === null) {
      patch.profileAvatarGeneratedBackgroundColor = null;
    } else if (typeof v !== 'string') {
      return {
        ok: false,
        error: 'profileAvatarGeneratedBackgroundColor must be a string or null',
      };
    } else {
      const n = normalizeGeneratedAvatarBackgroundColor(v);
      if (n === null && v.trim().length > 0) {
        return {
          ok: false,
          error:
            'profileAvatarGeneratedBackgroundColor is not a supported preset',
        };
      }
      patch.profileAvatarGeneratedBackgroundColor = n;
    }
  }

  const generatedNullable = (
    field:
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
      | 'profileAvatarGeneratedEarringColor',
    normalize: (s: string) => string | null,
    invalidMsg: string,
  ): { ok: false; error: string } | undefined => {
    if (!(field in o)) {
      return undefined;
    }
    const v = o[field];
    if (v === undefined) {
      return undefined;
    }
    if (v === null) {
      patch[field] = null;
      return undefined;
    }
    if (typeof v !== 'string') {
      return {
        ok: false,
        error: `${field} must be a string or null`,
      };
    }
    const n = normalize(v);
    if (n === null && v.trim().length > 0) {
      return { ok: false, error: invalidMsg };
    }
    patch[field] = n;
    return undefined;
  };

  const eMouth = generatedNullable(
    'profileAvatarGeneratedMouth',
    normalizeGeneratedAvatarMouthId,
    'profileAvatarGeneratedMouth is invalid',
  );
  if (eMouth) {
    return eMouth;
  }
  const eMouthColor = generatedNullable(
    'profileAvatarGeneratedMouthColor',
    normalizeGeneratedAvatarMouthColor,
    'profileAvatarGeneratedMouthColor is not a supported preset',
  );
  if (eMouthColor) {
    return eMouthColor;
  }
  const eEyes = generatedNullable(
    'profileAvatarGeneratedEyes',
    normalizeGeneratedAvatarEyesId,
    'profileAvatarGeneratedEyes is invalid',
  );
  if (eEyes) {
    return eEyes;
  }
  const eEyesColor = generatedNullable(
    'profileAvatarGeneratedEyesColor',
    normalizeGeneratedAvatarEyesColor,
    'profileAvatarGeneratedEyesColor is not a supported preset',
  );
  if (eEyesColor) {
    return eEyesColor;
  }
  const eEyebrows = generatedNullable(
    'profileAvatarGeneratedEyebrows',
    normalizeGeneratedAvatarEyebrowsId,
    'profileAvatarGeneratedEyebrows is invalid',
  );
  if (eEyebrows) {
    return eEyebrows;
  }
  const eEyebrowsColor = generatedNullable(
    'profileAvatarGeneratedEyebrowsColor',
    normalizeGeneratedAvatarEyebrowsColor,
    'profileAvatarGeneratedEyebrowsColor is not a supported preset',
  );
  if (eEyebrowsColor) {
    return eEyebrowsColor;
  }
  const e1 = generatedNullable(
    'profileAvatarGeneratedHair',
    normalizeGeneratedAvatarHairId,
    'profileAvatarGeneratedHair is invalid',
  );
  if (e1) {
    return e1;
  }
  const e2 = generatedNullable(
    'profileAvatarGeneratedHairColor',
    normalizeGeneratedAvatarHairColor,
    'profileAvatarGeneratedHairColor is not a supported preset',
  );
  if (e2) {
    return e2;
  }
  const e3 = generatedNullable(
    'profileAvatarGeneratedShirt',
    normalizeGeneratedAvatarShirtId,
    'profileAvatarGeneratedShirt is invalid',
  );
  if (e3) {
    return e3;
  }
  const e4 = generatedNullable(
    'profileAvatarGeneratedShirtColor',
    normalizeGeneratedAvatarShirtColor,
    'profileAvatarGeneratedShirtColor is not a supported preset',
  );
  if (e4) {
    return e4;
  }
  const e5 = generatedNullable(
    'profileAvatarGeneratedFacialHair',
    normalizeGeneratedAvatarFacialHairChoice,
    'profileAvatarGeneratedFacialHair is invalid',
  );
  if (e5) {
    return e5;
  }
  const e6 = generatedNullable(
    'profileAvatarGeneratedFacialHairColor',
    normalizeGeneratedAvatarFacialHairColor,
    'profileAvatarGeneratedFacialHairColor is not a supported preset',
  );
  if (e6) {
    return e6;
  }
  const e7 = generatedNullable(
    'profileAvatarGeneratedGlasses',
    normalizeGeneratedAvatarGlassesChoice,
    'profileAvatarGeneratedGlasses is invalid',
  );
  if (e7) {
    return e7;
  }
  const e8 = generatedNullable(
    'profileAvatarGeneratedGlassesColor',
    normalizeGeneratedAvatarGlassesColor,
    'profileAvatarGeneratedGlassesColor is not a supported preset',
  );
  if (e8) {
    return e8;
  }
  const e9 = generatedNullable(
    'profileAvatarGeneratedEarrings',
    normalizeGeneratedAvatarEarringsChoice,
    'profileAvatarGeneratedEarrings is invalid',
  );
  if (e9) {
    return e9;
  }
  const e10 = generatedNullable(
    'profileAvatarGeneratedEarringColor',
    normalizeGeneratedAvatarEarringColor,
    'profileAvatarGeneratedEarringColor is not a supported preset',
  );
  if (e10) {
    return e10;
  }

  if ('profileAvatarMode' in o) {
    const v = o.profileAvatarMode;
    if (v !== undefined && v !== null) {
      const normalized = v === 'beam' ? 'lorelei' : v;
      if (normalized === 'lorelei') {
        patch.profileAvatarMode = 'generated';
        if (!('profileAvatarGeneratedStyle' in patch)) {
          patch.profileAvatarGeneratedStyle = DEFAULT_DICEBEAR_STYLE;
        }
      } else if (isProfileAvatarMode(normalized)) {
        patch.profileAvatarMode = normalized;
      } else {
        return {
          ok: false,
          error: 'profileAvatarMode must be one of: photo, initials, generated',
        };
      }
    }
  }

  if ('profileAvatarInitialsColor' in o) {
    const v = o.profileAvatarInitialsColor;
    if (v === undefined) {
      /* skip */
    } else if (v === null) {
      patch.profileAvatarInitialsColor = null;
    } else if (typeof v !== 'string') {
      return {
        ok: false,
        error: 'profileAvatarInitialsColor must be a string or null',
      };
    } else {
      const n = normalizeProfileAvatarInitialsColor(v);
      if (n === null && v.trim().length > 0) {
        return {
          ok: false,
          error:
            'profileAvatarInitialsColor must be a CSS hex color like #aabbcc',
        };
      }
      patch.profileAvatarInitialsColor = n;
    }
  }

  return { ok: true, patch };
}

function cognitoSubFromRequest(req: RequestWithAuth): string | null {
  const sub = req.auth?.sub;
  return typeof sub === 'string' && sub.length > 0 ? sub : null;
}

/**
 * GET /me/preferences
 */
router.get(
  '/preferences',
  authenticate,
  async (req: RequestWithAuth, res: Response) => {
    const sub = cognitoSubFromRequest(req);
    if (!sub) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    try {
      const preferences = await getUserPreferences(sub);
      const body: PreferencesApiResponse = {
        preferences: enrichPreferencesResponse(preferences),
        profilePictureUploadsAvailable: isProfilePictureS3Configured(),
      };
      return res.status(200).json(body);
    } catch (_err) {
      return res.status(500).json({ error: 'Failed to load preferences' });
    }
  },
);

/**
 * POST /me/preferences — merge partial keys into stored jsonb
 */
router.post(
  '/preferences',
  authenticate,
  async (req: RequestWithAuth, res: Response) => {
    const sub = cognitoSubFromRequest(req);
    if (!sub) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const parsed = parsePreferencesPatch(req.body);
    if (parsed.ok === false) {
      return res.status(400).json({ error: parsed.error });
    }
    if (Object.keys(parsed.patch).length === 0) {
      return res
        .status(400)
        .json({ error: 'No valid preference fields to update' });
    }

    const previous = await getUserPreferences(sub);

    if (typeof parsed.patch.profilePictureKey === 'string') {
      if (
        !isValidProfilePictureKeyForUser(sub, parsed.patch.profilePictureKey)
      ) {
        return res.status(400).json({ error: 'Invalid profilePictureKey' });
      }
    }

    try {
      const preferences = await upsertUserPreferences(sub, parsed.patch);
      const newKey = preferences.profilePictureKey ?? null;
      const oldKey = previous.profilePictureKey ?? null;
      if (
        typeof oldKey === 'string' &&
        oldKey.length > 0 &&
        oldKey !== newKey
      ) {
        void deleteProfilePictureObject(oldKey);
      }

      const body: PreferencesApiResponse = {
        preferences: enrichPreferencesResponse(preferences),
        profilePictureUploadsAvailable: isProfilePictureS3Configured(),
      };
      return res.status(200).json(body);
    } catch (_err) {
      return res.status(500).json({ error: 'Failed to update preferences' });
    }
  },
);

type PresignBody = {
  contentType?: unknown;
  contentLength?: unknown;
};

/**
 * POST /me/profile-picture/upload-url — presigned PUT for direct browser upload to S3
 */
router.post(
  '/profile-picture/upload-url',
  authenticate,
  async (req: RequestWithAuth, res: Response) => {
    const sub = cognitoSubFromRequest(req);
    if (!sub) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    if (!isProfilePictureS3Configured()) {
      return res.status(503).json({
        error: 'Profile picture uploads are not configured on the server',
      });
    }
    const body = req.body as PresignBody;
    const contentType =
      typeof body.contentType === 'string' ? body.contentType : '';
    const contentLength =
      typeof body.contentLength === 'number'
        ? body.contentLength
        : Number(body.contentLength);

    if (!extensionForContentType(contentType)) {
      return res.status(400).json({
        error:
          'contentType must be image/jpeg, image/png, image/webp, or image/gif',
      });
    }

    const result = await presignProfilePictureUpload({
      cognitoSub: sub,
      contentType,
      contentLength,
    });
    if (result.ok === false) {
      return res.status(400).json({ error: result.error });
    }
    return res.status(200).json({
      uploadUrl: result.uploadUrl,
      key: result.key,
      expiresIn: result.expiresIn,
    });
  },
);
