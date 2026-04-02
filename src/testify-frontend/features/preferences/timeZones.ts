/**
 * Short list only: UTC, US zones, India (IST), Israel, Netherlands.
 * Any other value already saved for a user still appears via PreferencesTimeZoneSelect.
 */
const DISPLAY_TIME_ZONE_IDS: readonly string[] = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Phoenix',
  'America/Los_Angeles',
  'America/Anchorage',
  'Pacific/Honolulu',
  'Asia/Kolkata',
  'Asia/Jerusalem',
  'Europe/Amsterdam',
];

export function getSortedTimeZoneIds(): string[] {
  return [...DISPLAY_TIME_ZONE_IDS];
}
