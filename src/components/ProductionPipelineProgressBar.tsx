import React from 'react';
import { Check, Activity, Clock, ShieldCheck, ChevronRight } from 'lucide-react';
import { 
  getProductionPipelineSteps, 
  PipelineProgressStep, 
  PipelineStatus 
} from '../data/orderTrackingData';

interface ProductionPipelineProgressBarProps {
  status: PipelineStatus | string;
  stageIndex?: number;
  estimatedDeliveryDate?: string;
  deliveryTimeRemaining?: string;
  className?: string;
  compact?: boolean;
}

export const ProductionPipelineProgressBar: React.FC<ProductionPipelineProgressBarProps> = ({
  status,
  stageIndex,
  estimatedDeliveryDate,
  deliveryTimeRemaining,
  className = '',
  compact = false,
}) => {
  const steps: PipelineProgressStep[] = getProductionPipelineSteps(status, stageIndex);

  // Determine overall completion percentage for the connector track
  const completedCount = steps.filter((s) => s.status === 'completed').length;
  const activeStep = steps.find((s) => s.status === 'active');
  const activeIndex = steps.findIndex((s) => s.status === 'active');
  
  // Progress percent calculation:
  // 0 completed -> 10%
  // 1 completed + 1 active -> ~38%
  // 2 completed + 1 active -> ~68%
  // 3 completed + 1 active -> ~88%
  // all 4 completed -> 100%
  let trackPercent = 0;
  if (completedCount === 4 || status.toLowerCase() === 'ready' || status.toLowerCase() === 'delivered') {
    trackPercent = 100;
  } else if (activeIndex >= 0) {
    trackPercent = Math.min(95, Math.max(15, (activeIndex / 3) * 100));
  } else if (completedCount > 0) {
    trackPercent = (completedCount / 4) * 100;
  } else {
    trackPercent = 15;
  }

  return (
    <div className={`space-y-3 ${className}`}>
      
      {/* Horizontal Step-by-Step Progress Bar Container */}
      <div className="relative pt-2 pb-1">
        
        {/* Background Track Line */}
        <div className="absolute top-6 left-6 right-6 h-1 bg-stone-200 dark:bg-slate-700/80 -translate-y-1/2 rounded-full z-0" />
        
        {/* Filled Active Progress Line */}
        <div 
          className="absolute top-6 left-6 h-1 bg-gradient-to-r from-emerald-500 via-[#2A8080] to-teal-400 -translate-y-1/2 rounded-full z-0 transition-all duration-700 ease-out"
          style={{ 
            width: `calc(${trackPercent}% - 3rem * ${(trackPercent / 100).toFixed(2)})`,
            maxWidth: 'calc(100% - 3rem)'
          }}
        />

        {/* 4 Steps Row: 'Received' -> 'Editing' -> 'Review' -> 'Delivered' */}
        <div className="relative z-10 grid grid-cols-4 gap-1 text-center">
          {steps.map((step, idx) => {
            const isCompleted = step.status === 'completed';
            const isActive = step.status === 'active';
            const isPending = step.status === 'pending';

            return (
              <div 
                key={step.label || idx} 
                className="flex flex-col items-center group"
                data-testid={`step-${String(step.label || step.title || 'step').toLowerCase()}`}
              >
                {/* Step Circle Node */}
                <div 
                  className={`w-8 h-8 sm:w-9 sm:h-9 rounded-full flex items-center justify-center font-bold text-xs transition-all shadow-xs ${
                    isCompleted
                      ? 'bg-emerald-500 text-white ring-4 ring-emerald-500/20 shadow-emerald-500/30'
                      : isActive
                      ? 'bg-[#2A8080] text-white ring-4 ring-teal-500/30 shadow-teal-500/30 scale-105 animate-pulse'
                      : 'bg-white dark:bg-[#121D24] text-stone-400 dark:text-slate-500 border-2 border-stone-300 dark:border-slate-700'
                  }`}
                  title={`${step.label}: ${step.description}`}
                >
                  {isCompleted ? (
                    <Check className="w-4 h-4 stroke-[3]" />
                  ) : isActive ? (
                    <Activity className="w-4 h-4 animate-spin text-teal-200" />
                  ) : (
                    <span className="font-mono text-[11px]">{step.stepNumber}</span>
                  )}
                </div>

                {/* Step Title & Subtitle */}
                <div className="mt-2 space-y-0.5">
                  <div className={`font-display text-xs sm:text-sm font-bold tracking-tight transition-colors ${
                    isCompleted
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : isActive
                      ? 'text-[#2A8080] dark:text-[#36D1DC] font-extrabold'
                      : 'text-stone-400 dark:text-slate-500'
                  }`}>
                    {step.label}
                  </div>

                  {!compact && (
                    <div className="hidden sm:block text-[10px] text-stone-500 dark:text-slate-400 leading-tight max-w-[100px] truncate">
                      {step.stageName}
                    </div>
                  )}

                  {/* Step Status Badge */}
                  <div className="pt-0.5">
                    {isCompleted ? (
                      <span className="inline-block text-[9px] font-mono font-bold uppercase tracking-wider text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.2 rounded">
                        Done
                      </span>
                    ) : isActive ? (
                      <span className="inline-block text-[9px] font-mono font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300 bg-teal-500/15 px-1.5 py-0.2 rounded ring-1 ring-teal-500/30">
                        In Progress
                      </span>
                    ) : (
                      <span className="inline-block text-[9px] font-mono font-semibold uppercase tracking-wider text-stone-400 dark:text-slate-600">
                        Queued
                      </span>
                    )}
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      </div>

      {/* Stage Detail & Estimated Delivery Footer */}
      {(activeStep || estimatedDeliveryDate) && !compact && (
        <div className="mt-2 pt-2 border-t border-stone-100 dark:border-slate-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-1.5 text-stone-600 dark:text-slate-300">
            <span className="font-semibold text-stone-500 dark:text-slate-400">Current Pipeline Phase:</span>
            <span className="font-bold text-[#1A2E30] dark:text-white">
              {activeStep ? `${activeStep.label} (${activeStep.stageName})` : 'Delivered & Released'}
            </span>
          </div>

          {estimatedDeliveryDate && (
            <div className="flex items-center gap-1.5 text-stone-600 dark:text-slate-300 font-mono text-[11px] ml-auto sm:ml-0">
              <Clock className="w-3.5 h-3.5 text-[#2A8080] dark:text-[#36D1DC] shrink-0" />
              <span>Est. Delivery: <strong className="text-[#1A2E30] dark:text-white">{estimatedDeliveryDate}</strong></span>
              {deliveryTimeRemaining && (
                <span className="text-[10px] font-sans font-semibold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.2 rounded">
                  {deliveryTimeRemaining}
                </span>
              )}
            </div>
          )}
        </div>
      )}

    </div>
  );
};
