import {
  useCallback,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { formatStartTimeWithTimezones } from '../../utils/formatStartTimeWithTimezones';

const GAP_PX = 6;
const VIEWPORT_PAD_PX = 8;

const StartTimeInfoTooltip = ({ utcTimestamp, className = '' }) => {
  const [isVisible, setIsVisible] = useState(false);
  const [portalCoords, setPortalCoords] = useState({ top: 0, left: 0 });
  const tooltipId = useId();
  const triggerRef = useRef(null);
  const tooltipRef = useRef(null);

  const tooltipLines = useMemo(() => {
    const formatted = formatStartTimeWithTimezones(utcTimestamp);
    if (!formatted) {
      return ['IST: N/A', 'MST/MDT: N/A'];
    }

    return [
      `IST: ${formatted.ist.date} ${formatted.ist.time}`,
      `${formatted.mountain.label}: ${formatted.mountain.date} ${formatted.mountain.time}`,
    ];
  }, [utcTimestamp]);

  const tooltipLinesKey = tooltipLines.join('\0');

  const updatePortalPosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) {
      return;
    }

    const rect = trigger.getBoundingClientRect();
    let top = rect.bottom + GAP_PX;
    let left = rect.left;

    const tooltipEl = tooltipRef.current;
    if (tooltipEl) {
      const h = tooltipEl.offsetHeight;
      const w = tooltipEl.offsetWidth;
      if (top + h > window.innerHeight - VIEWPORT_PAD_PX) {
        top = Math.max(VIEWPORT_PAD_PX, rect.top - GAP_PX - h);
      }
      if (left + w > window.innerWidth - VIEWPORT_PAD_PX) {
        left = Math.max(
          VIEWPORT_PAD_PX,
          window.innerWidth - w - VIEWPORT_PAD_PX,
        );
      }
      if (left < VIEWPORT_PAD_PX) {
        left = VIEWPORT_PAD_PX;
      }
    }

    setPortalCoords({ top, left });
  }, []);

  useLayoutEffect(() => {
    if (!isVisible) {
      return;
    }

    void tooltipLinesKey;
    updatePortalPosition();

    const onScrollOrResize = () => {
      updatePortalPosition();
    };

    window.addEventListener('scroll', onScrollOrResize, true);
    window.addEventListener('resize', onScrollOrResize);

    return () => {
      window.removeEventListener('scroll', onScrollOrResize, true);
      window.removeEventListener('resize', onScrollOrResize);
    };
  }, [isVisible, tooltipLinesKey, updatePortalPosition]);

  const stopRowNavigation = (event) => {
    event.preventDefault();
    event.stopPropagation();
  };

  const handleKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      event.stopPropagation();
      setIsVisible(false);
      return;
    }

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      setIsVisible((current) => !current);
    }
  };

  const portalTarget = typeof document !== 'undefined' ? document.body : null;

  return (
    <span
      className={`start-time-info-tooltip ${className}`.trim()}
      onMouseEnter={() => setIsVisible(true)}
      onMouseLeave={() => setIsVisible(false)}
    >
      <span
        ref={triggerRef}
        role='button'
        tabIndex={0}
        className='start-time-info-trigger'
        aria-label='Show start time in IST and MST/MDT'
        aria-describedby={isVisible ? tooltipId : undefined}
        onMouseDown={stopRowNavigation}
        onClick={stopRowNavigation}
        onFocus={() => setIsVisible(true)}
        onBlur={() => setIsVisible(false)}
        onKeyDown={handleKeyDown}
      >
        i
      </span>
      {isVisible &&
        portalTarget &&
        createPortal(
          <span
            ref={tooltipRef}
            id={tooltipId}
            className='start-time-info-content start-time-info-content--portal'
            role='tooltip'
            style={{
              top: portalCoords.top,
              left: portalCoords.left,
            }}
          >
            {tooltipLines.map((line) => (
              <span key={line} className='start-time-info-line'>
                {line}
              </span>
            ))}
          </span>,
          portalTarget,
        )}
    </span>
  );
};

export default StartTimeInfoTooltip;
