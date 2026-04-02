import type { Options as DicebearGeneratedAvatarStyleOptions } from '@dicebear/micah';

import {
  DEFAULT_GENERATED_AVATAR_SKIN_HEX,
  GENERATED_AVATAR_SKIN_PRESETS,
  normalizeGeneratedAvatarBaseColor,
} from './generatedAvatarSkin.js';

/** `hair` option values (DiceBear schema order). */
export const GENERATED_AVATAR_HAIR_IDS = [
  'fonze',
  'mrT',
  'dougFunny',
  'mrClean',
  'dannyPhantom',
  'full',
  'turban',
  'pixie',
] as const;

export type GeneratedAvatarHairId = (typeof GENERATED_AVATAR_HAIR_IDS)[number];

export const GENERATED_AVATAR_SHIRT_IDS = ['open', 'crew', 'collared'] as const;
export type GeneratedAvatarShirtId =
  (typeof GENERATED_AVATAR_SHIRT_IDS)[number];

export const GENERATED_AVATAR_FACIAL_HAIR_IDS = [
  'none',
  'beard',
  'scruff',
] as const;
export type GeneratedAvatarFacialHairChoice =
  (typeof GENERATED_AVATAR_FACIAL_HAIR_IDS)[number];

export const GENERATED_AVATAR_GLASSES_IDS = [
  'none',
  'round',
  'square',
] as const;
export type GeneratedAvatarGlassesChoice =
  (typeof GENERATED_AVATAR_GLASSES_IDS)[number];

export const GENERATED_AVATAR_EARRINGS_IDS = ['none', 'hoop', 'stud'] as const;
export type GeneratedAvatarEarringsChoice =
  (typeof GENERATED_AVATAR_EARRINGS_IDS)[number];

/** `mouth` shapes (order matches dicebear.com UI). */
export const GENERATED_AVATAR_MOUTH_IDS = [
  'frown',
  'laughing',
  'nervous',
  'pucker',
  'sad',
  'smile',
  'smirk',
  'surprised',
] as const;

export type GeneratedAvatarMouthId =
  (typeof GENERATED_AVATAR_MOUTH_IDS)[number];

/** `eyes` option ids. */
export const GENERATED_AVATAR_EYES_IDS = [
  'eyes',
  'round',
  'eyesShadow',
  'smiling',
  'smilingShadow',
] as const;

export type GeneratedAvatarEyesId = (typeof GENERATED_AVATAR_EYES_IDS)[number];

/** `eyebrows` option ids. Top-to-bottom stepper order. */
export const GENERATED_AVATAR_EYEBROWS_IDS = [
  'down',
  'eyelashesDown',
  'eyelashesUp',
  'up',
] as const;

export type GeneratedAvatarEyebrowsId =
  (typeof GENERATED_AVATAR_EYEBROWS_IDS)[number];

/** Curated hex presets (no `#`). */
export const GENERATED_AVATAR_HAIR_COLOR_PRESETS = [
  '1a1a1a',
  '4a3728',
  '6b4423',
  '8b4513',
  'c4a574',
  'd4a574',
  'e8d5c4',
  'f4d150',
] as const;

export const GENERATED_AVATAR_SHIRT_COLOR_PRESETS = [
  '1a1a2e',
  '2d4a6f',
  '3d6b4f',
  '6b4423',
  '9287ff',
  'ac6651',
  'd2eff3',
  'ffffff',
] as const;

export const GENERATED_AVATAR_FACIAL_HAIR_COLOR_PRESETS = [
  '1a1a1a',
  '3d2914',
  '5c3d2e',
  '8b7355',
  'b0b0b0',
] as const;

export const GENERATED_AVATAR_GLASSES_COLOR_PRESETS = [
  '1a1a1a',
  '3d2914',
  '2d4a6f',
  '6b5a3a',
  'c4a574',
] as const;

export const GENERATED_AVATAR_EARRING_COLOR_PRESETS = [
  'f4d150',
  'c0c0c0',
  'fc909f',
  '9287ff',
  '77311d',
] as const;

export const GENERATED_AVATAR_MOUTH_COLOR_PRESETS = [
  '000000',
  '5c3d2e',
  '8b2942',
  'c45c6a',
  'e8a598',
  'ffffff',
] as const;

export const GENERATED_AVATAR_EYES_COLOR_PRESETS = [
  '1a1a1a',
  '3d2914',
  '4a3728',
  '6b4423',
  '2d4a6f',
  '9287ff',
  'ffffff',
] as const;

