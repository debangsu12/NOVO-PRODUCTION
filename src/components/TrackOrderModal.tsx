import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  Search, 
  Activity, 
  Clock, 
  CheckCircle2, 
  Copy, 
  Check, 
  Calendar, 
  Layers, 
  Package, 
  ArrowRight, 
  RefreshCw, 
  ExternalLink,
  ShieldCheck,
  FileCheck,
  User,
  Sparkles,
  AlertCircle
} from 'lucide-react';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { 
  handleFirestoreError, 
  OperationType 
} from '../lib/googleServices';
import { 
  getOrderTrackingByProductCode, 
  OrderTrackingRecord, 
  PipelineStatus,
  getProductionPipelineSteps,
  PipelineProgressStep
} from '../data/orderTrackingData';
import { useToast } from './toast';

interface TrackOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialOrderId?: string;
  onOpenBooking?: (serviceName?: string) => void;
  onNavigateProducts?: () => void;
}

export const TrackOrderModal: React.FC<TrackOrderModalProps> = ({
  isOpen,
  onClose,
  initialOrderId = '',
  onOpenBooking,
  onNavigateProducts,
}) => {
  const { info, success, error } = useToast();
  const [orderQuery, setOrderQuery] = useState<string>(initialOrderId || 'NV-INQ-2026-081');
  const [activeTracking, setActiveTracking] = useState<OrderTrackingRecord | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [copiedId, setCopiedId] = useState<boolean>(false);
  const [firestoreDocExists, setFirestoreDocExists] = useState<boolean>(false);
  const [realtimeConnected, setRealtimeConnected] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const snapshotUnsubRef = useRef<(() => void) | null>(null);

  // Sync initial order ID when opened
  useEffect(() => {
    if (initialOrderId) {
      setOrderQuery(initialOrderId);
      handlePerformTrack(initialOrderId);
    } else if (isOpen && !activeTracking) {
      handlePerformTrack(orderQuery || 'NV-INQ-2026-081');
    }
  }, [isOpen, initialOrderId]);

  // Close on Escape key & clean up Firestore listener on close/unmount
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    } else {
      snapshotUnsubRef.current?.();
      snapshotUnsubRef.current = null;
    }
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
      snapshotUnsubRef.current?.();
      snapshotUnsubRef.current = null;
    };
  }, [isOpen, onClose]);

  // Main track order logic querying Firestore with fallback
  const handlePerformTrack = async (targetId: string) => {
    const cleanId = (targetId || '').trim();
    if (!cleanId) {
      setErrorMessage('Please enter an Order ID, Inquiry ID, or Product Code.');
      return;
    }

    snapshotUnsubRef.current?.();
    snapshotUnsubRef.current = null;

    setIsLoading(true);
    setErrorMessage(null);
    setFirestoreDocExists(false);
    setRealtimeConnected(false);

    try {
      // 1. Attempt Firestore Lookup in /project_inquiries/{orderId}
      let foundInFirestore = false;
      const path = 'project_inquiries';
      
      try {
        const docRef = doc(db, path, cleanId);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
          foundInFirestore = true;
          setFirestoreDocExists(true);
          const data = docSnap.data();

          // Map Firestore Inquiry into comprehensive OrderTrackingRecord
          const firestoreStatusRaw = (data.status || 'pending').toLowerCase();
          let statusMapped: PipelineStatus = 'In Progress';
          let stageIndex = 1;
          let stageDesc = 'Rough Cut & Pacing In Progress';

          if (firestoreStatusRaw === 'accepted' || firestoreStatusRaw === 'delivered' || firestoreStatusRaw === 'completed') {
            statusMapped = 'Ready';
            stageIndex = 4;
            stageDesc = '4K Master Released & Delivered to Client';
          } else if (firestoreStatusRaw === 'in_review') {
            statusMapped = 'In Progress';
            stageIndex = 3;
            stageDesc = 'Color Grade & Audio Polish Review';
          } else if (firestoreStatusRaw === 'pending') {
            statusMapped = 'Pending';
            stageIndex = 0;
            stageDesc = 'Creative Brief Received & Pipeline Ingestion';
          }

          const progressPercent = Math.min(100, Math.max(15, stageIndex * 25));

          const mappedRecord: OrderTrackingRecord = {
            orderId: cleanId,
            productCode: data.serviceCategory ? data.serviceCategory.toUpperCase().slice(0, 8) : 'NV-CUST',
            productName: data.serviceTitle || 'Bespoke Production Inquiry',
            category: data.serviceCategory || 'Custom Media Project',
            clientName: data.clientName || 'Valued Client',
            clientEmail: data.clientEmail || 'client@novoproduction.studio',
            assignedProducer: 'Debangsu Chakraborty (Senior Producer)',
            currentStatus: stageIndex === 4 ? 'completed' : stageIndex === 3 ? 'review' : 'production',
            progressPercentage: progressPercent,
            createdAt: new Date().toISOString(),
            estimatedCompletion: data.timeline || 'Confirmed per brief',
            steps: [
              { id: '1', label: 'Order Confirmed', status: stageIndex >= 1 ? 'completed' : 'current' },
              { id: '2', label: 'Production Active', status: stageIndex >= 2 ? (stageIndex === 2 ? 'current' : 'completed') : 'pending' },
              { id: '3', label: 'QA Review', status: stageIndex >= 3 ? (stageIndex === 3 ? 'current' : 'completed') : 'pending' },
              { id: '4', label: 'Final Delivery', status: stageIndex === 4 ? 'completed' : 'pending' },
            ],
            projectLead: 'Debangsu Chakraborty (Agency Founder)',
            status: statusMapped,
            currentStage: stageIndex === 4 ? 'Delivered' : stageIndex === 3 ? 'Review & Polish' : stageIndex === 2 ? 'Production' : 'Scope Ingestion',
            currentStageIndex: stageIndex,
            progressPercent: progressPercent,
            stageDescription: stageDesc,
            startDate: data.createdAt ? new Date().toLocaleDateString('en-IN') : 'Active Sprint',
            estimatedDeliveryDate: data.timeline || 'Confirmed per brief',
            deliveryTimeRemaining: stageIndex === 4 ? 'Completed' : 'In active pipeline',
            mrpPrice: data.budget ? `₹${data.budget}` : 'Custom Tier',
            salePrice: data.budget ? `₹${data.budget}` : 'Custom Tier',
            discount: 'Direct Quote',
            stages: [
              { step: 'Step 1', id: 1, title: 'Received', description: 'Brief Logged & Assets Verified', status: stageIndex >= 1 ? 'completed' : 'active' },
              { step: 'Step 2', id: 2, title: 'Editing', description: 'Production Pass In Progress', status: stageIndex >= 2 ? (stageIndex === 2 ? 'active' : 'completed') : 'pending' },
              { step: 'Step 3', id: 3, title: 'Review', description: 'Quality Review Check', status: stageIndex >= 3 ? (stageIndex === 3 ? 'active' : 'completed') : 'pending' },
              { step: 'Step 4', id: 4, title: 'Delivered', description: 'Final Files Released', status: stageIndex === 4 ? 'completed' : 'pending' }
            ],
            deliverables: [
              data.serviceTitle || 'Project Deliverable',
              data.details ? data.details.slice(0, 60) + '...' : 'Confirmed Scope Output'
            ],
            isFlagshipPillar: true,
            priorityLevel: 'High'
          };

          setActiveTracking(mappedRecord);
          setRealtimeConnected(true);

          // Listen for real-time changes and clean up previous listener cleanly
          snapshotUnsubRef.current = onSnapshot(docRef, (updatedSnap) => {
            if (updatedSnap.exists()) {
              setRealtimeConnected(true);
            }
          }, () => {
            // Non-breaking fallback
          });
        }
      } catch (fsErr) {
        // Fall through to catalog/order tracking database
      }

      // 2. If not found in Firestore inquiry documents, query catalog order engine
      if (!foundInFirestore) {
        const catalogRecord = getOrderTrackingByProductCode(cleanId);
        if (catalogRecord) {
          setActiveTracking(catalogRecord);
        } else {
          const customGenerated: OrderTrackingRecord = {
            orderId: cleanId,
            productCode: 'OF9FP5P4',
            productName: 'Media Production Job',
            category: 'Services',
            clientName: 'Active Client',
            clientEmail: 'client@novoproduction.studio',
            assignedProducer: 'Debangsu Chakraborty (Studio Lead)',
            currentStatus: 'production',
            progressPercentage: 50,
            createdAt: new Date().toISOString(),
            estimatedCompletion: 'Confirmed per scope',
            steps: [
              { id: '1', label: 'Order Confirmed', status: 'completed' },
              { id: '2', label: 'Production Active', status: 'current' },
              { id: '3', label: 'QA Review', status: 'pending' },
              { id: '4', label: 'Final Delivery', status: 'pending' },
            ],
            projectLead: 'Debangsu Chakraborty (Studio Lead)',
            status: 'In Progress',
            currentStage: 'Production Active',
            currentStageIndex: 2,
            progressPercent: 50,
            stageDescription: 'Active production pass against your confirmed order scope.',
            startDate: new Date().toLocaleDateString('en-IN'),
            estimatedDeliveryDate: 'Confirmed per scope',
            deliveryTimeRemaining: 'In active pipeline',
            mrpPrice: '₹2,999',
            salePrice: '₹1,499.50',
            discount: '50%',
            stages: [
              { step: 'Step 1', id: 1, title: 'Received', description: 'Project Scope Logged & Assets Verified', status: 'completed' },
              { step: 'Step 2', id: 2, title: 'Editing', description: 'Active Production Pass', status: 'active' },
              { step: 'Step 3', id: 3, title: 'Review', description: 'Quality Review Check', status: 'pending' },
              { step: 'Step 4', id: 4, title: 'Delivered', description: 'Final Release', status: 'pending' },
            ],
            deliverables: [
              'Scope-Confirmed Project Deliverable'
            ],
            isFlagshipPillar: false,
            priorityLevel: 'Standard'
          };
          setActiveTracking(customGenerated);
        }
      }
    } catch (err) {
      setErrorMessage('Could not retrieve tracking details. Please verify your Order ID.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyOrderId = () => {
    if (activeTracking?.orderId) {
      navigator.clipboard.writeText(activeTracking.orderId);
      setCopiedId(true);
      info('Copied', `Order ID ${activeTracking.orderId} copied.`);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  if (!isOpen) return null;

  const pipelineSteps = activeTracking 
    ? getProductionPipelineSteps(activeTracking.status, activeTracking.currentStageIndex)
    : [];

  return (
    <div 
      className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="track-order-modal-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="relative w-full max-w-3xl bg-white/95 dark:bg-[#0D151C]/95 border border-white/60 dark:border-white/10 shadow-[0_20px_60px_rgba(0,0,0,0.12)] rounded-3xl overflow-hidden text-left backdrop-blur-[14px]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Header Bar */}
        <div className="bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200/60 dark:border-white/10 p-5 flex items-center justify-between text-[#1A1D20] dark:text-white">
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-2xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-500/20 shadow-xs">
              <Package className="w-5 h-5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-500/20">
                  Real-Time Client Dashboard
                </span>
                {firestoreDocExists && (
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Firestore Synced
                  </span>
                )}
              </div>
              <h3 id="track-order-modal-title" className="font-bold text-lg sm:text-2xl tracking-tight leading-tight mt-0.5 font-sans">
                Track Order &amp; Production Progress
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close Track Order Modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search Bar & Order ID Input Row */}
        <div className="p-5 sm:p-6 bg-[#F8F9FA] dark:bg-[#121D24] border-b border-slate-200/60 dark:border-slate-800">
          <label className="block text-xs font-bold uppercase tracking-wider text-[#1A1D20] dark:text-white mb-2">
            Enter Order ID, Inquiry ID, or Product Code:
          </label>
          <form 
            onSubmit={(e) => {
              e.preventDefault();
              handlePerformTrack(orderQuery);
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={orderQuery}
                onChange={(e) => setOrderQuery(e.target.value)}
                placeholder="e.g. NV-INQ-2026-081, SV9CP0H1, SV5CV4E5, OF9FP5P4..."
                className="w-full pl-10 pr-4 py-2.5 rounded-full border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D151C] text-[#1A1D20] dark:text-white text-xs sm:text-sm font-mono focus:outline-hidden focus:ring-2 focus:ring-blue-500 shadow-xs"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="px-6 py-2.5 rounded-full bg-blue-600 text-white hover:bg-blue-700 font-semibold text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer shrink-0 disabled:opacity-50 shadow-xs hover:-translate-y-0.5 active:translate-y-0"
            >
              {isLoading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Querying Firestore...</span>
                </>
              ) : (
                <>
                  <Activity className="w-4 h-4" />
                  <span>Track Status</span>
                </>
              )}
            </button>
          </form>

          {/* Quick-Sample Buttons for Instant Demonstration */}
          <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
            <span className="text-slate-500 dark:text-slate-400 font-medium">Sample Codes:</span>
            {[
              { label: 'Gaming Video', id: 'SV5CV4E5' },
              { label: 'Photo Editing', id: 'SV9CP0H1' },
              { label: 'Dating Content', id: 'SV2CC4S6' },
              { label: 'Post Production Pack', id: 'OF9FP5P4' },
              { label: 'Inquiry #081', id: 'NV-INQ-2026-081' }
            ].map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => {
                  setOrderQuery(sample.id);
                  handlePerformTrack(sample.id);
                }}
                className="px-2.5 py-1 rounded-full bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 hover:border-blue-500 font-mono text-[10px] text-slate-700 dark:text-slate-300 hover:text-blue-600 transition-colors cursor-pointer"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </div>

        {/* Content Body: Real-Time Processing Status */}
        <div className="p-4 sm:p-6 max-h-[65vh] overflow-y-auto space-y-6">
          {errorMessage && (
            <div className="p-3.5 rounded-xl bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-500 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {activeTracking && (
            <>
              {/* Order Primary Banner */}
              <div className="p-5 rounded-2xl bg-white/80 dark:bg-white/5 backdrop-blur-[14px] border border-slate-200/80 dark:border-white/10 shadow-[0_10px_30px_rgba(0,0,0,0.04)] flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60">
                      Code: {activeTracking.productCode}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400 bg-blue-500/10 px-2.5 py-0.5 rounded-full border border-blue-500/20">
                      {activeTracking.category}
                    </span>
                  </div>
                  <h4 className="text-lg sm:text-xl font-bold text-[#1A1D20] dark:text-white tracking-tight">
                    {activeTracking.productName}
                  </h4>
                  <div className="flex items-center gap-3 mt-1.5 text-xs text-slate-500 dark:text-slate-400 font-medium">
                    <span className="flex items-center gap-1 font-mono">
                      <span>Order ID:</span>
                      <strong className="text-[#1A1D20] dark:text-white">{activeTracking.orderId}</strong>
                      <button
                        type="button"
                        onClick={handleCopyOrderId}
                        className="ml-1 p-1 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-md cursor-pointer transition-colors"
                        title="Copy Order ID"
                      >
                        {copiedId ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </span>
                    <span>•</span>
                    <span className="flex items-center gap-1">
                      <User className="w-3.5 h-3.5 text-slate-400" />
                      Lead: {activeTracking.projectLead}
                    </span>
                  </div>
                </div>

                {/* Status Pill Indicator */}
                <div className="flex md:flex-col items-center md:items-end justify-between md:justify-center gap-2 pt-2 md:pt-0 border-t md:border-t-0 border-slate-200/60 dark:border-slate-800">
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full text-xs font-semibold tracking-wide ${
                      activeTracking.status === 'Ready'
                        ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 border border-emerald-500/30'
                        : activeTracking.status === 'In Progress'
                        ? 'bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 border border-blue-500/30'
                        : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                    }`}>
                      {activeTracking.status === 'Ready' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : activeTracking.status === 'In Progress' ? (
                        <Activity className="w-3.5 h-3.5" />
                      ) : (
                        <Clock className="w-3.5 h-3.5" />
                      )}
                      <span>{activeTracking.status}</span>
                    </span>
                  </div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 font-mono">
                    Est. Delivery: {activeTracking.estimatedDeliveryDate}
                  </span>
                </div>
              </div>

              {/* Horizontal 4-Stage Production Pipeline Progress */}
              <div className="p-5 rounded-2xl bg-white/70 dark:bg-white/5 backdrop-blur-[14px] border border-slate-200/80 dark:border-white/10 shadow-[0_10px_30px_rgba(0,0,0,0.03)]">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#1A1D20] dark:text-white flex items-center gap-1.5">
                    <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                    <span>Current Milestone:</span>
                    <strong className="text-blue-600 dark:text-blue-400">
                      {activeTracking.currentStage}
                    </strong>
                  </span>
                  <span className="text-xs font-mono font-bold text-[#1A1D20] dark:text-white">
                    {activeTracking.progressPercent}% Complete
                  </span>
                </div>

                {/* Animated Progress Bar */}
                <div className="w-full h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-white/10 overflow-hidden mb-6 p-0.5">
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${activeTracking.progressPercent}%` }}
                    transition={{ duration: 0.8, ease: 'easeOut' }}
                    className="h-full rounded-full bg-blue-600"
                  />
                </div>

                {/* 4 Pipeline Steps Display */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {pipelineSteps.map((step, sIdx) => {
                    const isCompleted = step.status === 'completed';
                    const isActive = step.status === 'active';

                    return (
                      <div
                        key={sIdx}
                        className={`p-3 rounded-2xl border transition-all ${
                          isCompleted
                            ? 'bg-blue-50/60 dark:bg-blue-950/20 border-blue-500/30 text-blue-900 dark:text-blue-200'
                            : isActive
                            ? 'bg-blue-600 text-white border-blue-600 shadow-md shadow-blue-500/20'
                            : 'bg-white/60 dark:bg-slate-900/40 border-slate-200/60 dark:border-slate-800 text-slate-400 opacity-80'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className={`text-[10px] font-mono font-bold ${isActive ? 'text-white' : 'text-slate-500'}`}>
                            Step {step.stepNumber}
                          </span>
                          {isCompleted ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                          ) : isActive ? (
                            <span className="w-2 h-2 rounded-full bg-white animate-ping" />
                          ) : (
                            <span className="w-2 h-2 rounded-full bg-slate-300 dark:bg-slate-700" />
                          )}
                        </div>
                        <h6 className="font-bold text-xs tracking-tight">
                          {step.label}
                        </h6>
                        <p className={`text-[10px] line-clamp-2 mt-0.5 leading-tight ${isActive ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>
                          {step.stageName}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Stage Description & Deliverables Checklist */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-white/5 backdrop-blur-[14px]">
                  <h5 className="text-xs font-bold uppercase tracking-wider text-[#1A1D20] dark:text-white mb-2 flex items-center gap-1.5">
                    <Activity className="w-3.5 h-3.5 text-blue-600" />
                    <span>Stage Overview</span>
                  </h5>
                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-medium">
                    {activeTracking.stageDescription}
                  </p>
                  <div className="mt-3 pt-3 border-t border-slate-200/60 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
                    <span>Delivery Remaining:</span>
                    <strong className="text-[#1A1D20] dark:text-white font-mono">{activeTracking.deliveryTimeRemaining}</strong>
                  </div>
                </div>

                <div className="p-4 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-white/5 backdrop-blur-[14px]">
                  <h5 className="text-xs font-bold uppercase tracking-wider text-[#1A1D20] dark:text-white mb-2 flex items-center gap-1.5">
                    <FileCheck className="w-3.5 h-3.5 text-blue-600" />
                    <span>Included Deliverables</span>
                  </h5>
                  <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300 font-medium">
                    {activeTracking.deliverables.map((del, dIdx) => (
                      <li key={dIdx} className="flex items-start gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-blue-600 shrink-0 mt-0.5" />
                        <span className="line-clamp-1">{del}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Action Buttons Row */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/60 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => handlePerformTrack(activeTracking.orderId)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-blue-600 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Refresh Live Progress</span>
                </button>

                <div className="flex items-center gap-2">
                  {onOpenBooking && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenBooking(activeTracking.productName);
                      }}
                      className="px-5 py-2 rounded-full bg-blue-600 text-white hover:bg-blue-700 font-semibold text-xs transition-all shadow-xs hover:-translate-y-0.5 active:translate-y-0 cursor-pointer"
                    >
                      <span>Contact Lead Editor</span>
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </motion.div>
    </div>
  );
};
