/** Max stored length for pasted profile SVG (jsonb). */
export const PROFILE_AVATAR_SVG_MAX_LENGTH = 500_000;

/** Strip obvious script content and inline event handlers before storing. */
export function sanitizeSvgForStorage(raw: string): string {
  return raw
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
    .replace(/\s*\bon\w+\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .trim();
}

export function isLikelySvgMarkup(s: string): boolean {
  const t = s.trim();
  if (t.length < 9) {
    return false;
  }
  const lower = t.slice(0, 200).toLowerCase();
  if (lower.startsWith('<svg')) {
    return true;
  }
  if (lower.startsWith('<?xml')) {
    return /<svg[\s>/]/i.test(t);
  }
  return false;
}