export const GENERATED_AVATAR_EYEBROWS_COLOR_PRESETS = [
  '000000',
  '3d2914',
  '5c3d2e',
  '6b4423',
  '8b4513',
  'a67c52',
] as const;

/** DiceBear core `backgroundColor` presets (6-digit hex, no `#`). White first (default). */
export const GENERATED_AVATAR_BACKGROUND_HEX_PRESETS = [
  'ffffff',
  'f0f4f8',
  'e8eef5',
  'd2eff3',
  'c8e6d0',
  '1a1a2e',
  '2d4a6f',
  '3d6b4f',
  '6b4423',
  '9287ff',
] as const;

export const GENERATED_AVATAR_BACKGROUND_COLOR_PRESETS =
  GENERATED_AVATAR_BACKGROUND_HEX_PRESETS;

export const DEFAULT_GENERATED_AVATAR_HAIR: GeneratedAvatarHairId = 'fonze';
export const DEFAULT_GENERATED_AVATAR_HAIR_COLOR =
  GENERATED_AVATAR_HAIR_COLOR_PRESETS[1]!;
export const DEFAULT_GENERATED_AVATAR_SHIRT: GeneratedAvatarShirtId = 'crew';
export const DEFAULT_GENERATED_AVATAR_SHIRT_COLOR =
  GENERATED_AVATAR_SHIRT_COLOR_PRESETS[4]!;
export const DEFAULT_GENERATED_AVATAR_FACIAL_HAIR: GeneratedAvatarFacialHairChoice =
  'none';
export const DEFAULT_GENERATED_AVATAR_FACIAL_HAIR_COLOR =
  GENERATED_AVATAR_FACIAL_HAIR_COLOR_PRESETS[2]!;
export const DEFAULT_GENERATED_AVATAR_GLASSES: GeneratedAvatarGlassesChoice =
  'none';
export const DEFAULT_GENERATED_AVATAR_GLASSES_COLOR =
  GENERATED_AVATAR_GLASSES_COLOR_PRESETS[0]!;
export const DEFAULT_GENERATED_AVATAR_EARRINGS: GeneratedAvatarEarringsChoice =
  'none';
export const DEFAULT_GENERATED_AVATAR_EARRING_COLOR =
  GENERATED_AVATAR_EARRING_COLOR_PRESETS[0]!;
export const DEFAULT_GENERATED_AVATAR_MOUTH: GeneratedAvatarMouthId = 'smile';
export const DEFAULT_GENERATED_AVATAR_MOUTH_COLOR =
  GENERATED_AVATAR_MOUTH_COLOR_PRESETS[0]!;
export const DEFAULT_GENERATED_AVATAR_EYES: GeneratedAvatarEyesId = 'eyes';
export const DEFAULT_GENERATED_AVATAR_EYES_COLOR =
  GENERATED_AVATAR_EYES_COLOR_PRESETS[0]!;
export const DEFAULT_GENERATED_AVATAR_EYEBROWS: GeneratedAvatarEyebrowsId =
  'up';
export const DEFAULT_GENERATED_AVATAR_EYEBROWS_COLOR =
  GENERATED_AVATAR_EYEBROWS_COLOR_PRESETS[0]!;
export const DEFAULT_GENERATED_AVATAR_BACKGROUND = 'ffffff';

const SHIRT_SET = new Set<string>(GENERATED_AVATAR_SHIRT_IDS);
const FACIAL_SET = new Set<string>(GENERATED_AVATAR_FACIAL_HAIR_IDS);
const GLASSES_SET = new Set<string>(GENERATED_AVATAR_GLASSES_IDS);
const EARRINGS_SET = new Set<string>(GENERATED_AVATAR_EARRINGS_IDS);

function inPreset(raw: unknown, presets: readonly string[]): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const t = raw.trim().replace(/^#/, '').toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(t)) {
    return null;
  }
  return presets.includes(t) ? t : null;
}

export function normalizeGeneratedAvatarHairId(
  raw: unknown,
): GeneratedAvatarHairId | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const t = raw.trim();
  const hit = GENERATED_AVATAR_HAIR_IDS.find(
    (id) => id.toLowerCase() === t.toLowerCase(),
  );
  return hit ?? null;
}

