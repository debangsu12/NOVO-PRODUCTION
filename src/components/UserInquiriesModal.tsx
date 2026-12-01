import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  FolderSync, 
  CheckCircle2, 
  Clock, 
  Copy, 
  Check, 
  Send, 
  LogOut,
  Sparkles,
  Search,
  ArrowRight,
  ShieldCheck,
  Package,
  Layers,
  Activity,
  AlertCircle,
  Calendar,
  History,
  ShoppingBag,
  Mail,
  UserCheck,
  FileCheck,
  ExternalLink,
  FileDown,
  FileText,
  Receipt,
  RefreshCw,
  Filter,
  RotateCcw
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from './toast';
import { PRODUCT_CATALOG, CORE_FLAGSHIP_PILLARS } from '../data/productsData';
import { getRecentProjectInquiries, FirestoreProjectItem } from '../lib/googleServices';
import { 
  getUserPastOrdersByEmail, 
  OrderTrackingRecord,
  PipelineStatus
} from '../data/orderTrackingData';
import { OrderTracking } from './OrderTracking';
import { ProductionPipelineProgressBar } from './ProductionPipelineProgressBar';
import { 
  generatePastOrdersPdf, 
  generateSingleOrderPdf, 
  generateInquiryQuotePdf,
  generateAllInquiriesQuotePdf,
  computeOrderFinancials,
  computeStatementSummary 
} from '../lib/orderPdfGenerator';
import { sanitizeUserFacingErrorMessage } from '../lib/security';

interface UserInquiriesModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenBooking: () => void;
  onNavigateProducts?: () => void;
  onNavigatePillar?: (code: string) => void;
}

