import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Search, 
  Sparkles, 
  Clock, 
  CheckCircle2, 
  Activity, 
  Layers, 
  Copy, 
  Check, 
  Calendar, 
  ShieldCheck, 
  FileCheck, 
  Package, 
  ArrowRight, 
  Send,
  AlertCircle,
  HelpCircle
} from 'lucide-react';
import { 
  getOrderTrackingByProductCode, 
  OrderTrackingRecord, 
  PipelineStatus 
} from '../data/orderTrackingData';
import { CORE_FLAGSHIP_PILLARS } from '../data/productsData';
import { ProductionPipelineProgressBar } from './ProductionPipelineProgressBar';
import { useToast } from './toast';

interface OrderTrackingProps {
  initialCode?: string;
  onNavigatePillar?: (code: string) => void;
  onNavigateProducts?: () => void;
  onOpenBooking?: (serviceName?: string) => void;
  onCloseParentModal?: () => void;
  standalone?: boolean;
}

export const OrderTracking: React.FC<OrderTrackingProps> = ({
  initialCode = 'OF9FP5P4',
  onNavigatePillar,
  onNavigateProducts,
  onOpenBooking,
  onCloseParentModal,
  standalone = false,
}) => {
  const { info } = useToast();
  const [searchInput, setSearchInput] = useState<string>(initialCode);
  const [copiedText, setCopiedText] = useState<string | null>(null);

  const cleanQuery = searchInput.trim().toUpperCase();
  const trackingRecord = getOrderTrackingByProductCode(cleanQuery);

  const handleCopy = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedText(text);
    info(`Copied ${label}`, `${text} copied to clipboard.`);
    setTimeout(() => setCopiedText(null), 2000);
  };

  /**
   * Renders the required Status Indicator Pill ('Pending', 'In Progress', 'Ready')
   */
  const renderStatusPill = (status: PipelineStatus) => {
    switch (status) {
      case 'Ready':
        return (
          <span 
            data-testid="status-pill-ready"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/40 shadow-xs"
          >
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>Ready</span>
          </span>
        );
      case 'In Progress':
        return (
          <span 
            data-testid="status-pill-in-progress"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/40 shadow-xs"
          >
            <Activity className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 animate-pulse" />
            <span>In Progress</span>
          </span>
        );
      case 'Pending':
      default:
        return (
          <span 
            data-testid="status-pill-pending"
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/40 shadow-xs"
          >
            <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Pending</span>
          </span>
        );
    }
  };

  return (
    <div className={`space-y-6 ${standalone ? 'p-6 max-w-4xl mx-auto' : ''}`}>
      
      {/* Search Input Box */}
      <div className="bg-stone-50 dark:bg-[#111827] p-4 sm:p-5 rounded-2xl border border-[#E5DCD5] dark:border-slate-800 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <label 
            htmlFor="order-tracking-input" 
            className="text-xs font-bold uppercase tracking-wider text-[#1A2E30] dark:text-white flex items-center gap-1.5"
          >
            <Search className="w-3.5 h-3.5 text-[#2A8080] dark:text-[#36D1DC]" />
            <span>Verify Project Status by Product Code</span>
          </label>
          <span className="text-[10px] font-mono text-stone-500 dark:text-slate-400">
            Local Mock Database Active
          </span>
        </div>

        <div className="relative">
          <input
            id="order-tracking-input"
            type="text"
            placeholder="Enter Product Code (e.g. OF9FP5P4, SV9CP0H1, SV8CV1E2, OF2FE8L3...)"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value.toUpperCase())}
            className="w-full pl-3.5 pr-20 py-2.5 text-xs sm:text-sm font-mono font-bold rounded-xl bg-white dark:bg-[#0D151C] border border-stone-300 dark:border-slate-700 text-[#1A2E30] dark:text-white placeholder:text-stone-400 placeholder:font-sans focus:outline-[#2A8080] shadow-2xs"
          />
          {searchInput && (
            <button
              type="button"
              onClick={() => setSearchInput('')}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 text-xs font-bold font-sans cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {/* Quick Pick Core Storefront Packs */}
        <div className="space-y-1.5 pt-1">
          <span className="text-[11px] font-bold text-stone-500 dark:text-slate-400 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-500" />
            <span>Quick Track Core Storefront Packs:</span>
          </span>
          <div className="flex flex-wrap gap-1.5">
            {CORE_FLAGSHIP_PILLARS.map((pillar) => {
              const isSelected = cleanQuery === pillar.code;
              return (
                <button
                  key={pillar.code}
                  type="button"
                  onClick={() => setSearchInput(pillar.code)}
                  className={`text-[11px] font-mono px-2.5 py-1 rounded-lg border transition-all cursor-pointer font-bold ${
                    isSelected
                      ? 'bg-[#2A8080] text-white border-[#2A8080] shadow-xs'
                      : 'bg-white dark:bg-[#0D151C] border-stone-200 dark:border-slate-700 text-[#1A2E30] dark:text-white hover:border-[#2A8080]'
                  }`}
                >
                  {pillar.code} 
                  <span className="font-sans font-normal opacity-85 ml-1 hidden sm:inline">
                    · {pillar.name.slice(0, 18)}...
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Results Display */}
      {trackingRecord ? (
        <motion.div 
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3 }}
          className="space-y-5"
        >
          {/* Main Status & Delivery Header Banner */}
          <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-teal-500/10 via-amber-500/10 to-orange-500/10 border border-teal-500/30 dark:border-teal-500/20 space-y-4">
            
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1.5 flex-wrap">
                  <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#2A8080] text-white">
                    {trackingRecord.productCode}
                  </span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-white/80 dark:bg-slate-800 text-[#1A2E30] dark:text-white border border-stone-200 dark:border-slate-700">
                    {trackingRecord.category}
                  </span>
                  {trackingRecord.isFlagshipPillar && (
                    <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded-full uppercase border border-amber-400/30">
                      Core Flagship Pillar
                    </span>
                  )}
                  <span className="font-mono text-[10px] text-stone-500 dark:text-slate-400">
                    ID: {trackingRecord.orderId}
                  </span>
                </div>
                
                <h4 className="font-display font-bold text-lg sm:text-xl text-[#1A2E30] dark:text-white">
                  {trackingRecord.productName}
                </h4>
              </div>

              {/* Status Indicator Pill next to order results (Requirement 6) */}
              <div className="flex flex-col sm:items-end gap-1.5 shrink-0">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-stone-500 dark:text-slate-400 font-semibold hidden sm:inline">
                    Status:
                  </span>
                  {renderStatusPill(trackingRecord.status)}
                </div>
                <span className="text-[10px] font-mono text-stone-500 dark:text-slate-400">
                  Client: {trackingRecord.clientName}
                </span>
              </div>
            </div>

            {/* Estimated Delivery Date Card (Requirement 6) */}
            <div className="p-3.5 rounded-xl bg-white/90 dark:bg-[#0D151C]/90 border border-[#E5DCD5] dark:border-slate-700/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-teal-500/10 dark:bg-teal-500/20 flex items-center justify-center text-[#2A8080] dark:text-[#36D1DC] shrink-0">
                  <Calendar className="w-5 h-5" />
                </div>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400">
                    Estimated Delivery Date
                  </div>
                  <div className="font-display font-bold text-base sm:text-lg text-[#1A2E30] dark:text-white flex items-center gap-2">
                    <span>{trackingRecord.estimatedDeliveryDate}</span>
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 font-sans">
                      {trackingRecord.deliveryTimeRemaining}
                    </span>
                  </div>
                </div>
              </div>

              <div className="text-left sm:text-right text-xs">
                <div className="text-[11px] font-bold text-stone-500 dark:text-slate-400">
                  Delivery Schedule
                </div>
                <div className="text-stone-700 dark:text-slate-300 font-medium">
                  Confirmed per project scope
                </div>
              </div>
            </div>

            {/* Step-by-Step Horizontal Production Pipeline Progress Bar ('Received' -> 'Editing' -> 'Review' -> 'Delivered') */}
            <div className="pt-2 border-t border-stone-200/80 dark:border-slate-800">
              <ProductionPipelineProgressBar
                status={trackingRecord.status}
                stageIndex={trackingRecord.currentStageIndex}
                estimatedDeliveryDate={trackingRecord.estimatedDeliveryDate}
                deliveryTimeRemaining={trackingRecord.deliveryTimeRemaining}
              />
            </div>
          </div>

          {/* 5-Stage Production Pipeline Visual Roadmap (Requirement 5) */}
          <div className="p-4 sm:p-5 rounded-xl border border-[#E5DCD5] dark:border-slate-800 bg-white dark:bg-[#111827] space-y-4">
            <div className="flex items-center justify-between">
              <h5 className="font-bold text-xs uppercase tracking-wider text-[#1A2E30] dark:text-white flex items-center gap-2">
                <Activity className="w-4 h-4 text-[#2A8080] dark:text-[#36D1DC]" />
                <span>Production Pipeline Stages</span>
              </h5>
              <span className="text-[10px] font-mono text-stone-500">
                Stage {(trackingRecord.currentStageIndex ?? 0) + 1} of 5
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
              {(trackingRecord.stages ?? []).map((stage: any) => {
                const isComp = stage.status === 'completed';
                const isAct = stage.status === 'active';
                return (
                  <div
                    key={stage.id}
                    className={`p-3 rounded-xl border flex flex-col justify-between space-y-2 transition-all ${
                      isComp
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-300 dark:border-emerald-800/40 text-emerald-900 dark:text-emerald-200'
                        : isAct
                        ? 'bg-amber-50/80 dark:bg-amber-950/30 border-amber-400 dark:border-amber-700 text-amber-950 dark:text-amber-200 ring-2 ring-amber-400/50 shadow-xs'
                        : 'bg-stone-50/70 dark:bg-slate-800/40 border-stone-200 dark:border-slate-800 text-stone-500 dark:text-slate-400'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[10px] font-bold">{stage.step}</span>
                      {isComp ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      ) : isAct ? (
                        <Activity className="w-4 h-4 text-amber-600 dark:text-amber-400 animate-spin shrink-0" />
                      ) : (
                        <span className="w-2.5 h-2.5 rounded-full bg-stone-300 dark:bg-slate-600" />
                      )}
                    </div>
                    <div>
                      <div className="font-bold text-xs leading-tight mb-1">{stage.title}</div>
                      <div className="text-[10px] opacity-80 leading-snug">{stage.description}</div>
                    </div>
                    <div className="pt-1 text-[9px] font-mono uppercase font-bold opacity-75">
                      {isComp ? 'Completed' : isAct ? 'In Progress' : 'Queued'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Project Lead & Verified Pricing */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="p-4 rounded-xl border border-[#E5DCD5] dark:border-slate-800 bg-stone-50/60 dark:bg-slate-900/40 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Assigned Project Lead
              </div>
              <div className="font-display font-bold text-base text-[#1A2E30] dark:text-white">
                {trackingRecord.projectLead}
              </div>
              <p className="text-xs text-stone-600 dark:text-slate-400 leading-relaxed">
                Founder &amp; Multimedia Specialist. Directly overseeing timeline pacing, audio harmonics, and visual grading.
              </p>
            </div>

            <div className="p-4 rounded-xl border border-[#E5DCD5] dark:border-slate-800 bg-stone-50/60 dark:bg-slate-900/40 space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider text-stone-500">
                Verified Pricing &amp; Savings (PID.NO Omitted)
              </div>
              <div className="flex items-baseline gap-2">
                <span className="font-display font-bold text-lg text-[#1A2E30] dark:text-white">
                  {trackingRecord.salePrice}
                </span>
                <span className="text-xs text-stone-400 line-through font-mono">
                  MRP: {trackingRecord.mrpPrice}
                </span>
                <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 px-1.5 py-0.5 rounded">
                  {trackingRecord.discount} OFF
                </span>
              </div>
              <p className="text-xs text-stone-600 dark:text-slate-400">
                Master Catalog Verified · Privacy Compliant
              </p>
            </div>
          </div>

          {/* Deliverables Checklist */}
          <div className="p-4 rounded-xl border border-[#E5DCD5] dark:border-slate-800 bg-white dark:bg-[#111827] space-y-2">
            <div className="text-xs font-bold uppercase tracking-wider text-[#1A2E30] dark:text-white flex items-center gap-1.5">
              <FileCheck className="w-3.5 h-3.5 text-[#2A8080]" />
              <span>Deliverables Included in Scope</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-stone-600 dark:text-slate-300">
              {trackingRecord.deliverables.map((del, dIdx) => (
                <div key={dIdx} className="flex items-center gap-1.5">
                  <Check className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                  <span>{del}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Action Row */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => handleCopy(trackingRecord.productCode, 'Product Code')}
              className="px-4 py-2 rounded-xl border border-stone-200 dark:border-slate-700 bg-stone-100 dark:bg-slate-800 text-xs font-bold text-[#1A2E30] dark:text-white hover:bg-stone-200 dark:hover:bg-slate-700 cursor-pointer inline-flex items-center gap-1.5"
            >
              {copiedText === trackingRecord.productCode ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-500" />
                  <span>Code Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>Copy Product Code ({trackingRecord.productCode})</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  if (onCloseParentModal) onCloseParentModal();
                  if (onNavigatePillar && trackingRecord.isFlagshipPillar) {
                    onNavigatePillar(trackingRecord.productCode);
                  } else if (onNavigateProducts) {
                    onNavigateProducts();
                  }
                }}
                className="px-4 py-2 rounded-xl bg-[#2A8080] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#206363] transition-all cursor-pointer inline-flex items-center gap-1.5"
              >
                <Package className="w-3.5 h-3.5" />
                <span>View in Catalog</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => {
                  if (onCloseParentModal) onCloseParentModal();
                  if (onOpenBooking) onOpenBooking(trackingRecord.productName);
                }}
                className="px-4 py-2 rounded-xl bg-[#C04020] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#9e3217] transition-all cursor-pointer inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Request Revision</span>
              </button>
            </div>
          </div>

        </motion.div>
      ) : (
        <div className="text-center py-12 px-4 rounded-xl border border-dashed border-[#E5DCD5] dark:border-slate-800 bg-stone-50/50 dark:bg-slate-900/30">
          <Package className="w-12 h-12 text-stone-400 mx-auto mb-3" />
          <h4 className="font-display text-lg font-bold text-[#1A2E30] dark:text-white mb-1">
            No Matching Project Found for &quot;{cleanQuery}&quot;
          </h4>
          <p className="text-xs text-[#536060] dark:text-slate-400 max-w-sm mx-auto mb-4 leading-relaxed">
            Please enter any valid code from our 48-item Storefront Catalog (e.g. OF9FP5P4, OF2FE8L3, OF4FM3V2, OF6FM9G1, SV8CV1E2) or click one of the quick pack buttons above.
          </p>
        </div>
      )}

    </div>
  );
};