export function normalizeGeneratedAvatarShirtId(
  raw: unknown,
): GeneratedAvatarShirtId | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const t = raw.trim().toLowerCase();
  return SHIRT_SET.has(t) ? (t as GeneratedAvatarShirtId) : null;
}

export function normalizeGeneratedAvatarFacialHairChoice(
  raw: unknown,
): GeneratedAvatarFacialHairChoice | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const t = raw.trim().toLowerCase();
  return FACIAL_SET.has(t) ? (t as GeneratedAvatarFacialHairChoice) : null;
}

export function normalizeGeneratedAvatarGlassesChoice(
  raw: unknown,
): GeneratedAvatarGlassesChoice | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const t = raw.trim().toLowerCase();
  return GLASSES_SET.has(t) ? (t as GeneratedAvatarGlassesChoice) : null;
}

export function normalizeGeneratedAvatarEarringsChoice(
  raw: unknown,
): GeneratedAvatarEarringsChoice | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const t = raw.trim().toLowerCase();
  return EARRINGS_SET.has(t) ? (t as GeneratedAvatarEarringsChoice) : null;
}

export function normalizeGeneratedAvatarHairColor(raw: unknown): string | null {
  return inPreset(raw, GENERATED_AVATAR_HAIR_COLOR_PRESETS);
}

export function normalizeGeneratedAvatarShirtColor(
  raw: unknown,
): string | null {
  return inPreset(raw, GENERATED_AVATAR_SHIRT_COLOR_PRESETS);
}

export function normalizeGeneratedAvatarFacialHairColor(
  raw: unknown,
): string | null {
  return inPreset(raw, GENERATED_AVATAR_FACIAL_HAIR_COLOR_PRESETS);
}

export function normalizeGeneratedAvatarGlassesColor(
  raw: unknown,
): string | null {
  return inPreset(raw, GENERATED_AVATAR_GLASSES_COLOR_PRESETS);
}

export function normalizeGeneratedAvatarEarringColor(
  raw: unknown,
): string | null {
  return inPreset(raw, GENERATED_AVATAR_EARRING_COLOR_PRESETS);
}

export function normalizeGeneratedAvatarMouthId(
  raw: unknown,
): GeneratedAvatarMouthId | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const t = raw.trim();
  const hit = GENERATED_AVATAR_MOUTH_IDS.find(
    (id) => id.toLowerCase() === t.toLowerCase(),
  );
  return hit ?? null;
}

export function normalizeGeneratedAvatarMouthColor(
  raw: unknown,
): string | null {
  return inPreset(raw, GENERATED_AVATAR_MOUTH_COLOR_PRESETS);
}

export function normalizeGeneratedAvatarEyesId(
  raw: unknown,
): GeneratedAvatarEyesId | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const t = raw.trim();
  const hit = GENERATED_AVATAR_EYES_IDS.find(
    (id) => id.toLowerCase() === t.toLowerCase(),
  );
  return hit ?? null;
}

export function normalizeGeneratedAvatarEyebrowsId(
  raw: unknown,
): GeneratedAvatarEyebrowsId | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const t = raw.trim();
  const hit = GENERATED_AVATAR_EYEBROWS_IDS.find(
    (id) => id.toLowerCase() === t.toLowerCase(),
  );
  return hit ?? null;
}

export function normalizeGeneratedAvatarEyesColor(raw: unknown): string | null {
  const preset = inPreset(raw, GENERATED_AVATAR_EYES_COLOR_PRESETS);
  if (preset !== null) {
    return preset;
  }
  if (typeof raw !== 'string') {
    return null;
  }
  const t = raw.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(t)) {
    return t;
  }
  return null;
}

export function normalizeGeneratedAvatarEyebrowsColor(
  raw: unknown,
): string | null {
  return inPreset(raw, GENERATED_AVATAR_EYEBROWS_COLOR_PRESETS);
}

export function normalizeGeneratedAvatarBackgroundColor(
  raw: unknown,
): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const t = raw.trim().toLowerCase();
  if (t === 'transparent') {
    return 'ffffff';
  }
  return inPreset(raw, GENERATED_AVATAR_BACKGROUND_HEX_PRESETS);
}

