import { useUserPreferences } from '../../context/UserPreferencesContext';
import type { UserPreferencesState } from '../../types/userPreferences';
import { getHolidayForDate } from './HolidayCalendar';
import { getHolidayPillIcons } from './HolidayIcons';
import HolidayMessagePill from './HolidayMessagePill';

const HeaderHolidayRegion = () => {
  const { preferences: prefsRaw } = useUserPreferences();
  const preferences = prefsRaw as UserPreferencesState;
  if (preferences.showHolidays === false) {
    return null;
  }

  const todayHolidayData = getHolidayForDate(new Date());
  const todayHoliday = todayHolidayData?.holiday ?? null;
  const isUpcoming = todayHolidayData?.isUpcoming ?? false;

  if (!todayHoliday) {
    return null;
  }

  const { leftIcon, rightIcon, centerIcon, iconCount } = getHolidayPillIcons(
    todayHoliday.label,
  );

  return (
    <HolidayMessagePill
      holidayName={todayHoliday.label}
      leftIcon={leftIcon ?? centerIcon}
      rightIcon={rightIcon ?? centerIcon}
      iconCount={iconCount}
      countLabel='tests queued'
      count={null}
      isUpcoming={isUpcoming}
    />
  );
};

export default HeaderHolidayRegion;
