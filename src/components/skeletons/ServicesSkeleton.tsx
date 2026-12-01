import React from 'react';
import { SkeletonBox } from './SkeletonBase';

export const ServicesSkeleton: React.FC = () => {
  return (
    <div className="animate-fade-in" aria-busy="true" aria-label="Loading agency services...">
      {/* Section Header Skeleton */}
      <div className="max-w-3xl mb-12">
        <SkeletonBox className="h-4 w-36 mb-3 rounded-full" />
        <SkeletonBox className="h-10 sm:h-12 w-3/4 max-w-lg mb-3 rounded-lg" />
        <SkeletonBox className="h-4 sm:h-5 w-full max-w-2xl mb-2 rounded" />
        <SkeletonBox className="h-4 sm:h-5 w-4/5 max-w-xl rounded" />
      </div>

      {/* Primary 3 Pillars Grid Skeleton */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-8 mb-12">
        {[1, 2, 3].map((cardIdx) => (
          <div
            key={cardIdx}
            className="bg-white dark:bg-[#111827] rounded-lg border border-[#E5DCD5] dark:border-slate-800 overflow-hidden shadow-xs flex flex-col justify-between"
          >
            {/* Aspect 4:3 Image Skeleton */}
            <div className="relative aspect-4/3 overflow-hidden bg-slate-100 dark:bg-slate-800">
              <SkeletonBox className="w-full h-full rounded-none" />
              {/* Badge skeleton in top right */}
              <div className="absolute top-3 right-3">
                <SkeletonBox className="w-16 h-6 rounded-md bg-slate-300 dark:bg-slate-700" />
              </div>
              {/* Pillar number badge bottom left */}
              <div className="absolute bottom-3 left-3">
                <SkeletonBox className="w-20 h-5 rounded bg-slate-300 dark:bg-slate-700" />
              </div>
            </div>

            {/* Card Body Skeleton */}
            <div className="p-6 flex-1 flex flex-col justify-between space-y-6">
              <div>
                {/* Category & Turnaround */}
                <div className="flex items-center justify-between mb-3">
                  <SkeletonBox className="h-3.5 w-24 rounded" />
                  <SkeletonBox className="h-3.5 w-20 rounded" />
                </div>

                {/* Title */}
                <SkeletonBox className="h-7 w-5/6 mb-2 rounded-md" />
                
                {/* Tagline */}
                <SkeletonBox className="h-4 w-full mb-1 rounded" />
                <SkeletonBox className="h-4 w-3/4 mb-5 rounded" />

                {/* Deliverables Checklist Skeletons */}
                <div className="p-3.5 bg-slate-50 dark:bg-[#1E293B]/50 rounded-lg border border-slate-100 dark:border-slate-800/80 space-y-2.5">
                  <SkeletonBox className="h-3 w-28 mb-1 rounded" />
                  {[1, 2, 3].map((itemIdx) => (
                    <div key={itemIdx} className="flex items-center gap-2">
                      <SkeletonBox className="w-3.5 h-3.5 rounded-full shrink-0" />
                      <SkeletonBox className="h-3 w-full rounded" style={{ width: `${80 + (itemIdx * 6)}%` }} />
                    </div>
                  ))}
                </div>
              </div>

              {/* Price & Action Buttons */}
              <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                <div>
                  <SkeletonBox className="h-3 w-16 mb-1 rounded" />
                  <div className="flex items-baseline gap-2">
                    <SkeletonBox className="h-6 w-20 rounded" />
                    <SkeletonBox className="h-4 w-12 rounded" />
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <SkeletonBox className="h-9 w-20 rounded-md" />
                  <SkeletonBox className="h-9 w-20 rounded-md" />
                </div>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* View More Button Skeleton */}
      <div className="flex flex-col items-center justify-center pt-2 pb-6 border-b border-[#E5DCD5] dark:border-slate-800">
        <SkeletonBox className="h-12 w-72 rounded-lg mb-2" />
        <SkeletonBox className="h-3.5 w-96 max-w-full rounded" />
      </div>
    </div>
  );
};