/** Resolved generated-avatar look for rendering (all fields concrete). */
export type EffectiveGeneratedAvatarLook = {
  baseColor: string;
  /** DiceBear core canvas background (6-digit hex, no `#`). */
  backgroundColor: string;
  mouth: GeneratedAvatarMouthId;
  mouthColor: string;
  eyes: GeneratedAvatarEyesId;
  eyesColor: string;
  /** Shadow/makeup around eyes; matches `eyesColor` from prefs. */
  eyeShadowColor: string;
  eyebrows: GeneratedAvatarEyebrowsId;
  eyebrowsColor: string;
  hair: GeneratedAvatarHairId;
  hairColor: string;
  shirt: GeneratedAvatarShirtId;
  shirtColor: string;
  facialHair: GeneratedAvatarFacialHairChoice;
  facialHairColor: string;
  glasses: GeneratedAvatarGlassesChoice;
  glassesColor: string;
  earrings: GeneratedAvatarEarringsChoice;
  earringColor: string;
};

export type GeneratedAvatarLookPrefs = {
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
  profileAvatarGeneratedBackgroundColor?: string | null;
};

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)]!;
}

/** Random look (uniform over each preset / enum). For “shuffle all”. */
export function randomGeneratedAvatarLook(): EffectiveGeneratedAvatarLook {
  const eyesColor = pickRandom(GENERATED_AVATAR_EYES_COLOR_PRESETS);
  return {
    backgroundColor: pickRandom(GENERATED_AVATAR_BACKGROUND_COLOR_PRESETS),
    baseColor: pickRandom(GENERATED_AVATAR_SKIN_PRESETS),
    mouth: pickRandom(GENERATED_AVATAR_MOUTH_IDS),
    mouthColor: pickRandom(GENERATED_AVATAR_MOUTH_COLOR_PRESETS),
    eyes: pickRandom(GENERATED_AVATAR_EYES_IDS),
    eyesColor,
    eyeShadowColor: eyesColor,
    eyebrows: pickRandom(GENERATED_AVATAR_EYEBROWS_IDS),
    eyebrowsColor: pickRandom(GENERATED_AVATAR_EYEBROWS_COLOR_PRESETS),
    hair: pickRandom(GENERATED_AVATAR_HAIR_IDS),
    hairColor: pickRandom(GENERATED_AVATAR_HAIR_COLOR_PRESETS),
    shirt: pickRandom(GENERATED_AVATAR_SHIRT_IDS),
    shirtColor: pickRandom(GENERATED_AVATAR_SHIRT_COLOR_PRESETS),
    facialHair: pickRandom(GENERATED_AVATAR_FACIAL_HAIR_IDS),
    facialHairColor: pickRandom(GENERATED_AVATAR_FACIAL_HAIR_COLOR_PRESETS),
    glasses: pickRandom(GENERATED_AVATAR_GLASSES_IDS),
    glassesColor: pickRandom(GENERATED_AVATAR_GLASSES_COLOR_PRESETS),
    earrings: pickRandom(GENERATED_AVATAR_EARRINGS_IDS),
    earringColor: pickRandom(GENERATED_AVATAR_EARRING_COLOR_PRESETS),
  };
}

export function generatedAvatarLookEqual(
  a: EffectiveGeneratedAvatarLook,
  b: EffectiveGeneratedAvatarLook,
): boolean {
  return (
    a.backgroundColor === b.backgroundColor &&
    a.baseColor === b.baseColor &&
    a.mouth === b.mouth &&
    a.mouthColor === b.mouthColor &&
    a.eyes === b.eyes &&
    a.eyesColor === b.eyesColor &&
    a.eyeShadowColor === b.eyeShadowColor &&
    a.eyebrows === b.eyebrows &&
    a.eyebrowsColor === b.eyebrowsColor &&
    a.hair === b.hair &&
    a.hairColor === b.hairColor &&
    a.shirt === b.shirt &&
    a.shirtColor === b.shirtColor &&
    a.facialHair === b.facialHair &&
    a.facialHairColor === b.facialHairColor &&
    a.glasses === b.glasses &&
    a.glassesColor === b.glassesColor &&
    a.earrings === b.earrings &&
    a.earringColor === b.earringColor
  );
}

