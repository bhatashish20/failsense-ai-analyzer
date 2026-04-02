import { formatTimestampForDisplayWithZone } from '../../utils/formatStartTimeWithTimezones';

const CRON_FIELD_RANGES = [
  { name: 'minute', min: 0, max: 59 },
  { name: 'hour', min: 0, max: 23 },
  { name: 'day of month', min: 1, max: 31 },
  { name: 'month', min: 1, max: 12 },
  { name: 'day of week', min: 0, max: 7 },
];

export const validateCronField = (field, { min, max }) => {
  if (field === '*') return true;

  for (const segment of field.split(',')) {
    const stepMatch = segment.match(/^(.+)\/(\d+)$/);
    const base = stepMatch ? stepMatch[1] : segment;
    const step = stepMatch ? parseInt(stepMatch[2], 10) : null;

    if (step !== null && (isNaN(step) || step < 1)) return false;

    if (base === '*') continue;

    const rangeMatch = base.match(/^(\d+)-(\d+)$/);
    if (rangeMatch) {
      const start = parseInt(rangeMatch[1], 10);
      const end = parseInt(rangeMatch[2], 10);
      if (isNaN(start) || isNaN(end) || start < min || end > max || start > end)
        return false;
      continue;
    }

    const num = parseInt(base, 10);
    if (isNaN(num) || num < min || num > max) return false;
  }

  return true;
};

export const validateCron = (expression) => {
  const trimmed = expression.trim();
  const parts = trimmed.split(/\s+/);
  if (parts.length !== 5)
    return 'Cron expression must have exactly 5 fields (minute hour day month weekday)';

  for (let i = 0; i < 5; i++) {
    if (!validateCronField(parts[i], CRON_FIELD_RANGES[i])) {
      return `Invalid ${CRON_FIELD_RANGES[i].name} field: "${parts[i]}" (${CRON_FIELD_RANGES[i].min}–${CRON_FIELD_RANGES[i].max})`;
    }
  }

  return null;
};

/**
 * @param {string | null | undefined} dateStr
 * @param {string | null | undefined} displayTimeZone
 * @returns {string}
 */
export const formatDate = (dateStr, displayTimeZone) => {
  if (!dateStr) return '—';
  const { date, time, zoneLabel } = formatTimestampForDisplayWithZone(
    dateStr,
    displayTimeZone,
  );
  if (date === 'N/A') return '—';
  if (time === 'N/A') return date;
  return `${date} ${time} ${zoneLabel}`;
};

/**
 * Cron fields are interpreted as UTC (server schedule). Display uses the user's
 * display time zone. Returns a reference UTC instant for IST/MST tooltip when
 * the expression has a fixed wall time in UTC.
 * @param {string | null | undefined} expression
 * @param {string | null | undefined} displayTimeZone
 * @returns {{ text: string, tooltipUtc: string | null }}
 */
export const formatCron = (expression, displayTimeZone) => {
  if (!expression) return { text: '—', tooltipUtc: null };
  const parts = expression.trim().split(/\s+/);
  if (parts.length < 5) return { text: expression, tooltipUtc: null };

  const [minute, hour, dayOfMonth, month, dayOfWeek] = parts;

  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const monthNames = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];

  const formatTimeUtc = (h, m) => {
    const paddedH = String(h).padStart(2, '0');
    const paddedM = String(m).padStart(2, '0');
    return `${paddedH}:${paddedM}`;
  };

  const utcIsoDailyReference = (h, m) =>
    new Date(Date.UTC(2020, 5, 15, h, m, 0)).toISOString();

  const formatUtcClockForDisplay = (h, m) => {
    const iso = utcIsoDailyReference(h, m);
    const { time, zoneLabel } = formatTimestampForDisplayWithZone(
      iso,
      displayTimeZone,
    );
    if (time === 'N/A') return `${formatTimeUtc(h, m)} UTC`;
    return `${time} ${zoneLabel}`;
  };

  const parseDays = (field) => {
    if (field === '*') return null;
    const result = [];
    for (const part of field.split(',')) {
      const rangeMatch = part.match(/^(\d+)-(\d+)$/);
      if (rangeMatch) {
        const start = parseInt(rangeMatch[1], 10);
        const end = parseInt(rangeMatch[2], 10);
        if (dayNames[start] && dayNames[end]) {
          result.push(`${dayNames[start]}–${dayNames[end]}`);
          continue;
        }
      }
      const num = parseInt(part, 10);
      result.push(isNaN(num) ? part : dayNames[num] || part);
    }
    return result;
  };

  if (hour !== '*' && minute !== '*' && dayOfMonth === '*' && month === '*') {
    const h = parseInt(hour, 10);
    const m = parseInt(minute, 10);
    if (isNaN(h) || isNaN(m)) return { text: expression, tooltipUtc: null };

    const tooltipUtc = utcIsoDailyReference(h, m);
    const timeDisplay = formatUtcClockForDisplay(h, m);

    if (dayOfWeek === '*')
      return { text: `Daily at ${timeDisplay}`, tooltipUtc };

    const days = parseDays(dayOfWeek);
    if (days)
      return { text: `${days.join(', ')} at ${timeDisplay}`, tooltipUtc };
  }

  if (dayOfMonth !== '*' && month !== '*') {
    const h = hour !== '*' ? parseInt(hour, 10) : 0;
    const m = minute !== '*' ? parseInt(minute, 10) : 0;
    if (hour !== '*' && isNaN(h)) {
      return { text: expression, tooltipUtc: null };
    }
    if (minute !== '*' && isNaN(m)) {
      return { text: expression, tooltipUtc: null };
    }

    const mo = parseInt(month, 10);
    const dom = parseInt(dayOfMonth, 10);
    const moName = !isNaN(mo) ? monthNames[mo - 1] || month : month;
    const timeDisplay = formatUtcClockForDisplay(h, m);
    let tooltipUtc = null;
    if (
      !isNaN(mo) &&
      mo >= 1 &&
      mo <= 12 &&
      !isNaN(dom) &&
      dom >= 1 &&
      dom <= 31
    ) {
      const ref = new Date(Date.UTC(2020, mo - 1, dom, h, m, 0));
      if (!Number.isNaN(ref.getTime())) tooltipUtc = ref.toISOString();
    }

    return {
      text: `${moName} ${dayOfMonth} at ${timeDisplay}`,
      tooltipUtc,
    };
  }

  return { text: expression, tooltipUtc: null };
};
