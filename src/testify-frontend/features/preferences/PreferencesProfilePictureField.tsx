import {
  type ChangeEvent,
  type CSSProperties,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import {
  DEFAULT_DICEBEAR_STYLE,
  DICEBEAR_SEED_MAX_LENGTH,
} from '../../../shared/dicebearStyles.js';
import {
  type EffectiveGeneratedAvatarLook,
  effectiveGeneratedAvatarLook,
  GENERATED_AVATAR_BACKGROUND_COLOR_PRESETS,
  GENERATED_AVATAR_EARRING_COLOR_PRESETS,
  GENERATED_AVATAR_EARRINGS_CHOICES,
  GENERATED_AVATAR_EYEBROWS_CHOICES,
  GENERATED_AVATAR_EYEBROWS_COLOR_PRESETS,
  GENERATED_AVATAR_EYES_CHOICES,
  GENERATED_AVATAR_EYES_COLOR_PRESETS,
  GENERATED_AVATAR_FACIAL_HAIR_CHOICES,
  GENERATED_AVATAR_FACIAL_HAIR_COLOR_PRESETS,
  GENERATED_AVATAR_GLASSES_CHOICES,
  GENERATED_AVATAR_GLASSES_COLOR_PRESETS,
  GENERATED_AVATAR_HAIR_COLOR_PRESETS,
  GENERATED_AVATAR_HAIR_STYLE_CHOICES,
  GENERATED_AVATAR_MOUTH_CHOICES,
  GENERATED_AVATAR_MOUTH_COLOR_PRESETS,
  GENERATED_AVATAR_SHIRT_CHOICES,
  GENERATED_AVATAR_SHIRT_COLOR_PRESETS,
  generatedAvatarLookEqual,
  randomGeneratedAvatarLook,
} from '../../../shared/generatedAvatarOptions.js';
import { GENERATED_AVATAR_SKIN_PRESETS } from '../../../shared/generatedAvatarSkin.js';
import type { ProfileAvatarMode } from '../../../shared/profileAvatar.js';
import { PROFILE_AVATAR_INITIALS_COLOR_PICKER_FALLBACK } from '../../../shared/profileAvatarInitialsColor.js';
import { useAuth } from '../../context/AuthContext';
import { useUserPreferences } from '../../context/UserPreferencesContext';
import type { UserPreferencesState } from '../../types/userPreferences';
import { authenticatedFetch } from '../../utils/authenticatedFetch.js';
import ProfileAvatar from '../profile-avatar/ProfileAvatar';

/** Preview diameter (px). Initials font scales in CSS from the 96px baseline. */
const PREFERENCES_PROFILE_PICTURE_PREVIEW_PX = 160;

const MODES: { value: ProfileAvatarMode; label: string }[] = [
  { value: 'initials', label: 'Initials' },
  { value: 'photo', label: 'Photo' },
  { value: 'generated', label: 'Generated' },
];

function normalizeSavedMode(prefs: UserPreferencesState): ProfileAvatarMode {
  const raw = prefs.profileAvatarMode as
    | ProfileAvatarMode
    | 'lorelei'
    | 'beam'
    | undefined;
  if (raw === 'lorelei' || raw === 'beam') {
    return 'generated';
  }
  return raw ?? 'initials';
}

function normInitialsColor(v: string | null | undefined): string | null {
  if (v == null || v.trim() === '') {
    return null;
  }
  return v.trim().toLowerCase();
}

const CLEAR_GENERATED_LOOK: Partial<UserPreferencesState> = {
  profileAvatarGeneratedBaseColor: null,
  profileAvatarGeneratedBackgroundColor: null,
  profileAvatarGeneratedMouth: null,
  profileAvatarGeneratedMouthColor: null,
  profileAvatarGeneratedEyes: null,
  profileAvatarGeneratedEyesColor: null,
  profileAvatarGeneratedEyebrows: null,
  profileAvatarGeneratedEyebrowsColor: null,
  profileAvatarGeneratedHair: null,
  profileAvatarGeneratedHairColor: null,
  profileAvatarGeneratedShirt: null,
  profileAvatarGeneratedShirtColor: null,
  profileAvatarGeneratedFacialHair: null,
  profileAvatarGeneratedFacialHairColor: null,
  profileAvatarGeneratedGlasses: null,
  profileAvatarGeneratedGlassesColor: null,
  profileAvatarGeneratedEarrings: null,
  profileAvatarGeneratedEarringColor: null,
};

function GeneratedPresetStepper({
  presets,
  value,
  onChange,
  groupLabel,
  disabled,
}: {
  presets: readonly string[];
  value: string;
  onChange: (hex: string) => void;
  groupLabel: string;
  disabled: boolean;
}) {
  const len = presets.length;
  const idx = presets.indexOf(value);
  const safeIdx = idx >= 0 ? idx : 0;
  const step = (delta: number) => {
    const next = (safeIdx + delta + len) % len;
    onChange(presets[next]!);
  };
  return (
    <div
      className='preferences-profile-picture__generated-stepper preferences-profile-picture__generated-stepper--arrows-only'
      role='group'
      aria-label={groupLabel}
    >
      <button
        type='button'
        className='preferences-profile-picture__generated-stepper-btn'
        aria-label={`Previous ${groupLabel}`}
        disabled={disabled}
        onClick={() => {
          step(-1);
        }}
      >
        <span aria-hidden>←</span>
      </button>
      <button
        type='button'
        className='preferences-profile-picture__generated-stepper-btn'
        aria-label={`Next ${groupLabel}`}
        disabled={disabled}
        onClick={() => {
          step(1);
        }}
      >
        <span aria-hidden>→</span>
      </button>
    </div>
  );
}

function GeneratedStyleStepper<T extends string>({
  choices,
  value,
  onChange,
  groupLabel,
  disabled,
}: {
  choices: readonly { id: T; label?: string }[];
  value: T;
  onChange: (id: T) => void;
  groupLabel: string;
  disabled: boolean;
}) {
  const len = choices.length;
  const idx = choices.findIndex((c) => c.id === value);
  const safeIdx = idx >= 0 ? idx : 0;
  const step = (delta: number) => {
    const next = (safeIdx + delta + len) % len;
    onChange(choices[next]!.id);
  };
  return (
    <div
      className='preferences-profile-picture__generated-stepper preferences-profile-picture__generated-stepper--arrows-only'
      role='group'
      aria-label={groupLabel}
    >
      <button
        type='button'
        className='preferences-profile-picture__generated-stepper-btn'
        aria-label={`Previous ${groupLabel}`}
        disabled={disabled}
        onClick={() => {
          step(-1);
        }}
      >
        <span aria-hidden>←</span>
      </button>
      <button
        type='button'
        className='preferences-profile-picture__generated-stepper-btn'
        aria-label={`Next ${groupLabel}`}
        disabled={disabled}
        onClick={() => {
          step(1);
        }}
      >
        <span aria-hidden>→</span>
      </button>
    </div>
  );
}

export default function PreferencesProfilePictureField({
  disabled,
}: {
  disabled: boolean;
}) {
  const { user } = useAuth();
  const {
    preferences: prefsRaw,
    profilePictureUploadsAvailable,
    updatePreferences,
  } = useUserPreferences();
  const preferences = prefsRaw as UserPreferencesState;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const savedMode = normalizeSavedMode(preferences);
  const savedPictureUrl = preferences.profilePictureUrl ?? null;
  const savedDicebearSeed = preferences.profileAvatarDicebearSeed ?? null;
  const savedInitialsColor = preferences.profileAvatarInitialsColor ?? null;
  const savedGeneratedLook = effectiveGeneratedAvatarLook(preferences);

  const [draftMode, setDraftMode] = useState<ProfileAvatarMode>(savedMode);
  const [draftSeed, setDraftSeed] = useState(savedDicebearSeed ?? '');
  const [draftGenerated, setDraftGenerated] =
    useState<EffectiveGeneratedAvatarLook>(savedGeneratedLook);
  const [pendingPhotoFile, setPendingPhotoFile] = useState<File | null>(null);
  const [pendingPhotoObjectUrl, setPendingPhotoObjectUrl] = useState<
    string | null
  >(null);
  const [draftInitialsColor, setDraftInitialsColor] = useState<string | null>(
    savedInitialsColor,
  );

  const prefsSyncKey = `${preferences.profileAvatarMode}-${preferences.profileAvatarDicebearSeed ?? ''}-${preferences.profileAvatarGeneratedBaseColor ?? ''}-${preferences.profileAvatarGeneratedBackgroundColor ?? ''}-${preferences.profileAvatarGeneratedMouth ?? ''}-${preferences.profileAvatarGeneratedMouthColor ?? ''}-${preferences.profileAvatarGeneratedEyes ?? ''}-${preferences.profileAvatarGeneratedEyesColor ?? ''}-${preferences.profileAvatarGeneratedEyebrows ?? ''}-${preferences.profileAvatarGeneratedEyebrowsColor ?? ''}-${preferences.profileAvatarGeneratedHair ?? ''}-${preferences.profileAvatarGeneratedHairColor ?? ''}-${preferences.profileAvatarGeneratedShirt ?? ''}-${preferences.profileAvatarGeneratedShirtColor ?? ''}-${preferences.profileAvatarGeneratedFacialHair ?? ''}-${preferences.profileAvatarGeneratedFacialHairColor ?? ''}-${preferences.profileAvatarGeneratedGlasses ?? ''}-${preferences.profileAvatarGeneratedGlassesColor ?? ''}-${preferences.profileAvatarGeneratedEarrings ?? ''}-${preferences.profileAvatarGeneratedEarringColor ?? ''}-${preferences.profilePictureKey ?? ''}-${preferences.profileAvatarInitialsColor ?? ''}`;

  // biome-ignore lint/correctness/useExhaustiveDependencies: reset draft only when saved prefs identity changes (prefsSyncKey); preferences matches that render
  useEffect(() => {
    const m = normalizeSavedMode(preferences);
    setDraftMode(m);
    setDraftSeed(preferences.profileAvatarDicebearSeed ?? '');
    setDraftGenerated(effectiveGeneratedAvatarLook(preferences));
    setDraftInitialsColor(preferences.profileAvatarInitialsColor ?? null);
    setPendingPhotoFile(null);
    setPendingPhotoObjectUrl((prev) => {
      if (prev) {
        URL.revokeObjectURL(prev);
      }
      return null;
    });
  }, [prefsSyncKey]);

  const seedSavedNorm = (savedDicebearSeed ?? '').trim();
  const seedDraftNorm = draftSeed.trim().slice(0, DICEBEAR_SEED_MAX_LENGTH);

  const isDirty = (() => {
    if (draftMode !== savedMode) {
      return true;
    }
    if (draftMode === 'generated') {
      if (seedDraftNorm !== seedSavedNorm) {
        return true;
      }
      if (!generatedAvatarLookEqual(draftGenerated, savedGeneratedLook)) {
        return true;
      }
    }
    if (draftMode === 'photo' && pendingPhotoFile !== null) {
      return true;
    }
    if (draftMode === 'initials') {
      if (
        normInitialsColor(draftInitialsColor) !==
        normInitialsColor(savedInitialsColor)
      ) {
        return true;
      }
    }
    return false;
  })();

  const discardDraft = useCallback(() => {
    setError(null);
    const m = normalizeSavedMode(preferences);
    setDraftMode(m);
    setDraftSeed(preferences.profileAvatarDicebearSeed ?? '');
    setDraftGenerated(effectiveGeneratedAvatarLook(preferences));
    setDraftInitialsColor(preferences.profileAvatarInitialsColor ?? null);
    setPendingPhotoFile(null);
    setPendingPhotoObjectUrl((prev) => {
      if (prev) {
        URL.revokeObjectURL(prev);
      }
      return null;
    });
  }, [preferences]);

  const handleSave = useCallback(async () => {
    if (!user) {
      return;
    }
    setError(null);
    setBusy(true);
    try {
      if (draftMode === 'generated') {
        const seedNext = seedDraftNorm.length === 0 ? null : seedDraftNorm;
        await updatePreferences({
          profileAvatarMode: 'lorelei',
          profilePictureKey: null,
          profileAvatarGeneratedStyle: DEFAULT_DICEBEAR_STYLE,
          profileAvatarDicebearSeed: seedNext,
          profileAvatarCustomSvg: null,
          profileAvatarGeneratedBaseColor: draftGenerated.baseColor,
          profileAvatarGeneratedBackgroundColor: draftGenerated.backgroundColor,
          profileAvatarGeneratedMouth: draftGenerated.mouth,
          profileAvatarGeneratedMouthColor: draftGenerated.mouthColor,
          profileAvatarGeneratedEyes: draftGenerated.eyes,
          profileAvatarGeneratedEyesColor: draftGenerated.eyesColor,
          profileAvatarGeneratedEyebrows: draftGenerated.eyebrows,
          profileAvatarGeneratedEyebrowsColor: draftGenerated.eyebrowsColor,
          profileAvatarGeneratedHair: draftGenerated.hair,
          profileAvatarGeneratedHairColor: draftGenerated.hairColor,
          profileAvatarGeneratedShirt: draftGenerated.shirt,
          profileAvatarGeneratedShirtColor: draftGenerated.shirtColor,
          profileAvatarGeneratedFacialHair: draftGenerated.facialHair,
          profileAvatarGeneratedFacialHairColor: draftGenerated.facialHairColor,
          profileAvatarGeneratedGlasses: draftGenerated.glasses,
          profileAvatarGeneratedGlassesColor: draftGenerated.glassesColor,
          profileAvatarGeneratedEarrings: draftGenerated.earrings,
          profileAvatarGeneratedEarringColor: draftGenerated.earringColor,
          profileAvatarInitialsColor: null,
        });
      } else if (draftMode === 'initials') {
        await updatePreferences({
          profileAvatarMode: 'initials',
          profilePictureKey: null,
          profileAvatarDicebearSeed: null,
          profileAvatarCustomSvg: null,
          ...CLEAR_GENERATED_LOOK,
          profileAvatarInitialsColor: draftInitialsColor,
        });
      } else if (draftMode === 'photo') {
        if (pendingPhotoFile) {
          const presignResp = await authenticatedFetch(
            `${import.meta.env.VITE_BASE_URL || ''}/me/profile-picture/upload-url`,
            {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                contentType: pendingPhotoFile.type,
                contentLength: pendingPhotoFile.size,
              }),
            },
          );
          const presignBody = await presignResp.json().catch(() => ({}));
          if (!presignResp.ok) {
            throw new Error(presignBody.error || 'Could not start upload');
          }
          const uploadUrl = presignBody.uploadUrl as string | undefined;
          const key = presignBody.key as string | undefined;
          if (!uploadUrl || !key) {
            throw new Error('Invalid upload response');
          }
          const putResp = await fetch(uploadUrl, {
            method: 'PUT',
            headers: { 'Content-Type': pendingPhotoFile.type },
            body: pendingPhotoFile,
          });
          if (!putResp.ok) {
            throw new Error('Upload to storage failed');
          }
          await updatePreferences({
            profilePictureKey: key,
            profileAvatarMode: 'photo',
            profileAvatarCustomSvg: null,
            profileAvatarDicebearSeed: null,
            ...CLEAR_GENERATED_LOOK,
            profileAvatarInitialsColor: null,
          });
        } else {
          await updatePreferences({
            profileAvatarMode: 'photo',
            profileAvatarInitialsColor: null,
            ...CLEAR_GENERATED_LOOK,
          });
        }
      }
      setPendingPhotoFile(null);
      setPendingPhotoObjectUrl((prev) => {
        if (prev) {
          URL.revokeObjectURL(prev);
        }
        return null;
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save');
    } finally {
      setBusy(false);
    }
  }, [
    user,
    draftMode,
    pendingPhotoFile,
    seedDraftNorm,
    draftGenerated,
    draftInitialsColor,
    updatePreferences,
  ]);

  const handleShuffleAll = useCallback(() => {
    setDraftSeed(crypto.randomUUID());
    setDraftGenerated(randomGeneratedAvatarLook());
  }, []);

  const handleFileChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) {
      return;
    }
    setPendingPhotoFile(file);
    setPendingPhotoObjectUrl((prev) => {
      if (prev) {
        URL.revokeObjectURL(prev);
      }
      return URL.createObjectURL(file);
    });
  }, []);

  const handleRemovePhoto = useCallback(() => {
    setDraftMode('initials');
    setPendingPhotoFile(null);
    setPendingPhotoObjectUrl((prev) => {
      if (prev) {
        URL.revokeObjectURL(prev);
      }
      return null;
    });
  }, []);

  useEffect(() => {
    return () => {
      if (pendingPhotoObjectUrl) {
        URL.revokeObjectURL(pendingPhotoObjectUrl);
      }
    };
  }, [pendingPhotoObjectUrl]);

  if (!user) {
    return null;
  }

  const previewPhotoUrl =
    draftMode === 'photo'
      ? (pendingPhotoObjectUrl ?? savedPictureUrl)
      : savedPictureUrl;

  const photoDisabled =
    disabled ||
    busy ||
    !profilePictureUploadsAvailable ||
    draftMode !== 'photo';

  const controlsDisabled = disabled || busy;

  return (
    <div className='preferences-profile-picture'>
      {error ? (
        <div
          className='preferences-banner preferences-banner--error preferences-profile-picture__error'
          role='alert'
        >
          {error}
        </div>
      ) : null}

      <div className='preferences-profile-picture__mode-picker'>
        <div
          className='preferences-profile-picture__segmented'
          role='radiogroup'
          aria-label='Profile picture mode'
        >
          {MODES.map(({ value, label }) => (
            <button
              key={value}
              type='button'
              role='radio'
              aria-checked={draftMode === value}
              className='preferences-profile-picture__segment'
              data-active={draftMode === value ? 'true' : 'false'}
              disabled={controlsDisabled}
              onClick={() => {
                setDraftMode(value);
                if (value !== 'photo') {
                  setPendingPhotoFile(null);
                  setPendingPhotoObjectUrl((prev) => {
                    if (prev) {
                      URL.revokeObjectURL(prev);
                    }
                    return null;
                  });
                }
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div
        className='preferences-profile-picture__preview'
        style={
          {
            '--preferences-profile-picture-preview-px':
              PREFERENCES_PROFILE_PICTURE_PREVIEW_PX,
          } as CSSProperties
        }
      >
        <ProfileAvatar
          key={`${draftMode}-${previewPhotoUrl ?? ''}-${draftSeed}-${draftGenerated.backgroundColor}-${draftGenerated.baseColor}-${draftGenerated.eyes}-${draftGenerated.eyesColor}-${draftGenerated.eyebrows}-${draftGenerated.eyebrowsColor}-${draftGenerated.mouth}-${draftGenerated.mouthColor}-${draftGenerated.hair}-${draftGenerated.hairColor}-${draftGenerated.shirt}-${draftGenerated.shirtColor}-${draftGenerated.facialHair}-${draftGenerated.facialHairColor}-${draftGenerated.glasses}-${draftGenerated.glassesColor}-${draftGenerated.earrings}-${draftGenerated.earringColor}-${draftInitialsColor ?? ''}`}
          user={user}
          mode={draftMode}
          profilePictureUrl={previewPhotoUrl}
          profileAvatarDicebearSeed={
            draftSeed.trim().length > 0 ? draftSeed.trim() : null
          }
          profileAvatarGeneratedBaseColor={
            draftMode === 'generated' ? draftGenerated.baseColor : null
          }
          profileAvatarGeneratedBackgroundColor={
            draftMode === 'generated' ? draftGenerated.backgroundColor : null
          }
          profileAvatarGeneratedMouth={
            draftMode === 'generated' ? draftGenerated.mouth : null
          }
          profileAvatarGeneratedMouthColor={
            draftMode === 'generated' ? draftGenerated.mouthColor : null
          }
          profileAvatarGeneratedEyes={
            draftMode === 'generated' ? draftGenerated.eyes : null
          }
          profileAvatarGeneratedEyesColor={
            draftMode === 'generated' ? draftGenerated.eyesColor : null
          }
          profileAvatarGeneratedEyebrows={
            draftMode === 'generated' ? draftGenerated.eyebrows : null
          }
          profileAvatarGeneratedEyebrowsColor={
            draftMode === 'generated' ? draftGenerated.eyebrowsColor : null
          }
          profileAvatarGeneratedHair={
            draftMode === 'generated' ? draftGenerated.hair : null
          }
          profileAvatarGeneratedHairColor={
            draftMode === 'generated' ? draftGenerated.hairColor : null
          }
          profileAvatarGeneratedShirt={
            draftMode === 'generated' ? draftGenerated.shirt : null
          }
          profileAvatarGeneratedShirtColor={
            draftMode === 'generated' ? draftGenerated.shirtColor : null
          }
          profileAvatarGeneratedFacialHair={
            draftMode === 'generated' ? draftGenerated.facialHair : null
          }
          profileAvatarGeneratedFacialHairColor={
            draftMode === 'generated' ? draftGenerated.facialHairColor : null
          }
          profileAvatarGeneratedGlasses={
            draftMode === 'generated' ? draftGenerated.glasses : null
          }
          profileAvatarGeneratedGlassesColor={
            draftMode === 'generated' ? draftGenerated.glassesColor : null
          }
          profileAvatarGeneratedEarrings={
            draftMode === 'generated' ? draftGenerated.earrings : null
          }
          profileAvatarGeneratedEarringColor={
            draftMode === 'generated' ? draftGenerated.earringColor : null
          }
          profileAvatarInitialsColor={
            draftMode === 'initials' ? draftInitialsColor : null
          }
          size={PREFERENCES_PROFILE_PICTURE_PREVIEW_PX}
          className='preferences-profile-picture__avatar'
        />
      </div>

      <div className='preferences-profile-picture__post-preview'>
        {draftMode === 'initials' ? (
          <div className='preferences-profile-picture__mode-detail'>
            <div className='preferences-row preferences-row--align-start'>
              <label
                className='preferences-row-key'
                htmlFor='preferences-initials-color'
              >
                Background
              </label>
              <div className='preferences-profile-picture__initials-color'>
                <input
                  id='preferences-initials-color'
                  type='color'
                  className='preferences-profile-picture__color-input'
                  disabled={controlsDisabled}
                  value={
                    draftInitialsColor ??
                    PROFILE_AVATAR_INITIALS_COLOR_PICKER_FALLBACK
                  }
                  onChange={(e) => {
                    setDraftInitialsColor(e.target.value);
                  }}
                  aria-label='Initials background color'
                />
              </div>
            </div>
          </div>
        ) : null}

        {draftMode === 'generated' ? (
          <div className='preferences-profile-picture__generated-block'>
            <table className='preferences-profile-picture__generated-table'>
              <thead>
                <tr>
                  <th
                    scope='col'
                    className='preferences-profile-picture__generated-th-type'
                  >
                    Type
                  </th>
                  <th
                    scope='col'
                    className='preferences-profile-picture__generated-th-opt'
                  >
                    Style
                  </th>
                  <th
                    scope='col'
                    className='preferences-profile-picture__generated-th-color'
                  >
                    Color
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <th scope='row'>Skin tone</th>
                  <td
                    className='preferences-profile-picture__generated-td-skin-placeholder'
                    aria-hidden
                  />
                  <td>
                    <GeneratedPresetStepper
                      presets={GENERATED_AVATAR_SKIN_PRESETS}
                      value={draftGenerated.baseColor}
                      disabled={controlsDisabled}
                      groupLabel='Skin tone'
                      onChange={(baseColor) => {
                        setDraftGenerated((prev) => ({ ...prev, baseColor }));
                      }}
                    />
                  </td>
                </tr>
                <tr>
                  <th scope='row'>Background</th>
                  <td
                    className='preferences-profile-picture__generated-td-skin-placeholder'
                    aria-hidden
                  />
                  <td>
                    <GeneratedPresetStepper
                      presets={GENERATED_AVATAR_BACKGROUND_COLOR_PRESETS}
                      value={draftGenerated.backgroundColor}
                      disabled={controlsDisabled}
                      groupLabel='Background color'
                      onChange={(backgroundColor) => {
                        setDraftGenerated((prev) => ({
                          ...prev,
                          backgroundColor,
                        }));
                      }}
                    />
                  </td>
                </tr>
                <tr>
                  <th scope='row'>Hair</th>
                  <td>
                    <GeneratedStyleStepper
                      choices={GENERATED_AVATAR_HAIR_STYLE_CHOICES}
                      value={draftGenerated.hair}
                      disabled={controlsDisabled}
                      groupLabel='Hair style'
                      onChange={(hair) => {
                        setDraftGenerated((prev) => ({ ...prev, hair }));
                      }}
                    />
                  </td>
                  <td>
                    <GeneratedPresetStepper
                      presets={GENERATED_AVATAR_HAIR_COLOR_PRESETS}
                      value={draftGenerated.hairColor}
                      disabled={controlsDisabled}
                      groupLabel='Hair color'
                      onChange={(hairColor) => {
                        setDraftGenerated((prev) => ({ ...prev, hairColor }));
                      }}
                    />
                  </td>
                </tr>
                <tr>
                  <th scope='row'>Eyebrows</th>
                  <td>
                    <GeneratedStyleStepper
                      choices={GENERATED_AVATAR_EYEBROWS_CHOICES}
                      value={draftGenerated.eyebrows}
                      disabled={controlsDisabled}
                      groupLabel='Eyebrow shape'
                      onChange={(eyebrows) => {
                        setDraftGenerated((prev) => ({ ...prev, eyebrows }));
                      }}
                    />
                  </td>
                  <td>
                    <GeneratedPresetStepper
                      presets={GENERATED_AVATAR_EYEBROWS_COLOR_PRESETS}
                      value={draftGenerated.eyebrowsColor}
                      disabled={controlsDisabled}
                      groupLabel='Eyebrow color'
                      onChange={(eyebrowsColor) => {
                        setDraftGenerated((prev) => ({
                          ...prev,
                          eyebrowsColor,
                        }));
                      }}
                    />
                  </td>
                </tr>
                <tr>
                  <th scope='row'>Eyes</th>
                  <td>
                    <GeneratedStyleStepper
                      choices={GENERATED_AVATAR_EYES_CHOICES}
                      value={draftGenerated.eyes}
                      disabled={controlsDisabled}
                      groupLabel='Eye shape'
                      onChange={(eyes) => {
                        setDraftGenerated((prev) => ({ ...prev, eyes }));
                      }}
                    />
                  </td>
                  <td>
                    <GeneratedPresetStepper
                      presets={GENERATED_AVATAR_EYES_COLOR_PRESETS}
                      value={draftGenerated.eyesColor}
                      disabled={controlsDisabled}
                      groupLabel='Eye color'
                      onChange={(eyesColor) => {
                        setDraftGenerated((prev) => ({ ...prev, eyesColor }));
                      }}
                    />
                  </td>
                </tr>
                <tr>
                  <th scope='row'>Mouth</th>
                  <td>
                    <GeneratedStyleStepper
                      choices={GENERATED_AVATAR_MOUTH_CHOICES}
                      value={draftGenerated.mouth}
                      disabled={controlsDisabled}
                      groupLabel='Mouth shape'
                      onChange={(mouth) => {
                        setDraftGenerated((prev) => ({ ...prev, mouth }));
                      }}
                    />
                  </td>
                  <td>
                    <GeneratedPresetStepper
                      presets={GENERATED_AVATAR_MOUTH_COLOR_PRESETS}
                      value={draftGenerated.mouthColor}
                      disabled={controlsDisabled}
                      groupLabel='Mouth color'
                      onChange={(mouthColor) => {
                        setDraftGenerated((prev) => ({ ...prev, mouthColor }));
                      }}
                    />
                  </td>
                </tr>
                <tr>
                  <th scope='row'>Facial hair</th>
                  <td>
                    <GeneratedStyleStepper
                      choices={GENERATED_AVATAR_FACIAL_HAIR_CHOICES}
                      value={draftGenerated.facialHair}
                      disabled={controlsDisabled}
                      groupLabel='Facial hair'
                      onChange={(facialHair) => {
                        setDraftGenerated((prev) => ({ ...prev, facialHair }));
                      }}
                    />
                  </td>
                  <td>
                    <GeneratedPresetStepper
                      presets={GENERATED_AVATAR_FACIAL_HAIR_COLOR_PRESETS}
                      value={draftGenerated.facialHairColor}
                      disabled={controlsDisabled}
                      groupLabel='Facial hair color'
                      onChange={(facialHairColor) => {
                        setDraftGenerated((prev) => ({
                          ...prev,
                          facialHairColor,
                        }));
                      }}
                    />
                  </td>
                </tr>
                <tr>
                  <th scope='row'>Shirt</th>
                  <td>
                    <GeneratedStyleStepper
                      choices={GENERATED_AVATAR_SHIRT_CHOICES}
                      value={draftGenerated.shirt}
                      disabled={controlsDisabled}
                      groupLabel='Shirt style'
                      onChange={(shirt) => {
                        setDraftGenerated((prev) => ({ ...prev, shirt }));
                      }}
                    />
                  </td>
                  <td>
                    <GeneratedPresetStepper
                      presets={GENERATED_AVATAR_SHIRT_COLOR_PRESETS}
                      value={draftGenerated.shirtColor}
                      disabled={controlsDisabled}
                      groupLabel='Shirt color'
                      onChange={(shirtColor) => {
                        setDraftGenerated((prev) => ({ ...prev, shirtColor }));
                      }}
                    />
                  </td>
                </tr>
                <tr>
                  <th scope='row'>Glasses</th>
                  <td>
                    <GeneratedStyleStepper
                      choices={GENERATED_AVATAR_GLASSES_CHOICES}
                      value={draftGenerated.glasses}
                      disabled={controlsDisabled}
                      groupLabel='Glasses'
                      onChange={(glasses) => {
                        setDraftGenerated((prev) => ({ ...prev, glasses }));
                      }}
                    />
                  </td>
                  <td>
                    <GeneratedPresetStepper
                      presets={GENERATED_AVATAR_GLASSES_COLOR_PRESETS}
                      value={draftGenerated.glassesColor}
                      disabled={controlsDisabled}
                      groupLabel='Glasses color'
                      onChange={(glassesColor) => {
                        setDraftGenerated((prev) => ({
                          ...prev,
                          glassesColor,
                        }));
                      }}
                    />
                  </td>
                </tr>
                <tr>
                  <th scope='row'>Earrings</th>
                  <td>
                    <GeneratedStyleStepper
                      choices={GENERATED_AVATAR_EARRINGS_CHOICES}
                      value={draftGenerated.earrings}
                      disabled={controlsDisabled}
                      groupLabel='Earrings'
                      onChange={(earrings) => {
                        setDraftGenerated((prev) => ({ ...prev, earrings }));
                      }}
                    />
                  </td>
                  <td>
                    <GeneratedPresetStepper
                      presets={GENERATED_AVATAR_EARRING_COLOR_PRESETS}
                      value={draftGenerated.earringColor}
                      disabled={controlsDisabled}
                      groupLabel='Earring color'
                      onChange={(earringColor) => {
                        setDraftGenerated((prev) => ({
                          ...prev,
                          earringColor,
                        }));
                      }}
                    />
                  </td>
                </tr>
              </tbody>
            </table>

            <div className='preferences-profile-picture__shuffle-row'>
              <button
                type='button'
                className='preferences-profile-picture__photo-btn'
                disabled={controlsDisabled}
                onClick={handleShuffleAll}
              >
                Shuffle all
              </button>
            </div>
          </div>
        ) : null}

        {draftMode === 'photo' ? (
          !profilePictureUploadsAvailable ? (
            <div className='preferences-profile-picture__mode-detail'>
              <div className='preferences-row preferences-row--align-start'>
                <span className='preferences-row-key'>Photo</span>
                <p className='preferences-profile-picture__upload-disabled'>
                  Photo upload is not available (set S3_PROFILE_PICTURES_BUCKET
                  and AWS_REGION on the server).
                </p>
              </div>
            </div>
          ) : (
            <div className='preferences-profile-picture__mode-detail'>
              <div className='preferences-row preferences-row--align-start'>
                <label
                  className='preferences-row-key'
                  htmlFor='preferences-photo-file'
                >
                  Photo
                </label>
                <div className='preferences-profile-picture__photo-buttons'>
                  <input
                    id='preferences-photo-file'
                    ref={fileInputRef}
                    type='file'
                    accept='image/jpeg,image/png,image/webp,image/gif'
                    className='preferences-profile-picture__file-input'
                    onChange={handleFileChange}
                  />
                  <button
                    type='button'
                    className='preferences-profile-picture__photo-btn'
                    disabled={photoDisabled}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {savedPictureUrl || pendingPhotoFile
                      ? 'Replace image…'
                      : 'Choose image…'}
                  </button>
                  {savedPictureUrl || pendingPhotoFile ? (
                    <button
                      type='button'
                      className='preferences-profile-picture__photo-btn'
                      disabled={controlsDisabled}
                      onClick={handleRemovePhoto}
                    >
                      Remove photo
                    </button>
                  ) : null}
                </div>
              </div>
            </div>
          )
        ) : null}
      </div>

      {isDirty ? (
        <div className='preferences-profile-picture__save-row'>
          <button
            type='button'
            className='button success small preferences-profile-picture__save-primary'
            disabled={controlsDisabled}
            onClick={() => {
              void handleSave();
            }}
          >
            Save
          </button>
          <button
            type='button'
            className='button secondary small preferences-profile-picture__save-secondary'
            disabled={controlsDisabled}
            onClick={discardDraft}
          >
            Discard changes
          </button>
        </div>
      ) : null}
    </div>
  );
}
