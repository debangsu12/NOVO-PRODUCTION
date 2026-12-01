import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { CheckCircle2, AlertCircle, Info, AlertTriangle, X, Copy, Check } from 'lucide-react';
import { useToast, ToastItem } from './ToastContext';

const ToastCard: React.FC<{ toast: ToastItem; onDismiss: (id: string) => void }> = ({
  toast,
  onDismiss,
}) => {
  const [copied, setCopied] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [remaining, setRemaining] = useState(toast.duration ?? 5500);

  useEffect(() => {
    if (isPaused || remaining <= 0) return;

    const interval = 100;
    const timer = setInterval(() => {
      setRemaining((prev) => {
        if (prev <= interval) {
          clearInterval(timer);
          onDismiss(toast.id);
          return 0;
        }
        return prev - interval;
      });
    }, interval);

    return () => clearInterval(timer);
  }, [isPaused, remaining, onDismiss, toast.id]);

  const handleCopyId = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!toast.inquiryId) return;
    navigator.clipboard.writeText(toast.inquiryId);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const totalDuration = toast.duration ?? 5500;
  const progressPercent = Math.max(0, Math.min(100, (remaining / totalDuration) * 100));

  // Visual styles by toast type
  const typeConfig = {
    success: {
      icon: CheckCircle2,
      iconColor: 'text-emerald-400',
      badgeBg: 'bg-emerald-500/10 text-emerald-300 border-emerald-500/30',
      progressBarBg: 'bg-emerald-400',
      border: 'border-emerald-500/40',
      glow: 'shadow-[0_0_25px_rgba(16,185,129,0.15)]',
    },
    error: {
      icon: AlertCircle,
      iconColor: 'text-rose-400',
      badgeBg: 'bg-rose-500/10 text-rose-300 border-rose-500/30',
      progressBarBg: 'bg-rose-500',
      border: 'border-rose-500/40',
      glow: 'shadow-[0_0_25px_rgba(244,63,94,0.15)]',
    },
    warning: {
      icon: AlertTriangle,
      iconColor: 'text-amber-400',
      badgeBg: 'bg-amber-500/10 text-amber-300 border-amber-500/30',
      progressBarBg: 'bg-amber-400',
      border: 'border-amber-500/40',
      glow: 'shadow-[0_0_25px_rgba(245,158,11,0.15)]',
    },
    info: {
      icon: Info,
      iconColor: 'text-[#2A8080]',
      badgeBg: 'bg-[#2A8080]/10 text-[#2A8080] border-[#2A8080]/30',
      progressBarBg: 'bg-[#2A8080]',
      border: 'border-[#2A8080]/40',
      glow: 'shadow-[0_0_25px_rgba(42,128,128,0.15)]',
    },
  }[toast.type];

  const Icon = typeConfig.icon;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -16, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -12, scale: 0.92, transition: { duration: 0.2 } }}
      transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
      role="status"
      aria-live="polite"
      className={`relative w-full sm:w-96 rounded-xl bg-slate-900/95 dark:bg-[#0A1017]/95 backdrop-blur-md text-white border ${typeConfig.border} ${typeConfig.glow} overflow-hidden shadow-2xl p-4`}
    >
      <div className="flex items-start gap-3">
        {/* Icon with glow background */}
        <div className="p-2 rounded-lg bg-white/5 border border-white/10 shrink-0 mt-0.5">
          <Icon className={`w-5 h-5 ${typeConfig.iconColor}`} />
        </div>

        {/* Content */}
        <div className="flex-1 min-w-0 pr-2">
          <div className="flex items-center gap-2 mb-1">
            <h4 className="font-semibold text-sm text-white leading-tight">
              {toast.title}
            </h4>
            <span className={`text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded border ${typeConfig.badgeBg}`}>
              {toast.type}
            </span>
          </div>

          {toast.message && (
            <p className="text-xs text-slate-300 leading-relaxed mt-1">
              {toast.message}
            </p>
          )}

          {/* Reference ID Pill (if inquiry reference is provided) */}
          {toast.inquiryId && (
            <div className="mt-3 flex items-center justify-between gap-2 p-2 rounded-lg bg-white/5 border border-white/10 text-xs">
              <span className="font-mono text-[11px] text-slate-300 truncate">
                Ref: <span className="text-emerald-400 font-semibold">{toast.inquiryId}</span>
              </span>
              <button
                type="button"
                onClick={handleCopyId}
                className="inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold text-slate-200 hover:text-white bg-white/10 hover:bg-white/20 transition-colors cursor-pointer shrink-0"
                title="Copy reference number"
              >
                {copied ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3" />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Optional Action CTA */}
          {toast.actionLabel && toast.onAction && (
            <div className="mt-2.5">
              <button
                type="button"
                onClick={() => {
                  toast.onAction?.();
                  onDismiss(toast.id);
                }}
                className="text-xs font-bold uppercase tracking-wider text-emerald-400 hover:text-emerald-300 underline underline-offset-2"
              >
                {toast.actionLabel}
              </button>
            </div>
          )}
        </div>

        {/* Close Button */}
        <button
          type="button"
          onClick={() => onDismiss(toast.id)}
          className="p-1 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
          aria-label="Dismiss notification"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Progress Bar Timer */}
      <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/10 overflow-hidden">
        <motion.div
          className={`h-full ${typeConfig.progressBarBg}`}
          style={{ width: `${progressPercent}%` }}
          transition={{ duration: 0.1, ease: 'linear' }}
        />
      </div>
    </motion.div>
  );
};

export const ToastContainer: React.FC = () => {
  const { toasts, hideToast } = useToast();

  return (
    <div
      className="fixed top-4 right-4 z-50 flex flex-col gap-2.5 max-w-[calc(100vw-2rem)] pointer-events-none"
      aria-live="polite"
    >
      <AnimatePresence>
        {toasts.map((toast) => (
          <div key={toast.id} className="pointer-events-auto">
            <ToastCard toast={toast} onDismiss={hideToast} />
          </div>
        ))}
      </AnimatePresence>
    </div>
  );
};
