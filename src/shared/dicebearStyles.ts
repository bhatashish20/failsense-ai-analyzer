/** Max length for DiceBear `seed` stored in preferences (library accepts long strings). */
export const DICEBEAR_SEED_MAX_LENGTH = 128;

/**
 * Registered DiceBear style id for our generated-avatar npm package.
 * Must match the package’s export (see `package.json` `@dicebear/*` dependency).
 */
export const DICEBEAR_GENERATED_STYLE_ID = 'micah' as const;

export const DICEBEAR_STYLE_IDS = [DICEBEAR_GENERATED_STYLE_ID] as const;

export type DicebearStyleId = (typeof DICEBEAR_STYLE_IDS)[number];

export const DEFAULT_DICEBEAR_STYLE: DicebearStyleId =
  DICEBEAR_GENERATED_STYLE_ID;

export function isDicebearStyleId(v: unknown): v is DicebearStyleId {
  return v === DICEBEAR_GENERATED_STYLE_ID;
}

export function normalizeDicebearStyleId(raw: string): DicebearStyleId | null {
  const t = raw.trim();
  if (t.length === 0) {
    return null;
  }
  if (t === DICEBEAR_GENERATED_STYLE_ID) {
    return DICEBEAR_GENERATED_STYLE_ID;
  }
  return null;
}

export const DICEBEAR_STYLE_LABELS: Record<DicebearStyleId, string> = {
  [DICEBEAR_GENERATED_STYLE_ID]: 'Generated',
};
