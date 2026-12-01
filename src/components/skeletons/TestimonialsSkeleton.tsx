import React from 'react';
import { SkeletonBox } from './SkeletonBase';

export const TestimonialsSkeleton: React.FC = () => {
  return (
    <div className="animate-fade-in" aria-busy="true" aria-label="Loading verified client feedback...">
      {/* Header Skeleton */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-12 gap-6">
        <div className="max-w-3xl">
          <SkeletonBox className="h-4 w-44 mb-3 rounded-full" />
          <SkeletonBox className="h-10 sm:h-12 w-4/5 max-w-xl mb-3 rounded-lg" />
          <SkeletonBox className="h-4 sm:h-5 w-full max-w-2xl mb-2 rounded" />
          <SkeletonBox className="h-4 sm:h-5 w-3/4 max-w-lg rounded" />
        </div>

        {/* Top-Right Trust Badge Cluster Skeleton */}
        <div className="shrink-0 flex items-center gap-4 bg-white dark:bg-[#111827] p-3 px-4 rounded-xl border border-[#E5DCD5] dark:border-slate-800">
          <div className="flex -space-x-2">
            {[1, 2, 3].map((idx) => (
              <SkeletonBox key={idx} className="w-8 h-8 rounded-full border-2 border-white dark:border-slate-900" />
            ))}
          </div>
          <div>
            <SkeletonBox className="h-3.5 w-24 mb-1 rounded" />
            <SkeletonBox className="h-3 w-16 rounded" />
          </div>
        </div>
      </div>

      {/* Filter and Control Bar Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8 pb-4 border-b border-[#E5DCD5] dark:border-slate-800">
        {/* Category Pills Skeleton */}
        <div className="flex flex-wrap items-center gap-2">
          {[120, 150, 140, 130].map((width, idx) => (
            <SkeletonBox key={idx} className="h-8 rounded-full" style={{ width: `${width}px` }} />
          ))}
        </div>

        {/* Navigation Controls Skeleton */}
        <div className="flex items-center gap-3">
          <SkeletonBox className="h-8 w-16 rounded-lg" />
          <SkeletonBox className="h-4 w-12 rounded" />
          <div className="flex items-center gap-1.5">
            <SkeletonBox className="w-9 h-9 rounded-lg" />
            <SkeletonBox className="w-9 h-9 rounded-lg" />
          </div>
        </div>
      </div>

      {/* Main Showcase Card Skeleton */}
      <div className="relative bg-[#FFF9F6] dark:bg-[#111827] rounded-2xl p-6 sm:p-10 lg:p-12 border border-[#E5DCD5] dark:border-slate-800 shadow-md min-h-[360px]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
          
          {/* Left Column: Author bio */}
          <div className="lg:col-span-4 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#E5DCD5] dark:border-slate-800 pb-6 lg:pb-0 lg:pr-8 space-y-6">
            <div>
              {/* Avatar + Name */}
              <div className="flex items-center gap-4 mb-4">
                <SkeletonBox className="w-16 h-16 rounded-2xl shrink-0" />
                <div className="space-y-1.5 flex-1">
                  <SkeletonBox className="h-5 w-3/4 rounded" />
                  <SkeletonBox className="h-3.5 w-full rounded" />
                  <SkeletonBox className="h-3.5 w-1/2 rounded" />
                </div>
              </div>

              {/* Tags */}
              <div className="flex items-center gap-2 mb-6">
                <SkeletonBox className="h-6 w-28 rounded-md" />
                <SkeletonBox className="h-6 w-28 rounded-md" />
              </div>

              {/* Highlight Metric Box */}
              <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-[#E5DCD5] dark:border-slate-800 space-y-2">
                <SkeletonBox className="h-3 w-32 rounded" />
                <SkeletonBox className="h-6 w-44 rounded-md" />
              </div>
            </div>
          </div>

          {/* Right Column: Quote & Details */}
          <div className="lg:col-span-8 flex flex-col justify-between space-y-6">
            <div>
              {/* Stars */}
              <div className="flex items-center gap-1.5 mb-5">
                {[1, 2, 3, 4, 5].map((s) => (
                  <SkeletonBox key={s} className="w-4 h-4 rounded-xs" />
                ))}
              </div>

              {/* Quote lines */}
              <div className="space-y-3 mb-6">
                <SkeletonBox className="h-5 sm:h-6 w-full rounded" />
                <SkeletonBox className="h-5 sm:h-6 w-11/12 rounded" />
                <SkeletonBox className="h-5 sm:h-6 w-4/5 rounded" />
                <SkeletonBox className="h-5 sm:h-6 w-3/5 rounded" />
              </div>

              {/* Project delivered tag */}
              <div className="p-3 bg-white dark:bg-slate-900 rounded-lg border border-[#E5DCD5] dark:border-slate-800 max-w-md">
                <SkeletonBox className="h-3 w-28 mb-1 rounded" />
                <SkeletonBox className="h-4 w-3/4 rounded" />
              </div>
            </div>

            {/* Bottom action button */}
            <div className="pt-4 border-t border-[#E5DCD5] dark:border-slate-800 flex justify-end">
              <SkeletonBox className="h-10 w-48 rounded-lg" />
            </div>
          </div>

        </div>
      </div>

      {/* Thumbnails indicator skeleton */}
      <div className="flex items-center justify-center gap-2 mt-6">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <SkeletonBox key={i} className="h-2 w-8 rounded-full" />
        ))}
      </div>
    </div>
  );
};
