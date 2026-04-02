import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import '../../styles/shared/scroll-to-top.css';

/**
 * ScrollToTop component displays a floating button that appears when the user
 * scrolls down the page and allows them to scroll back to the top with a single click.
 * The button will not appear on the TestRuns page.
 *
 * @returns {JSX.Element} A button that scrolls to the top of the page when clicked
 */
const ScrollToTop = () => {
  const location = useLocation();

  // Don't show the button on the TestRuns page
  const isTestRunsPage =
    location.pathname === '/' || location.pathname === '/test-runs';
  if (isTestRunsPage) {
    return null;
  }
  const [isVisible, setIsVisible] = useState(false);

  // Show button when user scrolls down 300px
  const toggleVisibility = () => {
    // Try to detect the actual scroll container
    const mainContent = document.querySelector('.main-content');
    const testResultsContainer = document.querySelector(
      '.test-results-container',
    );

    let scrollY = 0;

    // Check which container is actually scrolling
    if (mainContent && mainContent.scrollTop > 0) {
      scrollY = mainContent.scrollTop;
    } else if (testResultsContainer && testResultsContainer.scrollTop > 0) {
      scrollY = testResultsContainer.scrollTop;
    } else {
      scrollY = window.pageYOffset;
    }

    if (scrollY > 300) {
      setIsVisible(true);
    } else {
      setIsVisible(false);
    }
  };

  // Scroll to top function
  const scrollToTop = () => {
    // Try to detect the actual scroll container and scroll it
    const mainContent = document.querySelector('.main-content');
    const testResultsContainer = document.querySelector(
      '.test-results-container',
    );

    if (mainContent && mainContent.scrollTop > 0) {
      mainContent.scrollTo({
        top: 0,
        behavior: 'smooth',
      });
    } else if (testResultsContainer && testResultsContainer.scrollTop > 0) {
      testResultsContainer.scrollTo({
        top: 0,
        behavior: 'smooth',
      });
    } else {
      window.scrollTo({
        top: 0,
        behavior: 'smooth',
      });
    }
  };

  // Add scroll event listener when component mounts
  useEffect(() => {
    // Try to find the actual scroll container
    const mainContent = document.querySelector('.main-content');
    const testResultsContainer = document.querySelector(
      '.test-results-container',
    );

    // Add listeners to all potential scroll containers
    window.addEventListener('scroll', toggleVisibility);
    if (mainContent) {
      mainContent.addEventListener('scroll', toggleVisibility);
    }
    if (testResultsContainer) {
      testResultsContainer.addEventListener('scroll', toggleVisibility);
    }

    // Clean up the event listeners on component unmount
    return () => {
      window.removeEventListener('scroll', toggleVisibility);
      if (mainContent) {
        mainContent.removeEventListener('scroll', toggleVisibility);
      }
      if (testResultsContainer) {
        testResultsContainer.removeEventListener('scroll', toggleVisibility);
      }
    };
  }, []);

  return (
    <>
      {isVisible && (
        <button
          className='scroll-to-top-btn'
          onClick={scrollToTop}
          aria-label='Scroll to top'
          title='Scroll to top'
        >
          <svg
            width='20'
            height='20'
            viewBox='0 0 24 24'
            fill='none'
            stroke='currentColor'
            strokeWidth='2'
            strokeLinecap='round'
            strokeLinejoin='round'
          >
            <path d='M12 19V5' />
            <polyline points='5 12 12 5 19 12' />
          </svg>
        </button>
      )}
    </>
  );
};

export default ScrollToTop;
