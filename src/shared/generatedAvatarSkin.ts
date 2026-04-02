/** DiceBear `baseColor` presets (face tone). Hex without `#`. */
export const GENERATED_AVATAR_SKIN_PRESETS = [
  '77311d',
  '5c3d2e',
  'ac6651',
  'd4a574',
  'f9c9b6',
] as const;

export const DEFAULT_GENERATED_AVATAR_SKIN_HEX = 'ac6651';

const ALLOW = new Set(
  GENERATED_AVATAR_SKIN_PRESETS.map((h) => h.toLowerCase() as string),
);

export function normalizeGeneratedAvatarBaseColor(raw: unknown): string | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  if (typeof raw !== 'string') {
    return null;
  }
  const t = raw.trim().replace(/^#/, '').toLowerCase();
  if (!/^[0-9a-f]{6}$/.test(t)) {
    return null;
  }
  return ALLOW.has(t) ? t : null;
}

export function effectiveGeneratedAvatarBaseColor(
  stored: string | null | undefined,
): string {
  const n = normalizeGeneratedAvatarBaseColor(stored);
  return n ?? DEFAULT_GENERATED_AVATAR_SKIN_HEX;
}
