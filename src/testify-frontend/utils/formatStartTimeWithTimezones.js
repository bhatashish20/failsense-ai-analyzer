import { DateTime } from 'luxon';

function parseTimestamp(value) {
  if (value instanceof Date) {
    const dt = DateTime.fromJSDate(value);
    return dt.isValid ? dt : null;
  }
  if (typeof value === 'number') {
    const dt = DateTime.fromMillis(value);
    return dt.isValid ? dt : null;
  }
  if (typeof value !== 'string' || !value.trim()) return null;

  const trimmed = value.trim();

  // When no timezone in string (e.g. UI 1.0), treat as UTC
  const parseOpts = { zone: 'utc' };

  let dt = DateTime.fromISO(trimmed, parseOpts);
  if (dt.isValid) return dt;

  dt = DateTime.fromSQL(trimmed, parseOpts);
  if (dt.isValid) return dt;

  // UI 1.0 legacy format: "03/18/2026 06:46:57" or with ms "03/18/2026 06:46:57.188"
  // (no timezone → treat as UTC). Try fractional seconds before plain time — SSS
  // requires three digit ms so "06:46:57" must use the format without SSS.
  dt = DateTime.fromFormat(trimmed, 'MM/dd/yyyy HH:mm:ss.SSS', parseOpts);
  if (dt.isValid) return dt;

  dt = DateTime.fromFormat(trimmed, 'MM/dd/yyyy HH:mm:ss', parseOpts);
  if (dt.isValid) return dt;

  return null;
}

function getFormattedParts(dt, timeZone, includeZoneName = false) {
  const formatted = dt.setZone(timeZone);
  const date = formatted.toFormat('MM/dd/yyyy');
  const time = formatted.toFormat('HH:mm:ss');
  const zoneName = includeZoneName ? formatted.offsetNameShort : null;
  return { date, time, zoneName };
}

function resolveDisplayZone(displayTimeZone) {
  if (typeof displayTimeZone !== 'string' || !displayTimeZone.trim()) {
    return 'UTC';
  }
  const zone = displayTimeZone.trim();
  const probe = DateTime.utc().setZone(zone);
  return probe.isValid ? zone : 'UTC';
}

/**
 * Formats a timestamp for display in UTC.
 * @param {string|Date|number} timestamp - UTC ISO string, Date, or epoch ms
 * @returns {{ date: string, time: string }} - MM/DD/YYYY and HH:mm:ss in UTC, or N/A
 */
export const formatUtcForDisplay = (timestamp) => {
  const dt = parseTimestamp(timestamp);
  if (!dt) return { date: 'N/A', time: 'N/A' };
  const parts = getFormattedParts(dt, 'UTC');
  return { date: parts.date, time: parts.time };
};

/**
 * Formats a timestamp in the user's display time zone (Preferences), or UTC when unset/invalid.
 * @param {string|Date|number} timestamp - UTC ISO string, Date, or epoch ms
 * @param {string|null|undefined} displayTimeZone - IANA zone id from user preferences
 * @returns {{ date: string, time: string }}
 */
export const formatTimestampForDisplay = (timestamp, displayTimeZone) => {
  const dt = parseTimestamp(timestamp);
  if (!dt) return { date: 'N/A', time: 'N/A' };
  const zone = resolveDisplayZone(displayTimeZone);
  const parts = getFormattedParts(dt, zone);
  return { date: parts.date, time: parts.time };
};

/**
 * Same as {@link formatTimestampForDisplay} plus a short zone label for UI (e.g. UTC, MST).
 * @returns {{ date: string, time: string, zoneLabel: string }}
 */
export const formatTimestampForDisplayWithZone = (
  timestamp,
  displayTimeZone,
) => {
  const dt = parseTimestamp(timestamp);
  if (!dt) return { date: 'N/A', time: 'N/A', zoneLabel: 'UTC' };
  const zone = resolveDisplayZone(displayTimeZone);
  const zoned = dt.setZone(zone);
  const effective = zoned.isValid ? zoned : dt.setZone('UTC');
  const date = effective.toFormat('MM/dd/yyyy');
  const time = effective.toFormat('HH:mm:ss');
  const zoneLabel =
    effective.zoneName === 'UTC'
      ? 'UTC'
      : effective.offsetNameShort || effective.zoneName;
  return { date, time, zoneLabel };
};

export const formatStartTimeWithTimezones = (timestamp) => {
  const dt = parseTimestamp(timestamp);
  if (!dt) return null;

  const ist = getFormattedParts(dt, 'Asia/Kolkata');
  const mountain = getFormattedParts(dt, 'America/Denver', true);
  const mountainLabel =
    mountain.zoneName === 'MST' || mountain.zoneName === 'MDT'
      ? mountain.zoneName
      : 'MT';

  return {
    ist: {
      label: 'IST',
      date: ist.date,
      time: ist.time,
    },
    mountain: {
      label: mountainLabel,
      date: mountain.date,
      time: mountain.time,
    },
  };
};