export function effectiveGeneratedAvatarLook(
  prefs: GeneratedAvatarLookPrefs,
): EffectiveGeneratedAvatarLook {
  const backgroundColor =
    normalizeGeneratedAvatarBackgroundColor(
      prefs.profileAvatarGeneratedBackgroundColor,
    ) ?? DEFAULT_GENERATED_AVATAR_BACKGROUND;
  const baseColor =
    normalizeGeneratedAvatarBaseColor(prefs.profileAvatarGeneratedBaseColor) ??
    DEFAULT_GENERATED_AVATAR_SKIN_HEX;
  const eyesColor =
    normalizeGeneratedAvatarEyesColor(prefs.profileAvatarGeneratedEyesColor) ??
    DEFAULT_GENERATED_AVATAR_EYES_COLOR;
  return {
    backgroundColor,
    baseColor,
    mouth:
      normalizeGeneratedAvatarMouthId(prefs.profileAvatarGeneratedMouth) ??
      DEFAULT_GENERATED_AVATAR_MOUTH,
    mouthColor:
      normalizeGeneratedAvatarMouthColor(
        prefs.profileAvatarGeneratedMouthColor,
      ) ?? DEFAULT_GENERATED_AVATAR_MOUTH_COLOR,
    eyes:
      normalizeGeneratedAvatarEyesId(prefs.profileAvatarGeneratedEyes) ??
      DEFAULT_GENERATED_AVATAR_EYES,
    eyesColor,
    eyeShadowColor: eyesColor,
    eyebrows:
      normalizeGeneratedAvatarEyebrowsId(
        prefs.profileAvatarGeneratedEyebrows,
      ) ?? DEFAULT_GENERATED_AVATAR_EYEBROWS,
    eyebrowsColor:
      normalizeGeneratedAvatarEyebrowsColor(
        prefs.profileAvatarGeneratedEyebrowsColor,
      ) ?? DEFAULT_GENERATED_AVATAR_EYEBROWS_COLOR,
    hair:
      normalizeGeneratedAvatarHairId(prefs.profileAvatarGeneratedHair) ??
      DEFAULT_GENERATED_AVATAR_HAIR,
    hairColor:
      normalizeGeneratedAvatarHairColor(
        prefs.profileAvatarGeneratedHairColor,
      ) ?? DEFAULT_GENERATED_AVATAR_HAIR_COLOR,
    shirt:
      normalizeGeneratedAvatarShirtId(prefs.profileAvatarGeneratedShirt) ??
      DEFAULT_GENERATED_AVATAR_SHIRT,
    shirtColor:
      normalizeGeneratedAvatarShirtColor(
        prefs.profileAvatarGeneratedShirtColor,
      ) ?? DEFAULT_GENERATED_AVATAR_SHIRT_COLOR,
    facialHair:
      normalizeGeneratedAvatarFacialHairChoice(
        prefs.profileAvatarGeneratedFacialHair,
      ) ?? DEFAULT_GENERATED_AVATAR_FACIAL_HAIR,
    facialHairColor:
      normalizeGeneratedAvatarFacialHairColor(
        prefs.profileAvatarGeneratedFacialHairColor,
      ) ?? DEFAULT_GENERATED_AVATAR_FACIAL_HAIR_COLOR,
    glasses:
      normalizeGeneratedAvatarGlassesChoice(
        prefs.profileAvatarGeneratedGlasses,
      ) ?? DEFAULT_GENERATED_AVATAR_GLASSES,
    glassesColor:
      normalizeGeneratedAvatarGlassesColor(
        prefs.profileAvatarGeneratedGlassesColor,
      ) ?? DEFAULT_GENERATED_AVATAR_GLASSES_COLOR,
    earrings:
      normalizeGeneratedAvatarEarringsChoice(
        prefs.profileAvatarGeneratedEarrings,
      ) ?? DEFAULT_GENERATED_AVATAR_EARRINGS,
    earringColor:
      normalizeGeneratedAvatarEarringColor(
        prefs.profileAvatarGeneratedEarringColor,
      ) ?? DEFAULT_GENERATED_AVATAR_EARRING_COLOR,
  };
}

