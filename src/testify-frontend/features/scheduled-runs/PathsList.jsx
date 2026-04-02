import React from 'react';

const PathsList = ({ paths, label }) => {
  if (!paths || paths.length === 0)
    return <span className='sr-paths-empty'>—</span>;
  return (
    <div className='sr-paths-list' title={`${label}: ${paths.join(', ')}`}>
      {paths.map((p, i) => (
        <span key={i} className='sr-path-chip'>
          {p}
        </span>
      ))}
    </div>
  );
};

export default PathsList;
