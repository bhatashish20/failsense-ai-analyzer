import type { HolidayDefinition, HolidayLookupResult } from './Types';

const HOLIDAY_EVENTS: HolidayDefinition[] = [
  { month: 1, day: 1, label: "New Year's Day" },
  { month: 1, day: 19, label: 'Martin Luther King Jr. Day' },
  { month: 1, day: 26, label: 'Republic Day' },
  { month: 2, day: 16, label: "President's Day" },
  { month: 3, day: 3, label: 'Holi' },
  { month: 3, day: 14, label: 'Pi Day' },
  { month: 3, day: 20, label: 'Idul Fitr' },
  { month: 5, day: 1, label: 'Maharashtra Day' },
  { month: 5, day: 25, label: 'Memorial Day' },
  { month: 6, day: 19, label: 'Juneteenth' },
  { month: 7, day: 4, label: 'Independence Day' },
  { month: 9, day: 7, label: 'Labor Day' },
  { month: 9, day: 14, label: 'Ganesh Chaturthi' },
  { month: 10, day: 2, label: 'Gandhi Jayanti' },
  { month: 10, day: 20, label: 'Dashera' },
  { month: 11, day: 9, label: 'Diwali' },
  { month: 11, day: 26, label: 'Thanksgiving' },
  { month: 11, day: 27, label: 'Thanksgiving' },
  { month: 12, day: 24, label: 'Christmas Eve' },
  { month: 12, day: 25, label: 'Christmas Day' },
];

function getNextBusinessDay(date: Date): Date {
  const nextDay = new Date(date);
  nextDay.setDate(nextDay.getDate() + 1);

  if (nextDay.getDay() === 6) {
    nextDay.setDate(nextDay.getDate() + 2);
  } else if (nextDay.getDay() === 0) {
    nextDay.setDate(nextDay.getDate() + 1);
  }

  return nextDay;
}

function isExcludedHoliday(event: HolidayDefinition): boolean {
  const excludedHolidays = [
    'Pi Day',
    'Martin Luther King Jr. Day',
    "President's Day",
    'Gandhi Jayanti',
    'Diwali',
    'Christmas Eve',
    'Christmas Day',
  ];

  if (
    event.label === 'Thanksgiving' &&
    event.month === 11 &&
    event.day === 27
  ) {
    return true;
  }

  return excludedHolidays.includes(event.label);
}

export function getHolidayForDate(date: Date): HolidayLookupResult | null {
  const month = date.getMonth() + 1;
  const day = date.getDate();

  const todayHoliday = HOLIDAY_EVENTS.find(
    (event) => event.month === month && event.day === day,
  );
  if (todayHoliday) {
    return { holiday: todayHoliday, isUpcoming: false };
  }

  if (month === 11 && day >= 3 && day <= 8) {
    const diwali = HOLIDAY_EVENTS.find(
      (event) => event.month === 11 && event.day === 9,
    );
    if (diwali) {
      return { holiday: diwali, isUpcoming: false };
    }
  }

  if (month === 12 && day >= 19 && day <= 23) {
    const christmasDay = HOLIDAY_EVENTS.find(
      (event) => event.month === 12 && event.day === 25,
    );
    if (christmasDay) {
      return { holiday: christmasDay, isUpcoming: false };
    }
  }

  const nextBusinessDay = getNextBusinessDay(date);
  const nextMonth = nextBusinessDay.getMonth() + 1;
  const nextDay = nextBusinessDay.getDate();

  const upcomingHoliday = HOLIDAY_EVENTS.find(
    (event) =>
      event.month === nextMonth &&
      event.day === nextDay &&
      !isExcludedHoliday(event),
  );

  if (upcomingHoliday) {
    return { holiday: upcomingHoliday, isUpcoming: true };
  }

  return null;
}