export function dicebearGeneratedAvatarOptions(
  look: EffectiveGeneratedAvatarLook,
): DicebearGeneratedAvatarStyleOptions {
  const facialOn = look.facialHair !== 'none';
  const glassesOn = look.glasses !== 'none';
  const earringsOn = look.earrings !== 'none';

  const facialHair: DicebearGeneratedAvatarStyleOptions['facialHair'] = facialOn
    ? [look.facialHair === 'beard' ? 'beard' : 'scruff']
    : ['beard'];
  const glasses: DicebearGeneratedAvatarStyleOptions['glasses'] = glassesOn
    ? [look.glasses === 'round' ? 'round' : 'square']
    : ['round'];
  const earrings: DicebearGeneratedAvatarStyleOptions['earrings'] = earringsOn
    ? [look.earrings === 'hoop' ? 'hoop' : 'stud']
    : ['hoop'];

  return {
    base: ['standard'],
    baseColor: [look.baseColor],
    mouth: [look.mouth],
    mouthColor: [look.mouthColor],
    eyes: [look.eyes],
    eyesColor: [look.eyesColor],
    eyeShadowColor: [look.eyeShadowColor],
    eyebrows: [look.eyebrows],
    eyebrowsColor: [look.eyebrowsColor],
    hair: [look.hair],
    hairColor: [look.hairColor],
    hairProbability: 100,
    shirt: [look.shirt],
    shirtColor: [look.shirtColor],
    facialHair,
    facialHairColor: [look.facialHairColor],
    facialHairProbability: facialOn ? 100 : 0,
    glasses,
    glassesColor: [look.glassesColor],
    glassesProbability: glassesOn ? 100 : 0,
    earrings,
    earringColor: [look.earringColor],
    earringsProbability: earringsOn ? 100 : 0,
  };
}

/** Hair style order matches `GENERATED_AVATAR_HAIR_IDS` (preferences stepper order). */
export const GENERATED_AVATAR_HAIR_STYLE_CHOICES: {
  id: GeneratedAvatarHairId;
  label: string;
}[] = [
  { id: 'fonze', label: 'Slicked' },
  { id: 'mrT', label: 'High top' },
  { id: 'dougFunny', label: 'Lines' },
  { id: 'mrClean', label: 'Minimal' },
  { id: 'dannyPhantom', label: 'Spiky' },
  { id: 'full', label: 'Long' },
  { id: 'turban', label: 'Wrapped' },
  { id: 'pixie', label: 'Pixie' },
];

export const GENERATED_AVATAR_MOUTH_CHOICES: {
  id: GeneratedAvatarMouthId;
  label: string;
}[] = [
  { id: 'frown', label: 'Frown' },
  { id: 'laughing', label: 'Laughing' },
  { id: 'nervous', label: 'Nervous' },
  { id: 'pucker', label: 'Pucker' },
  { id: 'sad', label: 'Sad' },
  { id: 'smile', label: 'Smile' },
  { id: 'smirk', label: 'Smirk' },
  { id: 'surprised', label: 'Surprised' },
];

export const GENERATED_AVATAR_EYES_CHOICES: {
  id: GeneratedAvatarEyesId;
  label: string;
}[] = [
  { id: 'eyes', label: 'Default' },
  { id: 'round', label: 'Round' },
  { id: 'eyesShadow', label: 'Shadow' },
  { id: 'smiling', label: 'Smiling' },
  { id: 'smilingShadow', label: 'Smiling shadow' },
];

export const GENERATED_AVATAR_EYEBROWS_CHOICES: {
  id: GeneratedAvatarEyebrowsId;
  label: string;
}[] = [
  { id: 'down', label: 'Down' },
  { id: 'eyelashesDown', label: 'Lashes down' },
  { id: 'eyelashesUp', label: 'Lashes up' },
  { id: 'up', label: 'Up' },
];

export const GENERATED_AVATAR_SHIRT_CHOICES: {
  id: GeneratedAvatarShirtId;
  label: string;
}[] = [
  { id: 'open', label: 'Open' },
  { id: 'crew', label: 'Crew' },
  { id: 'collared', label: 'Collared' },
];

export const GENERATED_AVATAR_FACIAL_HAIR_CHOICES: {
  id: GeneratedAvatarFacialHairChoice;
  label: string;
}[] = [
  { id: 'none', label: 'None' },
  { id: 'beard', label: 'Beard' },
  { id: 'scruff', label: 'Scruff' },
];

export const GENERATED_AVATAR_GLASSES_CHOICES: {
  id: GeneratedAvatarGlassesChoice;
  label: string;
}[] = [
  { id: 'none', label: 'None' },
  { id: 'round', label: 'Round' },
  { id: 'square', label: 'Square' },
];

export const GENERATED_AVATAR_EARRINGS_CHOICES: {
  id: GeneratedAvatarEarringsChoice;
  label: string;
}[] = [
  { id: 'none', label: 'None' },
  { id: 'hoop', label: 'Hoop' },
  { id: 'stud', label: 'Stud' },
];
