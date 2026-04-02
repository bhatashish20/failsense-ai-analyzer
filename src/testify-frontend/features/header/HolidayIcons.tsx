import candyCane from '../../assets/holiday-icons/candy-cane.svg';
import diwaliLamp from '../../assets/holiday-icons/diwali-lamp.svg';
import ganeshChaturthi from '../../assets/holiday-icons/ganesh-chaturthi.svg';
import holiExplosion from '../../assets/holiday-icons/holi-explosion.svg';
import holiPowder from '../../assets/holiday-icons/holi-powder.svg';
import juneteenthFlag from '../../assets/holiday-icons/juneteenth-flag.svg';
import maharashtraDay from '../../assets/holiday-icons/maharashtra-day.svg';
import mlkDay from '../../assets/holiday-icons/mlk-day.svg';
import newYearsDayFirework from '../../assets/holiday-icons/new-years-day-firework.svg';
import piSymbol from '../../assets/holiday-icons/pi-symbol.svg';
import pineTree from '../../assets/holiday-icons/pine-tree.svg';
import pizzaSlice from '../../assets/holiday-icons/pizza-slice.svg';
import star from '../../assets/holiday-icons/star.svg';
import thanksgivingTurkey from '../../assets/holiday-icons/thanksgiving-turkey.svg';
import type { HolidayPillIcons } from './Types';

const emptyIcons = (): HolidayPillIcons => ({
  leftIcon: null,
  rightIcon: null,
  centerIcon: null,
  iconCount: 3,
});

