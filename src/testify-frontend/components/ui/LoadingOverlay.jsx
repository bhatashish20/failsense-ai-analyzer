import React from 'react';
import '../../styles/ui/loading-overlay.css';

const LoadingOverlay = () => {
  return (
    <div className='loading-overlay'>
      <div className='loading-spinner'></div>
    </div>
  );
};

export default LoadingOverlay;
