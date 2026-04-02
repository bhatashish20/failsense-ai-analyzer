/** Stored as `#rrggbb` when set; `null` = default green gradient. */
const HEX6 = /^#[0-9A-Fa-f]{6}$/;

export function normalizeProfileAvatarInitialsColor(
  raw: unknown,
): string | null {
  if (raw === null || raw === undefined) {
    return null;
  }
  if (typeof raw !== 'string') {
    return null;
  }
  const t = raw.trim();
  if (t.length === 0) {
    return null;
  }
  const hex = t.startsWith('#') ? t : `#${t}`;
  if (!HEX6.test(hex)) {
    return null;
  }
  return hex.toLowerCase();
}

/** Readable text on a solid hex background (initials). */
export function textColorForAvatarInitialsBackground(hex: string): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) {
    return '#ffffff';
  }
  const n = parseInt(m[1], 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.55 ? '#1a1a1a' : '#ffffff';
}

/** Fallback for `<input type="color" />` when preference is default (null). */
export const PROFILE_AVATAR_INITIALS_COLOR_PICKER_FALLBACK = '#3d8f5c';