export function getHolidayPillIcons(
  holidayLabel: string | undefined,
): HolidayPillIcons {
  if (!holidayLabel) {
    return emptyIcons();
  }

  if (holidayLabel === "New Year's Day") {
    const holidayIcon = <img src={newYearsDayFirework} alt='' />;
    return {
      leftIcon: holidayIcon,
      rightIcon: holidayIcon,
      centerIcon: holidayIcon,
      iconCount: 3,
    };
  }

  if (
    holidayLabel === 'Martin Luther King Jr. Day' ||
    holidayLabel === "President's Day" ||
    holidayLabel === 'Gandhi Jayanti'
  ) {
    const holidayIcon = (
      <>
        <img src={star} alt='' />
        <img src={mlkDay} alt='' />
        <img src={star} alt='' />
      </>
    );
    return {
      leftIcon: holidayIcon,
      rightIcon: holidayIcon,
      centerIcon: holidayIcon,
      iconCount: 1,
    };
  }

  if (holidayLabel === 'Pi Day') {
    const holidayIcon = (
      <>
        <img src={pizzaSlice} alt='' />
        <img src={piSymbol} alt='' />
      </>
    );
    return {
      leftIcon: holidayIcon,
      rightIcon: holidayIcon,
      centerIcon: holidayIcon,
      iconCount: 1,
    };
  }

  if (holidayLabel === 'Holi') {
    const holidayIcon = (
      <>
        <img src={holiExplosion} alt='' />
        <img src={holiPowder} alt='' />
        <img src={holiExplosion} alt='' />
      </>
    );
    return {
      leftIcon: holidayIcon,
      rightIcon: holidayIcon,
      centerIcon: holidayIcon,
      iconCount: 1,
    };
  }

  if (holidayLabel === 'Republic Day') {
    const holidayIcon = (
      <span role='img' aria-label='India flag'>
        🇮🇳
      </span>
    );
    return {
      leftIcon: holidayIcon,
      rightIcon: holidayIcon,
      centerIcon: holidayIcon,
      iconCount: 1,
    };
  }

  if (holidayLabel === 'Idul Fitr') {
    const holidayIcon = (
      <span role='img' aria-label='Islam symbol'>
        ☪️
      </span>
    );
    return {
      leftIcon: holidayIcon,
      rightIcon: holidayIcon,
      centerIcon: holidayIcon,
      iconCount: 1,
    };
  }

  if (holidayLabel === 'Maharashtra Day') {
    const holidayIcon = (
      <img
        src={maharashtraDay}
        alt=''
        className='holiday-pill-icon-maharashtra'
      />
    );
    return {
      leftIcon: holidayIcon,
      rightIcon: holidayIcon,
      centerIcon: holidayIcon,
      iconCount: 1,
    };
  }

  if (holidayLabel === 'Memorial Day') {
    return {
      leftIcon: (
        <>
          <span role='img' aria-label='USA flag'>
            🇺🇸
          </span>
          <span role='img' aria-label='Grave'>
            🪦
          </span>
        </>
      ),
      rightIcon: (
        <>
          <span role='img' aria-label='Grave'>
            🪦
          </span>
          <span role='img' aria-label='USA flag'>
            🇺🇸
          </span>
        </>
      ),
      centerIcon: null,
      iconCount: 1,
    };
  }

  if (holidayLabel === 'Juneteenth') {
    const holidayIcon = <img src={juneteenthFlag} alt='' />;
    return {
      leftIcon: holidayIcon,
      rightIcon: holidayIcon,
      centerIcon: holidayIcon,
      iconCount: 3,
    };
  }

  if (holidayLabel === 'Independence Day') {
    return {
      leftIcon: (
        <>
          <span role='img' aria-label='USA flag'>
            🇺🇸
          </span>
          <span role='img' aria-label='Old document'>
            📜
          </span>
        </>
      ),
      rightIcon: (
        <>
          <span role='img' aria-label='Old document'>
            📜
          </span>
          <span role='img' aria-label='USA flag'>
            🇺🇸
          </span>
        </>
      ),
      centerIcon: null,
      iconCount: 1,
    };
  }

  if (holidayLabel === 'Labor Day') {
    return {
      leftIcon: (
        <>
          <span role='img' aria-label='USA flag'>
            🇺🇸
          </span>
          <span role='img' aria-label='Hammer and wrench'>
            🛠️
          </span>
        </>
      ),
      rightIcon: (
        <>
          <span role='img' aria-label='Hammer and wrench'>
            🛠️
          </span>
          <span role='img' aria-label='USA flag'>
            🇺🇸
          </span>
        </>
      ),
      centerIcon: null,
      iconCount: 1,
    };
  }

  if (holidayLabel === 'Ganesh Chaturthi') {
    const holidayIcon = (
      <span className='holiday-pill-icon-circle holiday-pill-icon-ganesh'>
        <img src={ganeshChaturthi} alt='' />
      </span>
    );
    return {
      leftIcon: holidayIcon,
      rightIcon: holidayIcon,
      centerIcon: holidayIcon,
      iconCount: 1,
    };
  }

  if (holidayLabel === 'Diwali') {
    const holidayIcon = (
      <>
        <img src={diwaliLamp} alt='' className='holiday-pill-icon-diwali' />
        <img src={diwaliLamp} alt='' className='holiday-pill-icon-diwali' />
      </>
    );
    return {
      leftIcon: holidayIcon,
      rightIcon: holidayIcon,
      centerIcon: holidayIcon,
      iconCount: 1,
    };
  }

  if (holidayLabel === 'Dashera') {
    const holidayIcon = (
      <span role='img' aria-label='Bow and arrow'>
        🏹
      </span>
    );
    return {
      leftIcon: holidayIcon,
      rightIcon: holidayIcon,
      centerIcon: holidayIcon,
      iconCount: 1,
    };
  }

  if (holidayLabel === 'Thanksgiving') {
    const holidayIcon = <img src={thanksgivingTurkey} alt='' />;
    return {
      leftIcon: holidayIcon,
      rightIcon: holidayIcon,
      centerIcon: holidayIcon,
      iconCount: 1,
    };
  }

  if (holidayLabel === 'Christmas Eve' || holidayLabel === 'Christmas Day') {
    const holidayIcon = (
      <>
        <img src={pineTree} alt='' />
        <img src={candyCane} alt='' />
        <img src={pineTree} alt='' />
      </>
    );
    return {
      leftIcon: holidayIcon,
      rightIcon: holidayIcon,
      centerIcon: holidayIcon,
      iconCount: 1,
    };
  }

  return emptyIcons();
}
