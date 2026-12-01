import React from 'react';

interface SkeletonBoxProps {
  className?: string;
  style?: React.CSSProperties;
  'aria-hidden'?: boolean;
}

export const SkeletonBox: React.FC<SkeletonBoxProps> = ({ 
  className = '', 
  style, 
  'aria-hidden': ariaHidden = true 
}) => {
  return (
    <div
      aria-hidden={ariaHidden}
      style={style}
      className={`skeleton-shimmer rounded-md ${className}`}
    />
  );
};

export const SkeletonText: React.FC<{
  lines?: number;
  className?: string;
  lastLineWidth?: string;
}> = ({ lines = 2, className = 'h-3.5 mb-2', lastLineWidth = '75%' }) => {
  return (
    <div className="w-full">
      {Array.from({ length: lines }).map((_, i) => (
        <SkeletonBox
          key={i}
          className={`${className} ${i === lines - 1 ? '' : 'w-full'}`}
          style={i === lines - 1 ? { width: lastLineWidth } : undefined}
        />
      ))}
    </div>
  );
};
