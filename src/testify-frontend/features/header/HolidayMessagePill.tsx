import type { ReactNode } from 'react';

export type HolidayMessagePillProps = {
  holidayName?: string;
  leftIcon?: ReactNode | null;
  rightIcon?: ReactNode | null;
  iconCount?: number;
  count?: number | null;
  countLabel?: string;
  isUpcoming?: boolean;
};

const HolidayMessagePill = ({
  holidayName = 'Holidays',
  leftIcon = null,
  rightIcon = null,
  iconCount = 3,
  count,
  countLabel = 'tests pending',
  isUpcoming = false,
}: HolidayMessagePillProps) => {
  void count;
  void countLabel;
  const isChristmasHoliday =
    holidayName === 'Christmas Eve' || holidayName === 'Christmas Day';
  const greetingPrefix = isChristmasHoliday ? 'Merry' : 'Happy';
  const displayHolidayName = isChristmasHoliday ? 'Christmas' : holidayName;
  const displayMessage = `${greetingPrefix} ${displayHolidayName}`;
  const isPiDay = holidayName === 'Pi Day';
  const piDigits =
    '3.1415926535897932384626433832795028841971693993751058209749445923078164062862089986280348253421170679';

  const renderIcons = (icon: ReactNode) => {
    return Array.from({ length: iconCount }, (_, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: static decorative repeats of the same icon
      <span key={i} className='holiday-pill-icon'>
        {icon}
      </span>
    ));
  };

  const pillClassName =
    holidayName === 'Diwali'
      ? 'holiday-pill holiday-pill-diwali'
      : 'holiday-pill';

  return (
    <div className={pillClassName} role='status' aria-live='polite'>
      <div className='holiday-pill-content'>
        {leftIcon && (
          <span
            className='holiday-pill-icons-group holiday-pill-icons-left'
            aria-hidden='true'
          >
            {renderIcons(leftIcon)}
          </span>
        )}
        {isPiDay ? (
          <span
            className='holiday-pill-message holiday-pill-message-animated'
            aria-label={displayMessage}
          >
            <span className='holiday-pill-message-text' aria-hidden='true'>
              {displayMessage}
            </span>
            <span className='holiday-pill-message-pi' aria-hidden='true'>
              <span className='holiday-pill-pi-scroll'>{piDigits}</span>
            </span>
          </span>
        ) : (
          <span className='holiday-pill-message'>
            <span className='holiday-pill-main-text'>{displayMessage}</span>
            {isUpcoming && (
              <span className='holiday-pill-upcoming'>upcoming</span>
            )}
          </span>
        )}
        {rightIcon && (
          <span
            className='holiday-pill-icons-group holiday-pill-icons-right'
            aria-hidden='true'
          >
            {renderIcons(rightIcon)}
          </span>
        )}
      </div>
    </div>
  );
};

export default HolidayMessagePill;