export const UserInquiriesModal: React.FC<UserInquiriesModalProps> = ({
  isOpen,
  onClose,
  onOpenBooking,
  onNavigateProducts,
  onNavigatePillar,
}) => {
  const { user, inquiries, signInWithGoogle, signOutUser } = useAuth();
  const { info, success } = useToast();
  
  // Default to 'orders' tab ("My Orders")
  const [activeTab, setActiveTab] = useState<'orders' | 'history' | 'tracking' | 'inquiries'>('orders');
  const [trackingCodeInput, setTrackingCodeInput] = useState<string>('OF9FP5P4');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [customGuestEmail, setCustomGuestEmail] = useState<string>('');
  const [isGeneratingPdf, setIsGeneratingPdf] = useState<boolean>(false);

  // Live Firestore Orders & Inquiries State
  const [firestoreOrders, setFirestoreOrders] = useState<FirestoreProjectItem[]>([]);
  const [isRefreshingFirestore, setIsRefreshingFirestore] = useState<boolean>(false);
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'in_progress' | 'ready'>('all');

  const fetchFirestoreOrders = async (silent = false) => {
    if (!user) return;
    setIsRefreshingFirestore(true);
    try {
      const results = await getRecentProjectInquiries(50);
      setFirestoreOrders(results);
      if (!silent) {
        success('Firestore Synchronized', `Retrieved ${results.length} past service orders from Firestore.`);
      }
    } catch (err) {
      const sanitized = sanitizeUserFacingErrorMessage(err, 'Failed to fetch project records.');
      info('Notice', sanitized);
    } finally {
      setIsRefreshingFirestore(false);
    }
  };

  useEffect(() => {
    if (isOpen && user) {
      fetchFirestoreOrders(true);
    }
  }, [isOpen, user]);

  // Memoized unified Firestore orders & inquiries (always runs unconditionally)
  const displayedFirestoreItems = useMemo(() => {
    const map = new Map<string, FirestoreProjectItem>();
    
    // Add real-time inquiries from context
    (inquiries || []).forEach((item) => {
      const key = item.id || `${item.serviceTitle}-${item.clientEmail}-${item.details?.slice(0, 20)}`;
      map.set(key, item);
    });
    
    // Add explicitly fetched inquiries
    (firestoreOrders || []).forEach((item) => {
      const key = item.id || `${item.serviceTitle}-${item.clientEmail}-${item.details?.slice(0, 20)}`;
      map.set(key, item);
    });

    let list = Array.from(map.values());

    // Search filter
    if (searchFilter.trim()) {
      const q = searchFilter.toLowerCase();
      list = list.filter((item) => 
        (item.serviceTitle || '').toLowerCase().includes(q) ||
        (item.serviceCategory || '').toLowerCase().includes(q) ||
        (item.details || '').toLowerCase().includes(q) ||
        (item.clientName || '').toLowerCase().includes(q) ||
        (item.id || '').toLowerCase().includes(q) ||
        (item.budget || '').toLowerCase().includes(q)
      );
    }

    // Status filter
    if (statusFilter !== 'all') {
      list = list.filter((item) => {
        const s = (item.status || 'pending').toLowerCase();
        if (statusFilter === 'pending') return s === 'pending';
        if (statusFilter === 'in_progress') return s === 'in progress' || s === 'in_progress' || s === 'editing' || s === 'in_review';
        if (statusFilter === 'ready') return s === 'ready' || s === 'accepted' || s === 'completed';
        return true;
      });
    }

    return list;
  }, [inquiries, firestoreOrders, searchFilter, statusFilter]);

  const handleCopy = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    info('Copied Reference ID', `Reference ${id} copied to clipboard.`);
    setTimeout(() => setCopiedId(null), 2000);
  };

  const effectiveEmail = user?.email || customGuestEmail.trim();
  const userPastOrders: OrderTrackingRecord[] = getUserPastOrdersByEmail(effectiveEmail);

  const statementSummary = computeStatementSummary(
    userPastOrders,
    effectiveEmail || 'client@novoproduction.studio',
    user?.displayName || (effectiveEmail ? effectiveEmail.split('@')[0] : 'Valued Client')
  );

  const handleDownloadAllOrdersPdf = () => {
    if (userPastOrders.length === 0) {
      info('No Orders Found', 'There are no past orders linked to this email to generate a PDF statement.');
      return;
    }
    try {
      setIsGeneratingPdf(true);
      generatePastOrdersPdf(
        userPastOrders,
        effectiveEmail || 'client@novoproduction.studio',
        user?.displayName || (effectiveEmail ? effectiveEmail.split('@')[0] : 'Valued Client')
      );
      success(
        'PDF Statement Downloaded',
        `Generated official statement for ${userPastOrders.length} projects with exact itemized totals.`
      );
    } catch (err) {
      const msg = sanitizeUserFacingErrorMessage(err, 'Failed to generate PDF statement. Please try again.');
      info('PDF Error', msg);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleDownloadSingleOrderPdf = (order: OrderTrackingRecord, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      generateSingleOrderPdf(
        order,
        effectiveEmail || 'client@novoproduction.studio',
        user?.displayName || (effectiveEmail ? effectiveEmail.split('@')[0] : 'Valued Client')
      );
      success(
        'Order Receipt Downloaded',
        `Downloaded PDF receipt for ${order.orderId} (${order.productCode}).`
      );
    } catch (err) {
      const msg = sanitizeUserFacingErrorMessage(err, 'Failed to generate PDF receipt. Please try again.');
      info('PDF Error', msg);
    }
  };

  const handleDownloadInquiryQuote = (inquiry: FirestoreProjectItem, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    try {
      setIsGeneratingPdf(true);
      generateInquiryQuotePdf(
        inquiry,
        effectiveEmail || 'client@novoproduction.studio',
        user?.displayName || (effectiveEmail ? effectiveEmail.split('@')[0] : 'Valued Client')
      );
      success(
        'PDF Quote Downloaded',
        `Downloaded official PDF Quote summary for "${inquiry.serviceTitle}".`
      );
    } catch (err) {
      const msg = sanitizeUserFacingErrorMessage(err, 'Failed to generate PDF Quote. Please try again.');
      info('PDF Error', msg);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const handleDownloadAllInquiriesQuote = () => {
    if (displayedFirestoreItems.length === 0) {
      info('No Inquiries Found', 'There are no active booking inquiries to generate a quote summary.');
      return;
    }
    try {
      setIsGeneratingPdf(true);
      generateAllInquiriesQuotePdf(
        displayedFirestoreItems,
        effectiveEmail || 'client@novoproduction.studio',
        user?.displayName || (effectiveEmail ? effectiveEmail.split('@')[0] : 'Valued Client')
      );
      success(
        'Quotes Summary Downloaded',
        `Generated consolidated PDF Quote for ${displayedFirestoreItems.length} project inquiries.`
      );
    } catch (err) {
      const msg = sanitizeUserFacingErrorMessage(err, 'Failed to generate Quotes Summary PDF. Please try again.');
      info('PDF Error', msg);
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  const calculateInquiryDeliveryDate = (status?: string) => {
    const s = (status || '').toLowerCase();
    const now = new Date();
    if (s === 'ready' || s === 'accepted' || s === 'completed') {
      return { date: 'Immediate QC Release', days: 'Ready Now' };
    }
    const daysOffset = (s === 'in progress' || s === 'in_progress' || s === 'in_review') ? 2 : 4;
    const est = new Date();
    est.setDate(now.getDate() + daysOffset);
    return {
      date: est.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      days: 'In Queue'
    };
  };

  const formatOrderDate = (dateVal: unknown): string => {
    if (!dateVal) return 'Recently';
    if (typeof dateVal === 'object' && dateVal !== null && 'toDate' in dateVal && typeof (dateVal as any).toDate === 'function') {
      try {
        return (dateVal as any).toDate().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      } catch {
        return 'Recently';
      }
    }
    if (typeof dateVal === 'string' || typeof dateVal === 'number') {
      const d = new Date(dateVal);
      if (!isNaN(d.getTime())) {
        return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      }
    }
    return 'Recently';
  };

  const getBookingStatusBadge = (status?: string) => {
    const s = (status || 'pending').toLowerCase();
    if (s === 'ready' || s === 'accepted' || s === 'completed') {
      return {
        label: 'Delivered / Ready',
        color: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border-emerald-500/30',
        icon: CheckCircle2,
      };
    }
    if (s === 'in progress' || s === 'in_progress' || s === 'editing') {
      return {
        label: 'In Production (Editing)',
        color: 'bg-teal-500/15 text-teal-600 dark:text-[#36D1DC] border-teal-500/30',
        icon: Activity,
      };
    }
    if (s === 'in_review' || s === 'review') {
      return {
        label: 'Quality Review',
        color: 'bg-indigo-500/15 text-indigo-600 dark:text-indigo-400 border-indigo-500/30',
        icon: FileCheck,
      };
    }
    return {
      label: 'Pending Review',
      color: 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30',
      icon: Clock,
    };
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 overflow-y-auto">
          {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/75 backdrop-blur-xs"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-4xl bg-white dark:bg-[#0D151C] rounded-2xl border border-[#E5DCD5] dark:border-slate-800 shadow-2xl overflow-hidden z-10 flex flex-col max-h-[90vh]"
        >
          {/* Header */}
          <div className="p-4 sm:p-5 border-b border-[#E5DCD5] dark:border-slate-800 flex items-center justify-between bg-stone-50/70 dark:bg-slate-900/50 shrink-0">
            <div className="flex items-center gap-3">
              {user?.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName || 'User'}
                  className="w-10 h-10 rounded-full border border-teal-500/30 object-cover"
                />
              ) : (
                <div className="w-10 h-10 rounded-full bg-[#2A8080] text-white flex items-center justify-center font-bold text-sm">
                  {user?.displayName?.[0] || 'C'}
                </div>
              )}
              <div>
                <div className="flex items-center gap-2">
                  <h3 className="font-display font-bold text-base sm:text-lg text-[#1A2E30] dark:text-white leading-tight">
                    {user?.displayName || 'Creator Studio Account'}
                  </h3>
                  {user ? (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
                      Google Verified
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20">
                      Guest Mode
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#536060] dark:text-slate-400 mt-0.5 flex items-center gap-1.5 font-mono">
                  <Mail className="w-3 h-3 text-[#2A8080]" />
                  <span>{user?.email || (customGuestEmail || 'No email attached')}</span>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1.5 sm:gap-2">
              {user ? (
                <button
                  type="button"
                  onClick={async () => {
                    await signOutUser();
                    onClose();
                  }}
                  className="p-2 text-stone-500 hover:text-rose-500 rounded-lg hover:bg-stone-200/50 dark:hover:bg-slate-800 transition-colors"
                  title="Sign out of account"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => signInWithGoogle()}
                  className="px-3 py-1.5 rounded-lg bg-[#2A8080] text-white text-xs font-bold hover:bg-[#206363] transition-colors cursor-pointer inline-flex items-center gap-1.5"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Sign In</span>
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                className="p-2 text-stone-500 hover:text-[#1A2E30] dark:hover:text-white rounded-lg hover:bg-stone-200/50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Navigation Tab Bar */}
          <div className="px-4 sm:px-5 py-2.5 bg-stone-100/80 dark:bg-slate-900/90 border-b border-[#E5DCD5] dark:border-slate-800 flex items-center gap-1.5 sm:gap-2 shrink-0 overflow-x-auto scrollbar-none">
            
            {/* Tab 1: My Orders (Live Firestore Inquiries & Booking Statuses) */}
            <button
              type="button"
              onClick={() => setActiveTab('orders')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'orders'
                  ? 'bg-white dark:bg-[#121D24] text-[#1A2E30] dark:text-white shadow-xs border border-stone-200 dark:border-slate-700'
                  : 'text-stone-600 dark:text-slate-400 hover:text-[#1A2E30] dark:hover:text-white'
              }`}
            >
              <ShoppingBag className="w-3.5 h-3.5 text-[#2A8080] dark:text-[#36D1DC]" />
              <span>My Orders</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-[#2A8080]/15 text-[#2A8080] dark:text-[#36D1DC] font-bold">
                {displayedFirestoreItems.length}
              </span>
            </button>

            {/* Tab 2: My Order History (Statements & PDF Receipts) */}
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'history'
                  ? 'bg-white dark:bg-[#121D24] text-[#1A2E30] dark:text-white shadow-xs border border-stone-200 dark:border-slate-700'
                  : 'text-stone-600 dark:text-slate-400 hover:text-[#1A2E30] dark:hover:text-white'
              }`}
            >
              <History className="w-3.5 h-3.5 text-[#2A8080] dark:text-[#36D1DC]" />
              <span>Statements &amp; Receipts</span>
              {user && (
                <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-[#2A8080]/15 text-[#2A8080] dark:text-[#36D1DC] font-bold">
                  {userPastOrders.length}
                </span>
              )}
            </button>

            {/* Tab 3: Single Product Code Search */}
            <button
              type="button"
              onClick={() => setActiveTab('tracking')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'tracking'
                  ? 'bg-white dark:bg-[#121D24] text-[#1A2E30] dark:text-white shadow-xs border border-stone-200 dark:border-slate-700'
                  : 'text-stone-600 dark:text-slate-400 hover:text-[#1A2E30] dark:hover:text-white'
              }`}
            >
              <Search className="w-3.5 h-3.5 text-amber-500" />
              <span>Code Lookup</span>
            </button>

            {/* Tab 4: Briefs Log (Firestore) */}
            <button
              type="button"
              onClick={() => setActiveTab('inquiries')}
              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer whitespace-nowrap ${
                activeTab === 'inquiries'
                  ? 'bg-white dark:bg-[#121D24] text-[#1A2E30] dark:text-white shadow-xs border border-stone-200 dark:border-slate-700'
                  : 'text-stone-600 dark:text-slate-400 hover:text-[#1A2E30] dark:hover:text-white'
              }`}
            >
              <FolderSync className="w-3.5 h-3.5 text-sky-500" />
              <span>Briefs Log</span>
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-stone-200 dark:bg-slate-700 text-stone-700 dark:text-slate-300 font-bold">
                {inquiries.length}
              </span>
            </button>

          </div>

          {/* ==================================================================== */}
          {/* TAB 0: MY ORDERS (LIVE FIRESTORE SERVICE INQUIRIES & BOOKING STATUS) */}
          {/* ==================================================================== */}
          {activeTab === 'orders' && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              
              {/* Firestore Header Banner */}
              <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-teal-500/10 via-amber-500/5 to-slate-500/10 border border-teal-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 mb-1.5">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#2A8080] dark:text-[#36D1DC] flex items-center gap-1.5">
                      <FolderSync className="w-3.5 h-3.5 text-[#2A8080] dark:text-[#36D1DC]" />
                      <span>Cloud Firestore Database</span>
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-teal-500/15 text-[#2A8080] dark:text-[#36D1DC] font-bold flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                      <span>Real-Time Sync</span>
                    </span>
                  </div>
                  <h4 className="font-display font-bold text-base sm:text-lg text-[#1A2E30] dark:text-white">
                    My Service Orders &amp; Booking Statuses
                  </h4>
                  <p className="text-xs text-[#536060] dark:text-slate-400 mt-0.5">
                    Live production status and specifications saved in Firestore collection <code className="font-mono text-teal-600 dark:text-teal-400 font-semibold">project_inquiries</code>.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => fetchFirestoreOrders(false)}
                    disabled={isRefreshingFirestore}
                    className="px-3 py-2 rounded-xl border border-teal-500/30 bg-white dark:bg-[#121D24] text-xs font-semibold text-[#1A2E30] dark:text-white hover:bg-stone-50 dark:hover:bg-slate-800 transition-all flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                    title="Synchronize live orders from Firestore database"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 text-[#2A8080] dark:text-[#36D1DC] ${isRefreshingFirestore ? 'animate-spin' : ''}`} />
                    <span>{isRefreshingFirestore ? 'Syncing...' : 'Sync Firestore'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadAllInquiriesQuote}
                    disabled={isGeneratingPdf || displayedFirestoreItems.length === 0}
                    className="px-3 py-2 rounded-xl border border-teal-500/30 bg-teal-50/70 dark:bg-teal-950/40 text-xs font-bold text-[#2A8080] dark:text-[#36D1DC] hover:bg-teal-100/70 dark:hover:bg-teal-900/50 transition-all flex items-center gap-1.5 cursor-pointer shadow-xs disabled:opacity-50"
                    title="Download consolidated PDF quote summary for all booking inquiries"
                  >
                    <FileDown className="w-3.5 h-3.5 text-[#2A8080] dark:text-[#36D1DC]" />
                    <span>Download All Quotes (PDF)</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenBooking();
                    }}
                    className="px-3.5 py-2 rounded-xl bg-[#2A8080] text-white text-xs font-bold hover:bg-[#206363] transition-all flex items-center gap-1.5 cursor-pointer shadow-xs"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>New Booking</span>
                  </button>
                </div>
              </div>

              {/* Status Quick Metrics */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="p-3 rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/80 dark:border-slate-800 text-center">
                  <div className="text-[10px] text-stone-500 dark:text-slate-400 font-semibold uppercase tracking-wider">Total Orders</div>
                  <div className="font-mono font-bold text-lg text-[#1A2E30] dark:text-white mt-0.5">
                    {displayedFirestoreItems.length}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/80 dark:border-slate-800 text-center">
                  <div className="text-[10px] text-amber-600 dark:text-amber-400 font-semibold uppercase tracking-wider">Pending Review</div>
                  <div className="font-mono font-bold text-lg text-amber-600 dark:text-amber-400 mt-0.5">
                    {displayedFirestoreItems.filter(i => (i.status || 'pending').toLowerCase() === 'pending').length}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/80 dark:border-slate-800 text-center">
                  <div className="text-[10px] text-teal-600 dark:text-[#36D1DC] font-semibold uppercase tracking-wider">In Production</div>
                  <div className="font-mono font-bold text-lg text-teal-600 dark:text-[#36D1DC] mt-0.5">
                    {displayedFirestoreItems.filter(i => ['in_progress', 'in progress', 'editing', 'in_review', 'review'].includes((i.status || '').toLowerCase())).length}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/80 dark:border-slate-800 text-center">
                  <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold uppercase tracking-wider">Ready / QC</div>
                  <div className="font-mono font-bold text-lg text-emerald-600 dark:text-emerald-400 mt-0.5">
                    {displayedFirestoreItems.filter(i => ['ready', 'accepted', 'completed'].includes((i.status || '').toLowerCase())).length}
                  </div>
                </div>
              </div>

              {/* Search & Filter Controls */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 pt-1">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    placeholder="Search orders by service title, category, client, or ID..."
                    className="w-full pl-9 pr-3.5 py-2 text-xs rounded-xl bg-stone-50 dark:bg-slate-900/70 border border-stone-200 dark:border-slate-800 text-[#1A2E30] dark:text-white placeholder-stone-400 focus:outline-hidden focus:border-[#2A8080]"
                  />
                  {searchFilter && (
                    <button
                      type="button"
                      onClick={() => setSearchFilter('')}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 text-xs"
                    >
                      ×
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                  <button
                    type="button"
                    onClick={() => setStatusFilter('all')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      statusFilter === 'all'
                        ? 'bg-[#1A2E30] text-white dark:bg-slate-700'
                        : 'bg-stone-100 dark:bg-slate-800/80 text-stone-600 dark:text-slate-400 hover:bg-stone-200'
                    }`}
                  >
                    All ({displayedFirestoreItems.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter('pending')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      statusFilter === 'pending'
                        ? 'bg-amber-600 text-white'
                        : 'bg-stone-100 dark:bg-slate-800/80 text-stone-600 dark:text-slate-400 hover:bg-stone-200'
                    }`}
                  >
                    Pending
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter('in_progress')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      statusFilter === 'in_progress'
                        ? 'bg-[#2A8080] text-white'
                        : 'bg-stone-100 dark:bg-slate-800/80 text-stone-600 dark:text-slate-400 hover:bg-stone-200'
                    }`}
                  >
                    In Production
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatusFilter('ready')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap cursor-pointer transition-colors ${
                      statusFilter === 'ready'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-stone-100 dark:bg-slate-800/80 text-stone-600 dark:text-slate-400 hover:bg-stone-200'
                    }`}
                  >
                    Ready
                  </button>
                </div>
              </div>

              {/* Guest / Unauthenticated Notice */}
              {!user && (
                <div className="p-4 rounded-xl border border-amber-300 dark:border-amber-700/50 bg-amber-50/50 dark:bg-amber-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 shrink-0">
                      <UserCheck className="w-5 h-5" />
                    </div>
                    <div>
                      <h5 className="font-bold text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                        Sign In for Firestore Live Order Tracking
                      </h5>
                      <p className="text-[11px] text-amber-800/80 dark:text-amber-300/70">
                        Sign in with Google to automatically pull all confidential service inquiries and deliverables registered under your email.
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => signInWithGoogle()}
                    className="px-3.5 py-1.5 rounded-lg bg-[#2A8080] text-white text-xs font-bold hover:bg-[#206363] transition-colors shrink-0 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Sign In with Google</span>
                  </button>
                </div>
              )}

              {/* Orders List / Empty State */}
              {displayedFirestoreItems.length === 0 ? (
                <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-[#E5DCD5] dark:border-slate-800 bg-stone-50/50 dark:bg-slate-900/30">
                  <ShoppingBag className="w-12 h-12 text-stone-400 mx-auto mb-3" />
                  <h4 className="font-display text-lg font-bold text-[#1A2E30] dark:text-white mb-1">
                    No Orders Matching Criteria
                  </h4>
                  <p className="text-xs text-[#536060] dark:text-slate-400 max-w-sm mx-auto mb-6 leading-relaxed">
                    {searchFilter || statusFilter !== 'all' 
                      ? 'No inquiries match your current search or status filter. Try clearing filters.'
                      : 'You do not have any past service inquiries or bookings yet. Submit a brief to create your first Firestore order.'}
                  </p>
                  <div className="flex items-center justify-center gap-2">
                    {(searchFilter || statusFilter !== 'all') && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchFilter('');
                          setStatusFilter('all');
                        }}
                        className="px-4 py-2 rounded-lg text-xs font-bold border border-stone-300 dark:border-slate-700 hover:bg-stone-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        Clear Filters
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onOpenBooking();
                      }}
                      className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-xs font-bold uppercase tracking-wider text-white bg-[#C04020] hover:bg-[#9e3217] transition-all shadow-xs cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Start New Project Brief</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {displayedFirestoreItems.map((item, idx) => {
                    const estDelivery = calculateInquiryDeliveryDate(item.status);
                    const stageIdx = (item.status === 'accepted' || item.status === 'ready' || item.status === 'completed') ? 4 : (item.status === 'in_review' || item.status === 'in progress' || item.status === 'in_progress') ? 2 : 0;
                    const badge = getBookingStatusBadge(item.status);
                    const StatusIcon = badge.icon;
                    const orderId = item.id || `NP-${(idx + 1).toString().padStart(4, '0')}`;

                    return (
                      <div
                        key={item.id || idx}
                        className="p-4 sm:p-5 rounded-2xl border border-[#E5DCD5] dark:border-slate-800 bg-white dark:bg-[#111827] shadow-xs hover:border-[#2A8080] dark:hover:border-[#2A8080] transition-colors space-y-4"
                      >
                        {/* Order Card Header */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2 border-b border-stone-100 dark:border-slate-800/80">
                          <div>
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-[10px] font-bold uppercase tracking-widest text-[#2A8080] dark:text-[#36D1DC]">
                                {item.serviceCategory || 'Media Production'}
                              </span>
                              <span className="text-stone-300 dark:text-slate-700">•</span>
                              <span className="text-[10px] font-mono text-stone-500">
                                {formatOrderDate(item.createdAt)}
                              </span>
                            </div>
                            <h4 className="font-display font-bold text-base text-[#1A2E30] dark:text-white flex items-center gap-2">
                              <span>{item.serviceTitle || 'Production Booking'}</span>
                            </h4>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            {/* Status Chip */}
                            <div className={`px-2.5 py-1 rounded-full text-[11px] font-bold border flex items-center gap-1.5 ${badge.color}`}>
                              <StatusIcon className="w-3.5 h-3.5" />
                              <span>{badge.label}</span>
                            </div>

                            {/* Reference Copy Button */}
                            <button
                              type="button"
                              onClick={(e) => handleCopy(orderId, e)}
                              className="px-2.5 py-1 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 text-[11px] font-mono text-stone-600 dark:text-slate-300 hover:text-[#1A2E30] dark:hover:text-white cursor-pointer inline-flex items-center gap-1"
                              title="Copy Firestore order ID"
                            >
                              {copiedId === orderId ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-500" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>ID: {orderId.slice(0, 10)}</span>
                                </>
                              )}
                            </button>
                          </div>
                        </div>

                        {/* Production Pipeline Progress Visualizer */}
                        <div className="p-3.5 rounded-xl bg-stone-50/70 dark:bg-slate-900/50 border border-stone-200/60 dark:border-slate-800">
                          <ProductionPipelineProgressBar
                            status={item.status || 'pending'}
                            stageIndex={stageIdx}
                            estimatedDeliveryDate={estDelivery.date}
                            deliveryTimeRemaining={estDelivery.days}
                          />
                        </div>

                        {/* Brief / Details Scope */}
                        {item.details && (
                          <div className="bg-stone-50 dark:bg-slate-900/60 p-3 rounded-xl border border-[#E5DCD5]/60 dark:border-slate-800 text-xs text-[#536060] dark:text-slate-300 leading-relaxed">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-stone-400 block mb-1">
                              Project Brief &amp; Scope:
                            </span>
                            {item.details}
                          </div>
                        )}

                        {/* Metadata Row: Client, Budget, Timeline & Attachments */}
                        <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-1 text-[#536060] dark:text-slate-400">
                          <div className="flex flex-wrap items-center gap-3 text-[11px]">
                            {item.clientName && (
                              <span className="flex items-center gap-1 font-medium text-[#1A2E30] dark:text-white">
                                <Mail className="w-3 h-3 text-stone-400" />
                                {item.clientName}
                              </span>
                            )}
                            {item.budget && (
                              <span>
                                Budget: <strong className="text-[#1A2E30] dark:text-white font-semibold">{item.budget}</strong>
                              </span>
                            )}
                            {item.timeline && (
                              <span>
                                Timeline: <strong className="text-[#1A2E30] dark:text-white font-semibold capitalize">{item.timeline}</strong>
                              </span>
                            )}
                          </div>

                          {/* Quick Actions */}
                          <div className="flex flex-wrap items-center gap-2 ml-auto">
                            <button
                              type="button"
                              onClick={(e) => handleDownloadInquiryQuote(item, e)}
                              disabled={isGeneratingPdf}
                              className="px-2.5 py-1.5 rounded-lg border border-teal-500/35 bg-teal-50/70 dark:bg-teal-950/40 text-[11px] font-bold text-[#2A8080] dark:text-[#36D1DC] hover:bg-teal-100/70 dark:hover:bg-teal-900/50 transition-colors cursor-pointer inline-flex items-center gap-1.5 shadow-xs"
                              title="Download official PDF Quote summary for this booking inquiry"
                            >
                              <FileDown className="w-3.5 h-3.5 text-[#2A8080] dark:text-[#36D1DC]" />
                              <span>Download PDF Quote</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                if (onNavigateProducts) onNavigateProducts();
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 text-[11px] font-semibold text-stone-700 dark:text-slate-300 hover:text-[#1A2E30] dark:hover:text-white cursor-pointer inline-flex items-center gap-1"
                            >
                              <Package className="w-3 h-3 text-[#2A8080]" />
                              <span>View Catalog</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenBooking();
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#C04020] text-white text-[11px] font-bold uppercase tracking-wider hover:bg-[#9e3217] transition-colors cursor-pointer inline-flex items-center gap-1"
                            >
                              <Send className="w-3 h-3" />
                              <span>Request Revision</span>
                            </button>
                          </div>
                        </div>

                        {/* Linked Google Drive Attachments (if any) */}
                        {item.linkedDriveFiles && item.linkedDriveFiles.length > 0 && (
                          <div className="pt-2 border-t border-stone-100 dark:border-slate-800/80 flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] uppercase font-bold text-stone-400">Drive Assets:</span>
                            {item.linkedDriveFiles.map((file, fIdx) => (
                              <a
                                key={file.id || fIdx}
                                href={file.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-stone-100 dark:bg-slate-800 text-[11px] text-[#2A8080] dark:text-[#36D1DC] hover:underline"
                              >
                                <span>{file.name}</span>
                                <ExternalLink className="w-2.5 h-2.5" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

            </div>
          )}

          {/* ==================================================================== */}
          {/* TAB 1: MY ORDER HISTORY SECTION (BY AUTHENTICATED EMAIL ADDRESS)     */}
          {/* ==================================================================== */}
          {activeTab === 'history' && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5">
              
              {/* Account Status Banner */}
              <div className="p-4 rounded-xl bg-gradient-to-r from-teal-500/10 via-amber-500/5 to-slate-500/10 border border-teal-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#2A8080] dark:text-[#36D1DC] flex items-center gap-1.5">
                      <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                      <span>Authenticated Studio Order History</span>
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.2 rounded-full bg-teal-500/15 text-[#2A8080] dark:text-[#36D1DC] font-bold">
                      Live Status
                    </span>
                  </div>
                  <h4 className="font-display font-bold text-base sm:text-lg text-[#1A2E30] dark:text-white">
                    Past Projects &amp; Deliverables Linked to Email
                  </h4>
                  <p className="text-xs text-[#536060] dark:text-slate-400 mt-0.5">
                    Viewing timeline stages for <strong className="font-mono text-[#1A2E30] dark:text-white">{effectiveEmail || 'your studio profile'}</strong>.
                  </p>
                </div>

                <div className="flex items-center gap-3 text-xs shrink-0">
                  <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700 text-center">
                    <div className="font-mono font-bold text-base text-[#1A2E30] dark:text-white">
                      {userPastOrders.length}
                    </div>
                    <div className="text-[10px] text-stone-500 uppercase font-semibold">Total Projects</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700 text-center">
                    <div className="font-mono font-bold text-base text-teal-600 dark:text-teal-400">
                      {userPastOrders.filter(o => o.status === 'In Progress').length}
                    </div>
                    <div className="text-[10px] text-stone-500 uppercase font-semibold">In Progress</div>
                  </div>
                  <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-800/80 border border-stone-200 dark:border-slate-700 text-center">
                    <div className="font-mono font-bold text-base text-emerald-600 dark:text-emerald-400">
                      {userPastOrders.filter(o => o.status === 'Ready').length}
                    </div>
                    <div className="text-[10px] text-stone-500 uppercase font-semibold">Delivered</div>
                  </div>
                </div>
              </div>

              {/* Guest Fallback with Quick Email Lookup */}
              {!user && !customGuestEmail && (
                <div className="p-4 sm:p-5 rounded-xl border border-dashed border-amber-300 dark:border-amber-700/50 bg-amber-50/50 dark:bg-amber-950/20 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h5 className="font-bold text-sm text-amber-900 dark:text-amber-200 flex items-center gap-2">
                        <UserCheck className="w-4 h-4 text-amber-600" />
                        <span>Sign In or Enter Your Email to Access Past Orders</span>
                      </h5>
                      <p className="text-xs text-amber-800/80 dark:text-amber-300/80 mt-1">
                        Connect with your Google account to automatically load past orders, or type the email you used when booking.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => signInWithGoogle()}
                      className="px-3.5 py-2 rounded-lg bg-[#2A8080] hover:bg-[#206363] text-white text-xs font-bold transition-all shrink-0 cursor-pointer"
                    >
                      Sign In with Google
                    </button>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="email"
                      placeholder="Or enter client email (e.g. t74270967@gmail.com)..."
                      value={customGuestEmail}
                      onChange={(e) => setCustomGuestEmail(e.target.value)}
                      className="flex-1 px-3 py-1.5 text-xs rounded-lg border border-amber-300 dark:border-amber-700/60 bg-white dark:bg-slate-900 text-[#1A2E30] dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setCustomGuestEmail('t74270967@gmail.com')}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-amber-400 dark:border-amber-600 bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200 font-semibold cursor-pointer"
                    >
                      Demo Account
                    </button>
                  </div>
                </div>
              )}

              {/* Financial Statement & PDF Download Toolbar */}
              {userPastOrders.length > 0 && (
                <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-br from-slate-900 via-[#132328] to-[#0E171E] text-white border border-[#2A8080]/30 shadow-md space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 uppercase tracking-wider">
                          Audited Statement
                        </span>
                        <span className="text-[10px] text-stone-300">
                          • Exact itemized statement
                        </span>
                      </div>
                      <h4 className="font-display font-bold text-base sm:text-lg text-white flex items-center gap-2">
                        <Receipt className="w-4 h-4 text-[#36D1DC]" />
                        <span>Financial Order Summary &amp; Statement</span>
                      </h4>
                      <p className="text-xs text-slate-300 max-w-xl">
                        Complete overview of all past projects linked to this profile with exact catalog totals.
                      </p>
                    </div>

                    {/* Primary PDF Download Action Button */}
                    <button
                      type="button"
                      onClick={handleDownloadAllOrdersPdf}
                      disabled={isGeneratingPdf || userPastOrders.length === 0}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#2A8080] to-[#1D6363] hover:from-[#36D1DC] hover:to-[#2A8080] hover:text-[#0D151C] text-white text-xs font-bold uppercase tracking-wider transition-all shadow-md cursor-pointer shrink-0 disabled:opacity-50"
                      title="Download comprehensive PDF statement"
                    >
                      <FileDown className="w-4 h-4" />
                      <span>{isGeneratingPdf ? 'Generating PDF...' : 'Download PDF Statement'}</span>
                    </button>
                  </div>

                  {/* 2-Column Financial Matrix */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-700/60 text-xs">
                    {/* Base Projects Subtotal */}
                    <div className="p-2.5 rounded-xl bg-white/5 border border-white/10">
                      <span className="text-[10px] uppercase font-semibold text-slate-400 block mb-0.5">
                        Projects Subtotal
                      </span>
                      <span className="font-mono font-bold text-sm sm:text-base text-white">
                        ₹{statementSummary.totalBasePrice.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      <span className="text-[10px] text-slate-400 block mt-0.5">
                        {userPastOrders.length} projects total
                      </span>
                    </div>

                    {/* Finalized Settled Total */}
                    <div className="p-2.5 rounded-xl bg-gradient-to-br from-[#C04020]/20 to-orange-950/30 border border-[#C04020]/40">
                      <span className="text-[10px] uppercase font-bold text-orange-300 block mb-0.5">
                        Final Total
                      </span>
                      <span className="font-mono font-black text-base sm:text-lg text-[#ff7849]">
                        ₹{statementSummary.grandFinalizedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      </span>
                      <span className="text-[10px] text-stone-300 block mt-0.5">
                        Exact itemized total
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* List of Past Projects with Step-by-Step Horizontal Progress Bar */}
              <div className="space-y-4">
                {userPastOrders.length === 0 ? (
                  <div className="p-8 text-center rounded-2xl border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-900/50 space-y-3">
                    <History className="w-10 h-10 text-stone-400 mx-auto" />
                    <h5 className="font-bold text-base text-[#1A2E30] dark:text-white">
                      No Past Orders Found
                    </h5>
                    <p className="text-xs text-stone-500 dark:text-slate-400 max-w-sm mx-auto">
                      No previous projects are linked to {effectiveEmail || 'this email address'}. Book a consultation or browse products to initiate post-production projects.
                    </p>
                  </div>
                ) : (
                  userPastOrders.map((order) => {
                    const fin = computeOrderFinancials(order);
                    return (
                      <div
                        key={order.orderId}
                        className="p-4 sm:p-5 rounded-2xl border border-[#E5DCD5] dark:border-slate-800 bg-white dark:bg-[#111827] shadow-xs hover:border-[#2A8080] dark:hover:border-[#2A8080] transition-all space-y-4"
                      >
                        {/* Project Header Row */}
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                          <div>
                            <div className="flex items-center gap-2 mb-1 flex-wrap">
                              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-[#2A8080] text-white">
                                {order.productCode}
                              </span>
                              <span className="text-xs font-semibold px-2 py-0.5 rounded bg-stone-100 dark:bg-slate-800 text-[#1A2E30] dark:text-white">
                                {order.category}
                              </span>
                              {order.isFlagshipPillar && (
                                <span className="text-[10px] font-bold text-amber-700 dark:text-amber-300 bg-amber-500/20 px-2 py-0.5 rounded-full uppercase">
                                  Core Flagship Pillar
                                </span>
                              )}
                              <span className="font-mono text-[10px] text-stone-500 dark:text-slate-400">
                                {order.orderId}
                              </span>
                            </div>
                            
                            <h4 className="font-display font-bold text-base sm:text-lg text-[#1A2E30] dark:text-white">
                              {order.productName}
                            </h4>
                            <p className="text-[11px] font-mono text-stone-500 dark:text-slate-400 mt-0.5">
                              Started: {order.startDate}
                            </p>
                          </div>

                          {/* Individual Order Financial Capsule */}
                          <div className="p-2.5 rounded-xl bg-stone-50 dark:bg-slate-800/60 border border-stone-200 dark:border-slate-700/80 flex flex-col sm:items-end gap-1">
                            <div className="flex items-baseline gap-1.5 flex-wrap">
                              <span className="text-[10px] text-stone-500 dark:text-slate-400 font-medium">
                                Total:
                              </span>
                              <span className="font-mono font-bold text-base text-[#C04020] dark:text-[#ff7849]">
                                ₹{fin.finalizedTotal.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Step-by-Step Horizontal Progress Bar: 'Received' -> 'Editing' -> 'Review' -> 'Delivered' */}
                        <div className="p-3.5 sm:p-4 rounded-xl bg-stone-50/70 dark:bg-slate-900/50 border border-stone-200/60 dark:border-slate-800">
                          <ProductionPipelineProgressBar
                            status={order.status}
                            stageIndex={order.currentStageIndex}
                            estimatedDeliveryDate={order.estimatedDeliveryDate}
                            deliveryTimeRemaining={order.deliveryTimeRemaining}
                          />
                        </div>

                        {/* Deliverables & Actions */}
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1 border-t border-stone-100 dark:border-slate-800/80 text-xs">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-stone-500 dark:text-slate-400 font-semibold text-[11px]">Includes:</span>
                            {order.deliverables.slice(0, 2).map((del, dIdx) => (
                              <span 
                                key={dIdx}
                                className="text-[10px] bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 px-2 py-0.5 rounded-full"
                              >
                                ✓ {del}
                              </span>
                            ))}
                          </div>

                          <div className="flex items-center gap-2 ml-auto sm:ml-0 flex-wrap">
                            {/* Single Order PDF Receipt Download */}
                            <button
                              type="button"
                              onClick={(e) => handleDownloadSingleOrderPdf(order, e)}
                              className="px-2.5 py-1.5 rounded-lg border border-teal-500/30 bg-teal-50/50 dark:bg-teal-950/30 text-[11px] font-semibold text-teal-700 dark:text-[#36D1DC] hover:bg-teal-100 dark:hover:bg-teal-900/50 transition-colors cursor-pointer inline-flex items-center gap-1"
                              title="Download individual PDF receipt for this order"
                            >
                              <FileText className="w-3 h-3" />
                              <span>PDF Receipt</span>
                            </button>

                            <button
                              type="button"
                              onClick={(e) => handleCopy(order.orderId, e)}
                              className="px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-800 text-[11px] font-mono font-semibold text-stone-600 dark:text-slate-300 hover:text-[#1A2E30] dark:hover:text-white cursor-pointer inline-flex items-center gap-1"
                            >
                              {copiedId === order.orderId ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-500" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy ID</span>
                                </>
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                if (onNavigatePillar && order.isFlagshipPillar) {
                                  onNavigatePillar(order.productCode);
                                } else if (onNavigateProducts) {
                                  onNavigateProducts();
                                }
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#2A8080] text-white text-[11px] font-bold uppercase tracking-wider hover:bg-[#206363] transition-colors cursor-pointer inline-flex items-center gap-1"
                            >
                              <Package className="w-3 h-3" />
                              <span>View in Catalog</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                onClose();
                                onOpenBooking();
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#C04020] text-white text-[11px] font-bold uppercase tracking-wider hover:bg-[#9e3217] transition-colors cursor-pointer inline-flex items-center gap-1"
                            >
                              <Send className="w-3 h-3" />
                              <span>Revision</span>
                            </button>
                          </div>
                        </div>

                      </div>
                    );
                  })
                )}
              </div>

            </div>
          )}

          {/* ==================================================================== */}
          {/* TAB 2: SINGLE PRODUCT CODE TRACKING SEARCH                           */}
          {/* ==================================================================== */}
          {activeTab === 'tracking' && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-6">
              <OrderTracking
                initialCode={trackingCodeInput}
                onNavigatePillar={onNavigatePillar}
                onNavigateProducts={onNavigateProducts}
                onOpenBooking={onOpenBooking}
                onCloseParentModal={onClose}
              />
            </div>
          )}

          {/* ==================================================================== */}
          {/* TAB 3: MY INQUIRIES (FIRESTORE PERSISTED WITH HORIZONTAL PROGRESS BAR) */}
          {/* ==================================================================== */}
          {activeTab === 'inquiries' && (
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
              {inquiries.length === 0 ? (
                <div className="text-center py-12 px-4 rounded-xl border border-dashed border-[#E5DCD5] dark:border-slate-800 bg-stone-50/50 dark:bg-slate-900/30">
                  <FolderSync className="w-12 h-12 text-stone-400 mx-auto mb-3" />
                  <h4 className="font-display text-lg font-bold text-[#1A2E30] dark:text-white mb-1">
                    No Consultation Inquiries Yet
                  </h4>
                  <p className="text-xs text-[#536060] dark:text-slate-400 max-w-sm mx-auto mb-6 leading-relaxed">
                    Submit a project brief using our consultation form. Every inquiry will be securely saved to your account in Firestore and reviewed by Debangsu Chakraborty.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenBooking();
                    }}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-xs font-bold uppercase tracking-wider text-white bg-[#C04020] hover:bg-[#9e3217] transition-all shadow-xs hover:shadow cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Start New Project Brief</span>
                  </button>
                </div>
              ) : (
                inquiries.map((inq) => {
                  const estDelivery = calculateInquiryDeliveryDate(inq.status);
                  const stageIdx = (inq.status === 'accepted' || inq.status === 'ready') ? 4 : (inq.status === 'in_review' || inq.status === 'in progress') ? 2 : 0;
                  
                  return (
                    <div
                      key={inq.id}
                      className="p-4 sm:p-5 rounded-2xl border border-[#E5DCD5] dark:border-slate-800 bg-white dark:bg-[#111827] shadow-xs hover:border-[#2A8080] dark:hover:border-[#2A8080] transition-colors space-y-4"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-widest text-[#2A8080] block mb-0.5">
                            {inq.serviceCategory}
                          </span>
                          <h4 className="font-display font-bold text-base text-[#1A2E30] dark:text-white">
                            {inq.serviceTitle}
                          </h4>
                        </div>
                        <span className="text-[10px] font-mono text-stone-500">
                          Firestore Verified
                        </span>
                      </div>

                      <p className="text-xs text-[#536060] dark:text-slate-300 leading-relaxed bg-stone-50 dark:bg-slate-900/60 p-3 rounded-lg border border-[#E5DCD5]/60 dark:border-slate-800">
                        {inq.details}
                      </p>

                      {/* Step-by-Step Horizontal Production Pipeline Progress Bar ('Received' -> 'Editing' -> 'Review' -> 'Delivered') */}
                      <div className="p-3.5 rounded-xl bg-stone-50/70 dark:bg-slate-900/50 border border-stone-200/60 dark:border-slate-800">
                        <ProductionPipelineProgressBar
                          status={inq.status || 'pending'}
                          stageIndex={stageIdx}
                          estimatedDeliveryDate={estDelivery.date}
                          deliveryTimeRemaining={estDelivery.days}
                        />
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 text-xs text-[#536060] dark:text-slate-400 border-t border-stone-100 dark:border-slate-800/80">
                        <div className="flex items-center gap-4 text-[11px]">
                          {inq.budget && (
                            <span>Budget: <strong className="text-[#1A2E30] dark:text-white font-semibold">{inq.budget}</strong></span>
                          )}
                          {inq.timeline && (
                            <span>Timeline: <strong className="text-[#1A2E30] dark:text-white font-semibold capitalize">{inq.timeline}</strong></span>
                          )}
                        </div>

                        <div className="flex items-center gap-3 ml-auto">
                          <button
                            type="button"
                            onClick={(e) => handleDownloadInquiryQuote(inq, e)}
                            disabled={isGeneratingPdf}
                            className="px-2.5 py-1 rounded-md border border-teal-500/35 bg-teal-50/70 dark:bg-teal-950/40 text-[11px] font-bold text-[#2A8080] dark:text-[#36D1DC] hover:bg-teal-100/70 dark:hover:bg-teal-900/50 transition-colors inline-flex items-center gap-1.5 cursor-pointer shadow-2xs"
                            title="Download official PDF Quote summary for this inquiry"
                          >
                            <FileDown className="w-3.5 h-3.5 text-[#2A8080] dark:text-[#36D1DC]" />
                            <span>Download PDF Quote</span>
                          </button>

                          {inq.id && (
                            <button
                              type="button"
                              onClick={(e) => handleCopy(inq.id!, e)}
                              className="inline-flex items-center gap-1.5 font-mono text-[11px] text-stone-500 hover:text-[#2A8080] transition-colors cursor-pointer"
                              title="Copy document reference ID"
                            >
                              {copiedId === inq.id ? (
                                <>
                                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                                  <span className="text-emerald-400">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3.5 h-3.5" />
                                  <span>ID: {inq.id.slice(0, 10)}...</span>
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* Footer */}
          <div className="p-4 border-t border-[#E5DCD5] dark:border-slate-800 bg-stone-50 dark:bg-slate-900/50 flex items-center justify-between text-xs shrink-0">
            <span className="text-[#536060] dark:text-slate-400 text-[11px] hidden sm:inline">
              Direct Studio Contact: Inquiries reviewed by Debangsu Chakraborty.
            </span>
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenBooking();
                }}
                className="px-4 py-2 text-xs font-bold uppercase tracking-wider text-white bg-[#2A8080] hover:bg-[#1f6161] rounded-lg transition-colors cursor-pointer"
              >
                Submit New Project Brief
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    )}
  </AnimatePresence>
);
};

