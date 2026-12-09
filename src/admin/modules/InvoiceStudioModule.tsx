import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { jsPDF } from 'jspdf';
import {
  Receipt,
  Wifi,
  WifiOff,
  RefreshCw,
  Plus,
  Trash2,
  Printer,
  Download,
  Save,
  Eye,
  History,
  FilePlus2,
  Search,
  UserCheck,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  SlidersHorizontal,
  ArrowLeft,
  CreditCard,
  CloudUpload,
  Star,
  X,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import {
  calculateProductLinePricing,
  formatNoCommaRupees,
  formatSignedRoundOff,
  fromPaise,
  getProductPricingRule,
  halfUpRupeesFromPaise,
  isServiceFeeProduct,
  resolveMandatoryServiceFeeProduct,
  stripCatalogCodePrefix,
  toPaise,
  type ServiceFeeSource,
} from '../../data/productsData';
import type { PricingRule } from '../../types/product';

interface Props {
  canManage: boolean;
  employeeName: string;
}

interface CatalogProduct {
  id: string;
  code: string;
  sku: string;
  name: string;
  bio?: string;
  cost: number;
  sale: number;
  disc: number | null;
  isService: boolean;
  status: string;
  categoryId?: string;
  categoryName: string;
  categorySlug?: string;
  pricingRule?: PricingRule;
  priceNotSet?: boolean;
  specialRule?: string;
}

interface CrmCustomer {
  id: string;
  customer_code: string;
  full_name: string;
  email: string;
  phone: string;
  segment: string;
  total_orders: number;
  total_spent: number;
}

interface BillLineItem {
  code: string;
  name: string;
  qty: number;
  cost: number;
  disc: number | null;
  discAmt: number;
  sale: number;
  isCustom?: boolean;
  unitLabel?: string;
  itemRef?: string;
  rentalFrom?: string;
  rentalTo?: string;
  depositAmount?: number;
  customSalePrice?: number;
  pricingRule?: PricingRule;
  imageCount?: number;
  units?: number;
  clipLengths?: number[];
  totalSeconds?: number;
  isDoubled?: boolean;
  configNote?: string;
}

interface CalcSummary {
  grossSubtotal: number;
  catalogDiscount: number;
  netSubtotal: number;
  serviceFee: number;
  serviceFeeCode: string;
  roundOff: number;
  subtotal: number;
  extra: number;
  base: number;
  gst: number;
  redeem: number;
  pointDiscount: number;
  total: number;
  earned: number;
  bal: number;
}

interface PreviewInvoiceModel {
  id?: string;
  clientOfflineId?: string;
  invoiceNumber: string;
  invoiceDate: string;
  clientName: string;
  clientPhone: string;
  clientEmail: string;
  customerId?: string;
  items: BillLineItem[];
  gstRate: number;
  paymentMethod: string;
  paymentStatus: 'Paid' | 'Partially Paid' | 'Unpaid';
  amountPaid: number;
  balanceDue: number;
  notes: string;
  calc: CalcSummary;
  isOfflinePending?: boolean;
  syncedFromOffline?: boolean;
  syncError?: string;
}

const OFFLINE_CACHE_KEY = 'novo_studio_offline_cache_v1';
const OFFLINE_QUEUE_KEY = 'novo_studio_offline_queue_v1';
const USUAL_CUSTOM_ITEMS_KEY = 'novo_studio_usual_custom_items_v1';
const MAX_USUAL_CUSTOM_ITEMS = 50;

const CUSTOM_UNIT_PRESETS = ['Piece', 'Day', 'Hour', 'Week', 'Month', 'Set', 'Pack', 'GB', 'Event'] as const;
const CUSTOM_UNIT_TYPED_OPTION = 'Custom (typed)';

interface UsualCustomItem {
  name: string;
  unitLabel: string;
  rate: number;
  cost?: number;
  uses: number;
  pinned?: boolean;
}

function sortUsualCustomItems(list: UsualCustomItem[]): UsualCustomItem[] {
  return [...list].sort((a, b) => {
    const pinDiff = Number(Boolean(b.pinned)) - Number(Boolean(a.pinned));
    if (pinDiff !== 0) return pinDiff;
    const usesDiff = (b.uses || 0) - (a.uses || 0);
    if (usesDiff !== 0) return usesDiff;
    return a.name.localeCompare(b.name);
  });
}

function loadUsualCustomItems(): UsualCustomItem[] {
  try {
    const raw = localStorage.getItem(USUAL_CUSTOM_ITEMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid: UsualCustomItem[] = [];
    for (const entry of parsed) {
      if (!entry || typeof entry !== 'object') continue;
      const name = typeof entry.name === 'string' ? entry.name.trim().slice(0, 120) : '';
      const unitLabel = typeof entry.unitLabel === 'string' ? entry.unitLabel.trim().slice(0, 30) : '';
      const rate = Number(entry.rate);
      if (!name || !unitLabel || !Number.isFinite(rate) || rate <= 0 || rate > 10_000_000) continue;
      const rawCost = entry.cost !== undefined && entry.cost !== null ? Number(entry.cost) : NaN;
      const cost = Number.isFinite(rawCost) && rawCost >= rate && rawCost <= 10_000_000 ? round2(rawCost) : undefined;
      const uses = Number.isFinite(Number(entry.uses)) && Number(entry.uses) >= 1 ? Math.floor(Number(entry.uses)) : 1;
      valid.push({
        name,
        unitLabel,
        rate: round2(rate),
        ...(cost !== undefined ? { cost } : {}),
        uses,
        pinned: Boolean(entry.pinned),
      });
    }
    return sortUsualCustomItems(valid).slice(0, MAX_USUAL_CUSTOM_ITEMS);
  } catch {
    return [];
  }
}

function saveUsualCustomItems(list: UsualCustomItem[]): void {
  try {
    localStorage.setItem(
      USUAL_CUSTOM_ITEMS_KEY,
      JSON.stringify(sortUsualCustomItems(list).slice(0, MAX_USUAL_CUSTOM_ITEMS))
    );
  } catch {
    // ignore storage quota or disabled localStorage
  }
}

const DEFAULT_STUDIO_SETTINGS: Record<string, string> = {
  billing_brand_name: 'NOVO PRODUCTIONS',
  billing_brand_tagline: 'Video Editing & Creative Services',
  billing_brand_phone: '+91 8987639441 | +91 89867 29644',
  billing_brand_email: 'novoproduction.support@gmail.com',
  billing_brand_address: 'K2 - 53, Road No. 6, Telco Colony, Jamshedpur, Jharkhand 831004, India',
  billing_gstin: '',
  billing_footer_note: 'Thank you for choosing Novo Productions!',
  billing_default_gst: '0',
  billing_invoice_prefix: 'NP',
};

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function fmtInr(n: number): string {
  return (
    '₹' +
    Number(n || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function getLineSalePaise(item: BillLineItem): number {
  const unitSalePaise = toPaise(item.sale);
  if (item.isCustom) {
    const qty = Math.max(0.01, Math.round((Number(item.qty) || 0) * 1000) / 1000);
    return Math.round(unitSalePaise * qty);
  }
  const qty = Math.max(1, Math.floor(Number(item.qty) || 1));
  return unitSalePaise * qty;
}

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function formatShortDisplayDate(isoDate?: string): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return isoDate || '';
  const [y, m, d] = isoDate.split('-').map(Number);
  const monthName = MONTHS_SHORT[m - 1];
  if (!monthName) return isoDate;
  return `${String(d).padStart(2, '0')} ${monthName} ${y}`;
}

function countInclusiveRentalDays(fromDate: string, toDate: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fromDate) || !/^\d{4}-\d{2}-\d{2}$/.test(toDate)) return null;
  const [fy, fm, fd] = fromDate.split('-').map(Number);
  const [ty, tm, td] = toDate.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  if (toUtc < fromUtc) return null;
  return Math.round((toUtc - fromUtc) / 86400000) + 1;
}

function getCustomRateLineText(item: BillLineItem): string {
  const lineRupees = fromPaise(getLineSalePaise(item));
  return `${item.qty} ${item.unitLabel || 'Unit'} x Rs ${Number(item.sale || 0).toFixed(2)} = Rs ${lineRupees.toFixed(2)}`;
}

function getCustomDetailSubLines(item: BillLineItem): string[] {
  const lines: string[] = [];
  if (item.itemRef) lines.push(`ID: ${item.itemRef}`);
  if (item.rentalFrom && item.rentalTo) {
    lines.push(`Rental: ${formatShortDisplayDate(item.rentalFrom)} to ${formatShortDisplayDate(item.rentalTo)}`);
  } else if (item.rentalFrom) {
    lines.push(`Rental from: ${formatShortDisplayDate(item.rentalFrom)}`);
  } else if (item.rentalTo) {
    lines.push(`Return by: ${formatShortDisplayDate(item.rentalTo)}`);
  }
  if (typeof item.depositAmount === 'number' && item.depositAmount > 0) {
    const depFmt = Number.isInteger(item.depositAmount)
      ? String(item.depositAmount)
      : item.depositAmount.toFixed(2);
    lines.push(`Refundable deposit: Rs ${depFmt} (not included in total)`);
  }
  return lines;
}

function normalizeCustomerKey(phone: string, email: string): string {
  return (phone.trim() || email.trim()).toLowerCase();
}

function computeNextOfflineNumber(prefix: string, recentInvoices: any[], offlineQueue: PreviewInvoiceModel[]): string {
  const dateCompact = todayIso().replaceAll('-', '');
  const seq = recentInvoices.length + offlineQueue.length + 1;
  return `${prefix}-${dateCompact}-${String(seq).padStart(3, '0')}`;
}

export function InvoiceStudioModule({ canManage, employeeName }: Props) {
  // Connection & Sync State
  const [browserOnline, setBrowserOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [simulateOffline, setSimulateOffline] = useState(false);
  const [networkDegraded, setNetworkDegraded] = useState(false);
  const isOfflineMode = !browserOnline || simulateOffline || networkDegraded;

  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [errorBanner, setErrorBanner] = useState('');
  const [successBanner, setSuccessBanner] = useState('');

  // Central DB Catalog, Customers & Branding Settings
  const [products, setProducts] = useState<CatalogProduct[]>([]);
  const [serviceFeeProduct, setServiceFeeProduct] = useState<ServiceFeeSource | null>(null);
  const [customers, setCustomers] = useState<CrmCustomer[]>([]);
  const [studioSettings, setStudioSettings] = useState<Record<string, string>>(DEFAULT_STUDIO_SETTINGS);
  const [showBrandingEditor, setShowBrandingEditor] = useState(false);
  const [brandingDraft, setBrandingDraft] = useState<Record<string, string>>(DEFAULT_STUDIO_SETTINGS);

  // Invoices History & Offline Queue
  const [dbInvoices, setDbInvoices] = useState<any[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<PreviewInvoiceModel[]>(() => {
    try {
      const raw = localStorage.getItem(OFFLINE_QUEUE_KEY);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  // View State: 'editor' | 'preview' | 'history'
  const [viewMode, setViewMode] = useState<'editor' | 'preview'>('editor');
  const [showHistory, setShowHistory] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyStatusFilter, setHistoryStatusFilter] = useState('all');
  const [confirmReset, setConfirmReset] = useState(false);

  // Follow-up collection state on History / Preview
  const [collectTarget, setCollectTarget] = useState<any | null>(null);
  const [collectAmount, setCollectAmount] = useState('');
  const [collectMethod, setCollectMethod] = useState('UPI');

  // Section 1: Invoice & Customer
  const [invoiceNumber, setInvoiceNumber] = useState('');
  const [invoiceDate, setInvoiceDate] = useState(todayIso());
  const [selectedCustomerId, setSelectedCustomerId] = useState('');
  const [customerSearchQuery, setCustomerSearchQuery] = useState('');
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');

  // Section 2: Product Entry & Custom Item Entry
  const [entryMode, setEntryMode] = useState<'catalogue' | 'custom'>('catalogue');
  const [productQuery, setProductQuery] = useState('');
  const [qtyInput, setQtyInput] = useState<string>('1');
  const [customPriceInput, setCustomPriceInput] = useState<string>('');
  const [imageCountInput, setImageCountInput] = useState<string>('4');
  const [clipLengthInputs, setClipLengthInputs] = useState<string[]>(['60']);
  const [entryFeedback, setEntryFeedback] = useState('Select or enter a product code. Details load automatically.');

  const [customItemName, setCustomItemName] = useState('');
  const [customUnitSelect, setCustomUnitSelect] = useState<string>('Piece');
  const [customUnitLabel, setCustomUnitLabel] = useState('Piece');
  const [customQtyInput, setCustomQtyInput] = useState('1');
  const [customRateInput, setCustomRateInput] = useState('');
  const [customCostInput, setCustomCostInput] = useState('');
  const [customNoteInput, setCustomNoteInput] = useState('');
  const [customItemRefInput, setCustomItemRefInput] = useState('');
  const [customRentalFrom, setCustomRentalFrom] = useState('');
  const [customRentalTo, setCustomRentalTo] = useState('');
  const [customDepositInput, setCustomDepositInput] = useState('');
  const [customFieldErrors, setCustomFieldErrors] = useState<Record<string, string>>({});
  const [usualCustomItems, setUsualCustomItems] = useState<UsualCustomItem[]>(() => loadUsualCustomItems());
  const [showCustomNameSuggestions, setShowCustomNameSuggestions] = useState(false);

  // Section 3: Line Items
  const [items, setItems] = useState<BillLineItem[]>([]);

  // Section 4: Payment & Novo Points
  const [paymentMethod, setPaymentMethod] = useState<string>('UPI');
  const [paymentStatus, setPaymentStatus] = useState<'Paid' | 'Partially Paid' | 'Unpaid'>('Paid');
  const [amountPaidInput, setAmountPaidInput] = useState<string>('0');
  const [amountPaidEdited, setAmountPaidEdited] = useState(false);
  const [dbPointsBalance, setDbPointsBalance] = useState<number>(0);
  const [pointsLookupLoading, setPointsLookupLoading] = useState(false);

  // Section 5: Notes & Preview Snapshot
  const [notes, setNotes] = useState('');
  const [previewInvoice, setPreviewInvoice] = useState<PreviewInvoiceModel | null>(null);

  // Persist offline queue in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(offlineQueue));
    } catch {
      // ignore quota edge cases
    }
  }, [offlineQueue]);

  // Listen to browser online / offline events
  useEffect(() => {
    const onOnline = () => {
      setBrowserOnline(true);
      setNetworkDegraded(false);
    };
    const onOffline = () => {
      setBrowserOnline(false);
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  // Bootstrap from Server or Fallback to Offline Cache
  const loadBootstrap = useCallback(async () => {
    setLoading(true);
    setErrorBanner('');
    try {
      const data = await adminApi.getBillingBootstrap();
      const loadedProducts = data.products || [];
      const resolvedFeeSource =
        data.serviceFeeProduct ||
        loadedProducts.find((p: CatalogProduct) => isServiceFeeProduct({ categoryId: p.categoryId })) ||
        null;
      setProducts(loadedProducts);
      setServiceFeeProduct(resolvedFeeSource);
      setCustomers(data.customers || []);
      setDbInvoices(data.recentInvoices || []);
      const mergedSettings = { ...DEFAULT_STUDIO_SETTINGS, ...(data.studioSettings || {}) };
      setStudioSettings(mergedSettings);
      setBrandingDraft(mergedSettings);
      setInvoiceNumber((prev) => prev || data.nextInvoiceNumber);
      setNetworkDegraded(false);

      // Update offline snapshot cache
      try {
        localStorage.setItem(
          OFFLINE_CACHE_KEY,
          JSON.stringify({
            savedAt: Date.now(),
            products: loadedProducts,
            serviceFeeProduct: resolvedFeeSource,
            customers: data.customers || [],
            studioSettings: mergedSettings,
            recentInvoices: data.recentInvoices || [],
          })
        );
      } catch {
        // ignore storage limits
      }
    } catch (err) {
      setNetworkDegraded(true);
      try {
        const cachedRaw = localStorage.getItem(OFFLINE_CACHE_KEY);
        if (cachedRaw) {
          const cached = JSON.parse(cachedRaw);
          const cachedProducts = cached.products || [];
          setProducts(cachedProducts);
          setServiceFeeProduct(
            cached.serviceFeeProduct ||
              cachedProducts.find((p: CatalogProduct) => isServiceFeeProduct({ categoryId: p.categoryId })) ||
              null
          );
          setCustomers(cached.customers || []);
          setDbInvoices(cached.recentInvoices || []);
          const merged = { ...DEFAULT_STUDIO_SETTINGS, ...(cached.studioSettings || {}) };
          setStudioSettings(merged);
          setBrandingDraft(merged);
          setInvoiceNumber((prev) =>
            prev || computeNextOfflineNumber(merged.billing_invoice_prefix || 'NP', cached.recentInvoices || [], offlineQueue)
          );
          setErrorBanner('Backend unreachable — running from encrypted offline Studio cache. New bills will queue locally.');
        } else {
          setErrorBanner(err instanceof Error ? err.message : 'Unable to reach billing server.');
        }
      } catch {
        setErrorBanner(err instanceof Error ? err.message : 'Unable to load Novo Invoice Studio.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBootstrap();
  }, [loadBootstrap]);

  // Sync offline queue automatically when returning online
  const handleSyncOfflineQueue = useCallback(
    async (silent = false) => {
      const syncable = offlineQueue.filter((q) => q.clientOfflineId);
      if (syncable.length === 0) return;
      if (isOfflineMode && !silent) {
        setErrorBanner('Cannot sync while offline mode is active. Reconnect first.');
        return;
      }

      setSyncing(true);
      if (!silent) setErrorBanner('');
      try {
        const payload = syncable.map((inv) => ({
          clientOfflineId: inv.clientOfflineId,
          invoiceNumber: inv.invoiceNumber,
          invoiceDate: inv.invoiceDate,
          customerId: inv.customerId || undefined,
          clientName: inv.clientName,
          clientPhone: inv.clientPhone,
          clientEmail: inv.clientEmail,
          items: inv.items.map((it) =>
            it.isCustom
              ? {
                  isCustom: true,
                  name: it.name,
                  unitLabel: it.unitLabel || 'Piece',
                  qty: it.qty,
                  sale: it.sale,
                  ...(it.cost !== undefined && it.cost > it.sale ? { cost: it.cost } : {}),
                  ...(it.configNote ? { configNote: it.configNote } : {}),
                  ...(it.itemRef ? { itemRef: it.itemRef } : {}),
                  ...(it.rentalFrom ? { rentalFrom: it.rentalFrom } : {}),
                  ...(it.rentalTo ? { rentalTo: it.rentalTo } : {}),
                  ...(it.depositAmount !== undefined && it.depositAmount > 0 ? { depositAmount: it.depositAmount } : {}),
                }
              : {
                  code: it.code,
                  qty: it.qty,
                  customSalePrice: it.customSalePrice,
                  ...(it.imageCount !== undefined ? { imageCount: it.imageCount } : {}),
                  ...(it.clipLengths !== undefined ? { clipLengths: it.clipLengths } : {}),
                }
          ),
          extraDiscount: inv.calc.extra,
          gstRate: inv.gstRate,
          pointsToRedeem: inv.calc.redeem,
          paymentMethod: inv.paymentMethod,
          paymentStatus: inv.paymentStatus,
          amountPaid: inv.amountPaid,
          notes: inv.notes,
        }));

        const res = await adminApi.syncOfflineBillingInvoices(payload);
        const resultMap = new Map(res.results.map((r) => [r.clientOfflineId, r]));

        let syncedCount = 0;
        let failedCount = 0;
        const nextQueue: PreviewInvoiceModel[] = [];

        for (const item of offlineQueue) {
          const outcome = item.clientOfflineId ? resultMap.get(item.clientOfflineId) : undefined;
          if (!outcome) {
            nextQueue.push(item);
          } else if (outcome.status === 'synced' || outcome.status === 'already_synced') {
            syncedCount += 1;
          } else {
            failedCount += 1;
            nextQueue.push({ ...item, syncError: outcome.error || 'Sync rejected by server' });
          }
        }

        setOfflineQueue(nextQueue);
        await loadBootstrap();
        if (res.nextInvoiceNumber && items.length === 0) {
          setInvoiceNumber(res.nextInvoiceNumber);
        }

        if (syncedCount > 0 || failedCount > 0) {
          setSuccessBanner(
            `Offline Sync complete: ${syncedCount} invoice(s) synced to central DB${failedCount > 0 ? `, ${failedCount} need review` : ''}.`
          );
          setTimeout(() => setSuccessBanner(''), 5000);
        }
      } catch (err) {
        if (!silent) {
          setErrorBanner(err instanceof Error ? err.message : 'Offline synchronization failed.');
        }
      } finally {
        setSyncing(false);
      }
    },
    [offlineQueue, isOfflineMode, loadBootstrap, items.length]
  );

  useEffect(() => {
    if (!isOfflineMode && offlineQueue.length > 0 && !syncing) {
      const t = window.setTimeout(() => {
        void handleSyncOfflineQueue(true);
      }, 800);
      return () => window.clearTimeout(t);
    }
  }, [isOfflineMode, offlineQueue.length]);

  // Customer Novo Points Lookup when phone / email / customerId changes
  const customerKey = normalizeCustomerKey(clientPhone, clientEmail);

  useEffect(() => {
    if (!selectedCustomerId && !customerKey) {
      setDbPointsBalance(0);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (isOfflineMode) return;
      setPointsLookupLoading(true);
      try {
        const res = await adminApi.lookupBillingCustomer({
          customerId: selectedCustomerId || undefined,
          phone: clientPhone.trim() || undefined,
          email: clientEmail.trim() || undefined,
        });
        if (!cancelled) {
          setDbPointsBalance(res.availablePoints || 0);
        }
      } catch {
        // fallback cleanly on offline / transient failure
      } finally {
        if (!cancelled) setPointsLookupLoading(false);
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [selectedCustomerId, clientPhone, clientEmail, customerKey, isOfflineMode]);

  // Adjust available points for offline queued invoices not yet synced
  const offlinePendingPointsDelta = useMemo(() => {
    if (!customerKey && !selectedCustomerId) return 0;
    return offlineQueue.reduce((sum, q) => {
      const qKey = normalizeCustomerKey(q.clientPhone, q.clientEmail);
      const matchesCustomer =
        (selectedCustomerId && q.customerId === selectedCustomerId) || (customerKey && qKey === customerKey);
      if (!matchesCustomer) return sum;
      return sum + (q.calc?.earned || 0) - (q.calc?.redeem || 0);
    }, 0);
  }, [offlineQueue, customerKey, selectedCustomerId]);

  const effectivePointsBalance = Math.max(0, dbPointsBalance + offlinePendingPointsDelta);

  const resolvedFee = useMemo(
    () =>
      resolveMandatoryServiceFeeProduct(
        serviceFeeProduct ||
          products.find((p) => isServiceFeeProduct({ categoryId: p.categoryId })) ||
          null
      ),
    [serviceFeeProduct, products]
  );

  // Live financial calculation matching Storefront Billing System
  const calc = useMemo<CalcSummary>(() => {
    if (items.length === 0) {
      return {
        grossSubtotal: 0,
        catalogDiscount: 0,
        netSubtotal: 0,
        serviceFee: 0,
        serviceFeeCode: resolvedFee.code,
        roundOff: 0,
        subtotal: 0,
        extra: 0,
        base: 0,
        gst: 0,
        redeem: 0,
        pointDiscount: 0,
        total: 0,
        earned: 0,
        bal: effectivePointsBalance,
      };
    }

    let grossPaise = 0;
    let salePaise = 0;
    for (const item of items) {
      const unitSalePaise = toPaise(item.sale);
      const unitGrossPaise = item.cost > 0 ? Math.max(toPaise(item.cost), unitSalePaise) : unitSalePaise;
      if (item.isCustom) {
        const qty = Math.max(0.01, Math.round((Number(item.qty) || 0) * 1000) / 1000);
        grossPaise += Math.round(unitGrossPaise * qty);
        salePaise += Math.round(unitSalePaise * qty);
      } else {
        const qty = Math.max(1, Math.floor(Number(item.qty) || 1));
        grossPaise += unitGrossPaise * qty;
        salePaise += unitSalePaise * qty;
      }
    }

    const discountPaise = Math.max(0, grossPaise - salePaise);
    const netPaise = Math.max(0, grossPaise - discountPaise);
    const serviceFeePaise = resolvedFee.sale > 0 ? toPaise(resolvedFee.sale) : 0;
    const unroundedTotalPaise = netPaise + serviceFeePaise;
    const finalTotalPaise = halfUpRupeesFromPaise(unroundedTotalPaise);
    const roundOffPaise = finalTotalPaise - unroundedTotalPaise;

    const grossSubtotal = fromPaise(grossPaise);
    const catalogDiscount = fromPaise(discountPaise);
    const netSubtotal = fromPaise(netPaise);
    const serviceFee = fromPaise(serviceFeePaise);
    const roundOff = fromPaise(roundOffPaise);
    const total = fromPaise(finalTotalPaise);
    const earned = Math.floor(Math.floor(total) / 10);

    return {
      grossSubtotal,
      catalogDiscount,
      netSubtotal,
      serviceFee,
      serviceFeeCode: resolvedFee.code,
      roundOff,
      subtotal: netSubtotal,
      extra: 0,
      base: netSubtotal,
      gst: 0,
      redeem: 0,
      pointDiscount: 0,
      total,
      earned,
      bal: effectivePointsBalance,
    };
  }, [items, resolvedFee, effectivePointsBalance]);

  // Keep Amount Paid aligned cleanly unless custom edited in Partially Paid mode
  useEffect(() => {
    if (paymentStatus === 'Paid' && !amountPaidEdited) {
      setAmountPaidInput(calc.total.toFixed(2));
    } else if (paymentStatus === 'Unpaid' && !amountPaidEdited) {
      setAmountPaidInput('0');
    }
  }, [calc.total, paymentStatus, amountPaidEdited]);

  const parsedAmountPaid = round2(Math.min(calc.total, Math.max(0, Number(amountPaidInput) || 0)));
  const balanceDue = round2(Math.max(0, calc.total - parsedAmountPaid));

  const billableProducts = useMemo(
    () => products.filter((p) => !isServiceFeeProduct({ categoryId: p.categoryId })),
    [products]
  );

  // Matched product from Section 2 input (supports both SV8CV1E2 and NPB-SV8CV1E2)
  const matchedProduct = useMemo(() => {
    const clean = productQuery.trim().toUpperCase();
    if (!clean) return undefined;
    const stripped = stripCatalogCodePrefix(clean);
    return (
      products.find((p) => stripCatalogCodePrefix(p.code) === stripped) ||
      products.find((p) => p.sku.toUpperCase() === clean) ||
      products.find((p) => `${p.code} — ${p.name}`.toUpperCase() === clean)
    );
  }, [productQuery, products]);

  const filteredProductSuggestions = useMemo(() => {
    const q = productQuery.trim().toLowerCase();
    if (!q) return billableProducts.slice(0, 12);
    const qStripped = stripCatalogCodePrefix(q).toLowerCase();
    return billableProducts
      .filter(
        (p) =>
          p.code.toLowerCase().includes(qStripped) ||
          p.sku.toLowerCase().includes(q) ||
          p.name.toLowerCase().includes(q)
      )
      .slice(0, 15);
  }, [productQuery, billableProducts]);

  const filteredCustomerMatches = useMemo(() => {
    const q = customerSearchQuery.trim().toLowerCase();
    if (!q) return customers.slice(0, 8);
    return customers
      .filter(
        (c) =>
          c.full_name.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.customer_code.toLowerCase().includes(q)
      )
      .slice(0, 10);
  }, [customerSearchQuery, customers]);

  const handleSelectCustomer = (c: CrmCustomer) => {
    setSelectedCustomerId(c.id);
    setClientName(c.full_name);
    setClientPhone(c.phone || '');
    setClientEmail(c.email.endsWith('@billing.novoproduction.local') ? '' : c.email || '');
    setCustomerSearchQuery('');
    setErrorBanner('');
  };

  const handleClearCustomerSelection = () => {
    setSelectedCustomerId('');
    setClientName('');
    setClientPhone('');
    setClientEmail('');
    setDbPointsBalance(0);
  };

  const matchedProductRule: PricingRule = matchedProduct
    ? matchedProduct.pricingRule ||
      getProductPricingRule(matchedProduct.code, matchedProduct.cost, matchedProduct.sale)
    : 'fixed';

  const matchedIsPriceNotSet = Boolean(
    matchedProduct &&
      (matchedProduct.priceNotSet || matchedProductRule === 'price_not_set')
  );

  const matchedIsPriceMissing = Boolean(
    matchedProduct &&
      !matchedIsPriceNotSet &&
      (Number(matchedProduct.cost || 0) <= 0 ||
        (matchedProductRule !== 'photo_per_4' && Number(matchedProduct.sale || 0) <= 0))
  );

  const parsedImageCountRaw = Number(imageCountInput);
  const isImageCountValid =
    Number.isFinite(parsedImageCountRaw) &&
    Number.isInteger(parsedImageCountRaw) &&
    parsedImageCountRaw >= 1 &&
    parsedImageCountRaw <= 10000;

  const parsedClipsRaw = clipLengthInputs.map((v) => Number(v));
  const areClipsValid =
    parsedClipsRaw.length > 0 &&
    parsedClipsRaw.every((n) => Number.isFinite(n) && n > 0 && n <= 86400);

  const matchedLivePreview = useMemo(() => {
    if (!matchedProduct) return null;
    const safeQty = Number.isInteger(Number(qtyInput)) && Number(qtyInput) >= 1 ? Number(qtyInput) : 1;
    const customPrice = Number(customPriceInput);
    const config =
      matchedProductRule === 'photo_per_4'
        ? { imageCount: isImageCountValid ? parsedImageCountRaw : 4 }
        : matchedProductRule === 'video_over_300s'
          ? { clipLengths: areClipsValid ? parsedClipsRaw.map((n) => round2(n)) : [60] }
          : undefined;
    return calculateProductLinePricing(
      {
        code: matchedProduct.code,
        cost: matchedProduct.cost,
        sale: matchedProduct.sale,
        discountPct: matchedProduct.disc,
        pricingRule: matchedProductRule,
        priceNotSet: matchedIsPriceNotSet,
      },
      config,
      safeQty,
      Number.isFinite(customPrice) && customPrice > 0 ? customPrice : undefined
    );
  }, [
    matchedProduct,
    matchedProductRule,
    matchedIsPriceNotSet,
    qtyInput,
    customPriceInput,
    isImageCountValid,
    parsedImageCountRaw,
    areClipsValid,
    parsedClipsRaw,
  ]);

  const handleAddItem = () => {
    setErrorBanner('');
    if (!matchedProduct) {
      setErrorBanner('Enter or choose a valid product or service code from the catalogue.');
      return;
    }
    if (isServiceFeeProduct({ categoryId: matchedProduct.categoryId })) {
      setErrorBanner(
        `Mandatory Service Fee (${matchedProduct.code}) is applied automatically in Order Receipt Summary and cannot be added manually.`
      );
      return;
    }
    if (matchedIsPriceMissing) {
      setErrorBanner(`"${matchedProduct.name}" (${matchedProduct.code}) is missing a valid positive price and cannot be billed.`);
      return;
    }
    const q = Number(qtyInput);
    if (!Number.isInteger(q) || q < 1) {
      setErrorBanner('Quantity must be a whole number greater than zero.');
      return;
    }

    let customSalePrice: number | undefined;
    let lineConfig: { imageCount?: number; clipLengths?: number[] } | undefined;

    if (matchedIsPriceNotSet) {
      const customVal = Number(customPriceInput);
      if (!Number.isFinite(customVal) || customVal <= 0) {
        setErrorBanner(`"${matchedProduct.name}" has Price on request — enter the actual unit sale price (₹) before adding.`);
        return;
      }
      customSalePrice = round2(customVal);
    } else if (matchedProductRule === 'photo_per_4') {
      if (!isImageCountValid) {
        setErrorBanner(`Enter a positive whole number of images (1–10,000) for ${matchedProduct.name}.`);
        return;
      }
      lineConfig = { imageCount: parsedImageCountRaw };
    } else if (matchedProductRule === 'video_over_300s') {
      if (!areClipsValid) {
        setErrorBanner(`Enter at least one clip length in seconds (> 0) for ${matchedProduct.name}.`);
        return;
      }
      lineConfig = { clipLengths: parsedClipsRaw.map((n) => round2(n)) };
    }

    const pricing = calculateProductLinePricing(
      {
        code: matchedProduct.code,
        cost: matchedProduct.cost,
        sale: matchedProduct.sale,
        discountPct: matchedProduct.disc,
        pricingRule: matchedProductRule,
        priceNotSet: matchedIsPriceNotSet,
      },
      lineConfig,
      q,
      customSalePrice
    );

    const discAmt = round2(Math.max(0, pricing.unitCost - pricing.unitSale));

    setItems((prev) => [
      ...prev,
      {
        code: matchedProduct.code,
        name: matchedProduct.name,
        qty: q,
        cost: pricing.unitCost,
        disc: pricing.discountPct,
        discAmt,
        sale: pricing.unitSale,
        customSalePrice,
        pricingRule: pricing.pricingRule,
        imageCount: pricing.imageCount,
        units: pricing.units,
        clipLengths: pricing.clipLengths,
        totalSeconds: pricing.totalSeconds,
        isDoubled: pricing.isDoubled,
        configNote: pricing.configNote,
      },
    ]);
    setProductQuery('');
    setQtyInput('1');
    setCustomPriceInput('');
    setImageCountInput('4');
    setClipLengthInputs(['60']);
    setEntryFeedback(`Added ${q} × ${matchedProduct.code}. Enter another code or preview the bill.`);
  };

  const syncRentalQuantityIfDay = (nextUnit: string, nextFrom: string, nextTo: string) => {
    setCustomFieldErrors((prev) => {
      const copy = { ...prev };
      delete copy.rentalTo;
      return copy;
    });
    if (nextFrom && nextTo) {
      if (nextTo < nextFrom) {
        setCustomFieldErrors((prev) => ({
          ...prev,
          rentalTo: 'Return by date must be the same day or later than Rental from date.',
        }));
        return;
      }
      if (nextUnit.trim().toLowerCase() === 'day') {
        const days = countInclusiveRentalDays(nextFrom, nextTo);
        if (days !== null) {
          setCustomQtyInput(String(days));
          setCustomFieldErrors((prev) => {
            const copy = { ...prev };
            delete copy.qty;
            return copy;
          });
        }
      }
    }
  };

  const usualCustomChips = useMemo(
    () => sortUsualCustomItems(usualCustomItems).slice(0, 8),
    [usualCustomItems]
  );

  const customNameMatches = useMemo(() => {
    const q = customItemName.trim().toLowerCase();
    if (!q) return [];
    return sortUsualCustomItems(usualCustomItems)
      .filter((item) => item.name.toLowerCase().includes(q))
      .slice(0, 5);
  }, [customItemName, usualCustomItems]);

  const applyCustomUnitLabel = (unit: string) => {
    const clean = unit.trim();
    const matchedPreset = CUSTOM_UNIT_PRESETS.find((p) => p.toLowerCase() === clean.toLowerCase());
    if (matchedPreset) {
      setCustomUnitSelect(matchedPreset);
      setCustomUnitLabel(matchedPreset);
      syncRentalQuantityIfDay(matchedPreset, customRentalFrom, customRentalTo);
    } else {
      setCustomUnitSelect(CUSTOM_UNIT_TYPED_OPTION);
      setCustomUnitLabel(clean);
      syncRentalQuantityIfDay(clean, customRentalFrom, customRentalTo);
    }
  };

  const handleSelectUsualCustomItem = (item: UsualCustomItem) => {
    setCustomItemName(item.name);
    applyCustomUnitLabel(item.unitLabel);
    setCustomRateInput(String(item.rate));
    setCustomCostInput(item.cost !== undefined && item.cost > item.rate ? String(item.cost) : '');
    setCustomFieldErrors((prev) => {
      const next = { ...prev };
      delete next.name;
      delete next.unitLabel;
      delete next.rate;
      delete next.cost;
      return next;
    });
    setShowCustomNameSuggestions(false);
  };

  const handleTogglePinUsualCustomItem = (target: UsualCustomItem) => {
    setUsualCustomItems((prev) => {
      const next = sortUsualCustomItems(
        prev.map((item) =>
          item.name.toLowerCase() === target.name.toLowerCase() &&
          item.unitLabel.toLowerCase() === target.unitLabel.toLowerCase()
            ? { ...item, pinned: !item.pinned }
            : item
        )
      );
      saveUsualCustomItems(next);
      return next;
    });
  };

  const handleRemoveUsualCustomItem = (target: UsualCustomItem) => {
    setUsualCustomItems((prev) => {
      const next = prev.filter(
        (item) =>
          !(
            item.name.toLowerCase() === target.name.toLowerCase() &&
            item.unitLabel.toLowerCase() === target.unitLabel.toLowerCase()
          )
      );
      saveUsualCustomItems(next);
      return next;
    });
  };

  const recordUsualCustomItem = (name: string, unitLabel: string, rate: number, cost: number) => {
    setUsualCustomItems((prev) => {
      const idx = prev.findIndex(
        (item) =>
          item.name.toLowerCase() === name.toLowerCase() &&
          item.unitLabel.toLowerCase() === unitLabel.toLowerCase()
      );
      let updated: UsualCustomItem[];
      if (idx >= 0) {
        const existing = prev[idx];
        updated = prev.map((item, i) =>
          i === idx
            ? {
                name,
                unitLabel,
                rate,
                ...(cost > rate ? { cost } : {}),
                uses: (existing.uses || 0) + 1,
                pinned: Boolean(existing.pinned),
              }
            : item
        );
      } else {
        updated = [
          ...prev,
          {
            name,
            unitLabel,
            rate,
            ...(cost > rate ? { cost } : {}),
            uses: 1,
            pinned: false,
          },
        ];
      }
      const trimmed = sortUsualCustomItems(updated).slice(0, MAX_USUAL_CUSTOM_ITEMS);
      saveUsualCustomItems(trimmed);
      return trimmed;
    });
  };

  const resetCustomFields = () => {
    setCustomItemName('');
    setCustomUnitSelect('Piece');
    setCustomUnitLabel('Piece');
    setCustomQtyInput('1');
    setCustomRateInput('');
    setCustomCostInput('');
    setCustomNoteInput('');
    setCustomItemRefInput('');
    setCustomRentalFrom('');
    setCustomRentalTo('');
    setCustomDepositInput('');
    setCustomFieldErrors({});
    setShowCustomNameSuggestions(false);
  };

  const handleAddCustomItem = () => {
    setErrorBanner('');
    const errs: Record<string, string> = {};

    const cleanName = customItemName.trim();
    if (!cleanName) {
      errs.name = 'Item name is required.';
    } else if (cleanName.length > 120) {
      errs.name = 'Item name must be 120 characters or fewer.';
    }

    const cleanUnit = customUnitLabel.trim();
    if (!cleanUnit) {
      errs.unitLabel = 'Unit type is required (e.g. Piece, Day, Hour).';
    } else if (cleanUnit.length > 30) {
      errs.unitLabel = 'Unit type must be 30 characters or fewer.';
    }

    const rawQty = customQtyInput.trim();
    const parsedQty = Number(rawQty);
    if (!rawQty || !Number.isFinite(parsedQty) || parsedQty < 0.01 || parsedQty > 100000) {
      errs.qty = 'Quantity must be between 0.01 and 100,000.';
    } else if (Math.abs(parsedQty * 1000 - Math.round(parsedQty * 1000)) > 1e-6) {
      errs.qty = 'Quantity can have at most 3 decimal places.';
    }

    const rawRate = customRateInput.trim();
    const parsedRate = Number(rawRate);
    const sale = Number.isFinite(parsedRate) ? round2(parsedRate) : NaN;
    if (!rawRate || !Number.isFinite(parsedRate) || sale <= 0 || sale > 10_000_000) {
      errs.rate = 'Rate per unit must be a number greater than 0 (max 10,000,000).';
    }

    const rawCost = customCostInput.trim();
    let cost = Number.isFinite(sale) && sale > 0 ? sale : 0;
    if (rawCost) {
      const parsedCost = Number(rawCost);
      if (!Number.isFinite(parsedCost) || parsedCost < 0) {
        errs.cost = 'Original price / MRP must be a valid non-negative number.';
      } else {
        const roundedCost = round2(parsedCost);
        if (Number.isFinite(sale) && sale > 0 && roundedCost < sale) {
          errs.cost = 'Original price / MRP cannot be less than the rate per unit.';
        } else {
          cost = roundedCost;
        }
      }
    }

    const cleanNote = customNoteInput.trim();
    if (cleanNote.length > 200) {
      errs.configNote = 'Note must be 200 characters or fewer.';
    }

    const cleanRef = customItemRefInput.trim();
    if (cleanRef.length > 40) {
      errs.itemRef = 'Item ID / serial must be 40 characters or fewer.';
    }

    if (customRentalFrom && customRentalTo && customRentalTo < customRentalFrom) {
      errs.rentalTo = 'Return by date must be the same day or later than Rental from date.';
    }

    const rawDeposit = customDepositInput.trim();
    let depositAmount: number | undefined;
    if (rawDeposit) {
      const parsedDep = Number(rawDeposit);
      if (!Number.isFinite(parsedDep) || parsedDep < 0 || parsedDep > 10_000_000) {
        errs.depositAmount = 'Refundable deposit must be between 0 and 10,000,000.';
      } else {
        depositAmount = round2(parsedDep);
      }
    }

    if (Object.keys(errs).length > 0) {
      setCustomFieldErrors(errs);
      setErrorBanner('Please fix the highlighted custom item fields before adding to the bill.');
      return;
    }

    const cleanQty = Math.round(parsedQty * 1000) / 1000;
    const unitSalePaise = toPaise(sale);
    const unitCostPaise = toPaise(cost);
    const discAmt = round2(Math.max(0, cost - sale));
    const disc = cost > sale && unitCostPaise > 0
      ? round2(((unitCostPaise - unitSalePaise) / unitCostPaise) * 100)
      : 0;

    setItems((prev) => [
      ...prev,
      {
        code: '',
        name: cleanName,
        qty: cleanQty,
        cost,
        disc,
        discAmt,
        sale,
        isCustom: true,
        unitLabel: cleanUnit,
        pricingRule: 'fixed',
        ...(cleanNote ? { configNote: cleanNote } : {}),
        ...(cleanRef ? { itemRef: cleanRef } : {}),
        ...(customRentalFrom ? { rentalFrom: customRentalFrom } : {}),
        ...(customRentalTo ? { rentalTo: customRentalTo } : {}),
        ...(depositAmount !== undefined ? { depositAmount } : {}),
      },
    ]);

    recordUsualCustomItem(cleanName, cleanUnit, sale, cost);
    resetCustomFields();
    setEntryFeedback(`Added custom item "${cleanName}" (${cleanQty} ${cleanUnit}).`);
  };

  const handleUpdateQty = (idx: number, delta: number) => {
    setItems((prev) =>
      prev.map((row, i) => {
        if (i !== idx) return row;
        if (row.isCustom) {
          const next = Math.round((Number(row.qty) + delta) * 1000) / 1000;
          return { ...row, qty: Math.max(0.01, next) };
        }
        return { ...row, qty: Math.max(1, row.qty + delta) };
      })
    );
  };

  const handleRemoveItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const validateBill = (): boolean => {
    setErrorBanner('');
    if (!clientName.trim()) {
      setErrorBanner('Please enter the client name.');
      return false;
    }
    if (items.length === 0) {
      setErrorBanner('Please add at least one product or service.');
      return false;
    }
    return true;
  };

  const buildSnapshot = (overrideOfflineId?: string): PreviewInvoiceModel => ({
    clientOfflineId: overrideOfflineId,
    invoiceNumber: invoiceNumber.trim() || computeNextOfflineNumber(studioSettings.billing_invoice_prefix || 'NP', dbInvoices, offlineQueue),
    invoiceDate,
    customerId: selectedCustomerId || undefined,
    clientName: clientName.trim(),
    clientPhone: clientPhone.trim(),
    clientEmail: clientEmail.trim(),
    items: items.map((x) => ({ ...x })),
    gstRate: 0,
    paymentMethod,
    paymentStatus,
    amountPaid: parsedAmountPaid,
    balanceDue,
    notes: notes.trim(),
    calc: { ...calc },
  });

  const handleGeneratePreview = () => {
    if (!validateBill()) return;
    setPreviewInvoice(buildSnapshot());
    setViewMode('preview');
  };

  const handleSaveInvoice = async () => {
    if (!validateBill()) return;

    if (isOfflineMode) {
      const duplicateOffline = offlineQueue.some(
        (x) => x.invoiceNumber.toLowerCase() === invoiceNumber.trim().toLowerCase()
      );
      if (duplicateOffline) {
        setErrorBanner('This invoice number is already queued offline. Click New Bill to generate a fresh number.');
        return;
      }

      const offlineId = `OFF-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
      const snap: PreviewInvoiceModel = {
        ...buildSnapshot(offlineId),
        isOfflinePending: true,
      };
      setOfflineQueue((prev) => [snap, ...prev]);
      setPreviewInvoice(snap);
      setViewMode('preview');
      setSuccessBanner(`Invoice ${snap.invoiceNumber} saved to offline outbox. It will sync automatically once online.`);
      setTimeout(() => setSuccessBanner(''), 5000);
      return;
    }

    setBusy(true);
    setErrorBanner('');
    try {
      const snap = buildSnapshot();
      const res = await adminApi.createBillingInvoice({
        invoiceNumber: snap.invoiceNumber,
        invoiceDate: snap.invoiceDate,
        customerId: snap.customerId,
        clientName: snap.clientName,
        clientPhone: snap.clientPhone,
        clientEmail: snap.clientEmail,
        items: snap.items.map((it) =>
          it.isCustom
            ? {
                isCustom: true,
                name: it.name,
                unitLabel: it.unitLabel || 'Piece',
                qty: it.qty,
                sale: it.sale,
                ...(it.cost !== undefined && it.cost > it.sale ? { cost: it.cost } : {}),
                ...(it.configNote ? { configNote: it.configNote } : {}),
                ...(it.itemRef ? { itemRef: it.itemRef } : {}),
                ...(it.rentalFrom ? { rentalFrom: it.rentalFrom } : {}),
                ...(it.rentalTo ? { rentalTo: it.rentalTo } : {}),
                ...(it.depositAmount !== undefined && it.depositAmount > 0 ? { depositAmount: it.depositAmount } : {}),
              }
            : {
                code: it.code,
                qty: it.qty,
                customSalePrice: it.customSalePrice,
                ...(it.imageCount !== undefined ? { imageCount: it.imageCount } : {}),
                ...(it.clipLengths !== undefined ? { clipLengths: it.clipLengths } : {}),
              }
        ),
        extraDiscount: snap.calc.extra,
        gstRate: snap.gstRate,
        pointsToRedeem: snap.calc.redeem,
        paymentMethod: snap.paymentMethod,
        paymentStatus: snap.paymentStatus,
        amountPaid: snap.amountPaid,
        notes: snap.notes,
      });

      const saved = res.invoice;
      const hydrated: PreviewInvoiceModel = {
        id: saved.id,
        invoiceNumber: saved.invoice_number,
        invoiceDate: saved.invoice_date,
        customerId: saved.customer_id,
        clientName: saved.client_name,
        clientPhone: saved.client_phone || '',
        clientEmail: saved.client_email || '',
        items: saved.items || snap.items,
        gstRate: Number(saved.gst_rate || 0),
        paymentMethod: saved.payment_method,
        paymentStatus: saved.payment_status,
        amountPaid: Number(saved.amount_paid || 0),
        balanceDue: Number(saved.balance_due || 0),
        notes: saved.notes || '',
        syncedFromOffline: Boolean(saved.synced_from_offline),
        calc: {
          grossSubtotal: Number(saved.gross_subtotal ?? snap.calc.grossSubtotal),
          catalogDiscount: Number(saved.catalog_discount ?? snap.calc.catalogDiscount),
          netSubtotal: Number(saved.subtotal ?? snap.calc.netSubtotal),
          serviceFee: Number(saved.service_fee ?? snap.calc.serviceFee),
          serviceFeeCode: String(saved.service_fee_code || snap.calc.serviceFeeCode || ''),
          roundOff: Number(saved.round_off ?? snap.calc.roundOff),
          subtotal: Number(saved.subtotal || 0),
          extra: Number(saved.extra_discount || 0),
          base: Number(saved.taxable_base || 0),
          gst: Number(saved.gst_amount || 0),
          redeem: Number(saved.points_redeemed || 0),
          pointDiscount: Number(saved.points_discount || 0),
          total: Number(saved.grand_total || 0),
          earned: Number(saved.points_earned || 0),
          bal: effectivePointsBalance,
        },
      };

      setPreviewInvoice(hydrated);
      setViewMode('preview');
      setSuccessBanner(`Invoice ${hydrated.invoiceNumber} saved & synced to central Orders, Payments, CRM, and Novo Points.`);
      setTimeout(() => setSuccessBanner(''), 5000);
      await loadBootstrap();
    } catch (err) {
      // Auto-queue seamlessly if a sudden network disconnect occurred during submit
      if (!navigator.onLine) {
        setBrowserOnline(false);
        const offlineId = `OFF-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
        const snap: PreviewInvoiceModel = { ...buildSnapshot(offlineId), isOfflinePending: true };
        setOfflineQueue((prev) => [snap, ...prev]);
        setPreviewInvoice(snap);
        setViewMode('preview');
        setSuccessBanner(`Connection dropped — Invoice ${snap.invoiceNumber} safely saved to Offline Sync Queue.`);
      } else {
        setErrorBanner(err instanceof Error ? err.message : 'Unable to save invoice.');
      }
    } finally {
      setBusy(false);
    }
  };

  const executeReset = () => {
    setItems([]);
    setSelectedCustomerId('');
    setCustomerSearchQuery('');
    setClientName('');
    setClientPhone('');
    setClientEmail('');
    setProductQuery('');
    setQtyInput('1');
    setCustomPriceInput('');
    setImageCountInput('4');
    setClipLengthInputs(['60']);
    resetCustomFields();
    setEntryMode('catalogue');
    setPaymentMethod('UPI');
    setPaymentStatus('Paid');
    setAmountPaidInput('0');
    setAmountPaidEdited(false);
    setDbPointsBalance(0);
    setNotes('');
    setPreviewInvoice(null);
    setConfirmReset(false);
    setViewMode('editor');
    setInvoiceDate(todayIso());
    setInvoiceNumber(
      computeNextOfflineNumber(studioSettings.billing_invoice_prefix || 'NP', dbInvoices, offlineQueue)
    );
    if (!isOfflineMode) {
      void adminApi
        .getBillingBootstrap()
        .then((res) => setInvoiceNumber(res.nextInvoiceNumber))
        .catch(() => {});
    }
  };

  const handlePrint = () => {
    let target = previewInvoice;
    if (!target) {
      if (!validateBill()) return;
      target = buildSnapshot();
      setPreviewInvoice(target);
      setViewMode('preview');
    }
    document.body.classList.add('printing-invoice-sheet');
    window.setTimeout(() => {
      window.print();
      window.setTimeout(() => {
        document.body.classList.remove('printing-invoice-sheet');
      }, 300);
    }, 100);
  };

  const handleDownloadPdf = () => {
    let inv = previewInvoice;
    if (!inv) {
      if (!validateBill()) return;
      inv = buildSnapshot();
      setPreviewInvoice(inv);
    }

    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    const left = 40;
    const right = 555;
    let y = 44;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(13, 148, 136);
    doc.text(studioSettings.billing_brand_name || 'NOVO PRODUCTIONS', left, y);

    doc.setFontSize(18);
    doc.setTextColor(15, 23, 42);
    doc.text('INVOICE', right, y, { align: 'right' });

    y += 16;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(71, 85, 105);
    doc.text(studioSettings.billing_brand_tagline || 'Video Editing & Creative Services', left, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(15, 23, 42);
    doc.text(inv.invoiceNumber, right, y, { align: 'right' });

    y += 13;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    doc.text(`${studioSettings.billing_brand_phone} | ${studioSettings.billing_brand_email}`, left, y);
    doc.text(`Date: ${inv.invoiceDate}`, right, y, { align: 'right' });

    y += 12;
    doc.text(studioSettings.billing_brand_address, left, y);
    if (studioSettings.billing_gstin) {
      y += 12;
      doc.text(`GSTIN: ${studioSettings.billing_gstin}`, left, y);
    }

    y += 16;
    doc.setDrawColor(203, 213, 225);
    doc.line(left, y, right, y);

    y += 18;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('BILL TO', left, y);
    doc.text(`Payment: ${inv.paymentMethod} (${inv.paymentStatus})`, right, y, { align: 'right' });

    y += 14;
    doc.text(inv.clientName, left, y);
    y += 12;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text([inv.clientPhone, inv.clientEmail].filter(Boolean).join('  |  ') || '—', left, y);

    y += 20;
    doc.setFillColor(241, 245, 249);
    doc.rect(left, y - 11, right - left, 18, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text('CODE', left + 4, y);
    doc.text('DESCRIPTION', left + 65, y);
    doc.text('QTY', 330, y, { align: 'right' });
    doc.text('COST', 385, y, { align: 'right' });
    doc.text('DISC%', 430, y, { align: 'right' });
    doc.text('SALE', 485, y, { align: 'right' });
    doc.text('TOTAL', right - 4, y, { align: 'right' });

    y += 16;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    for (const row of inv.items) {
      if (y > 720) {
        doc.addPage();
        y = 48;
      }
      const lineSaleRupees = fromPaise(getLineSalePaise(row));
      const nameLines: string[] = doc.splitTextToSize(row.name || '', 195);
      doc.setTextColor(15, 23, 42);
      if (row.code) {
        doc.text(row.code, left + 4, y);
      }
      doc.text(nameLines[0] || '', left + 65, y);
      doc.text(String(row.qty), 330, y, { align: 'right' });
      doc.text(row.cost.toFixed(2), 385, y, { align: 'right' });
      doc.text(row.disc === null ? 'N/A' : `${row.disc}%`, 430, y, { align: 'right' });
      doc.text(row.sale.toFixed(2), 485, y, { align: 'right' });
      doc.text(lineSaleRupees.toFixed(2), right - 4, y, { align: 'right' });

      for (let li = 1; li < nameLines.length; li++) {
        y += 11;
        if (y > 720) {
          doc.addPage();
          y = 48;
        }
        doc.text(nameLines[li], left + 65, y);
      }

      if (row.configNote) {
        y += 10;
        if (y > 720) {
          doc.addPage();
          y = 48;
        }
        doc.setFontSize(7);
        doc.setTextColor(71, 85, 105);
        const noteLines: string[] = doc.splitTextToSize(row.configNote, 195);
        for (const nl of noteLines) {
          doc.text(nl, left + 65, y);
          y += 9;
        }
        y -= 9;
        doc.setFontSize(8);
        doc.setTextColor(15, 23, 42);
      }

      if (row.isCustom || !row.code) {
        y += 10;
        if (y > 720) {
          doc.addPage();
          y = 48;
        }
        doc.setFontSize(7.5);
        doc.setTextColor(51, 65, 85);
        doc.text(getCustomRateLineText(row), left + 65, y);

        const subLines = getCustomDetailSubLines(row);
        doc.setFontSize(7);
        doc.setTextColor(71, 85, 105);
        for (const sl of subLines) {
          y += 9;
          if (y > 720) {
            doc.addPage();
            y = 48;
          }
          doc.text(sl, left + 65, y);
        }
        doc.setFontSize(8);
        doc.setTextColor(15, 23, 42);
      }
      y += 15;
    }

    y += 8;
    doc.setDrawColor(226, 232, 240);
    doc.line(left, y, right, y);
    y += 18;

    const sumXLabel = 300;
    const drawSumRow = (lbl: string, val: string, bold = false) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(bold ? 10.5 : 9);
      doc.text(lbl, sumXLabel, y);
      doc.text(val, right, y, { align: 'right' });
      y += bold ? 18 : 14;
    };

    const isLegacyPdf =
      inv.calc.gst > 0 ||
      inv.calc.extra > 0 ||
      inv.calc.pointDiscount > 0 ||
      (inv.items.length > 0 && inv.calc.grossSubtotal <= 0 && inv.calc.subtotal > 0);

    if (isLegacyPdf) {
      drawSumRow('Subtotal:', `INR ${inv.calc.subtotal.toFixed(2)}`);
      drawSumRow('Extra Discount:', `INR ${inv.calc.extra.toFixed(2)}`);
      drawSumRow(`GST (${inv.gstRate}%):`, `INR ${inv.calc.gst.toFixed(2)}`);
      drawSumRow(`Points Redeemed (${inv.calc.redeem}):`, `- INR ${inv.calc.pointDiscount.toFixed(2)}`);
      drawSumRow('GRAND TOTAL:', `INR ${inv.calc.total.toFixed(2)}`, true);
    } else {
      drawSumRow('Original Items Subtotal (Non-Discounted):', `INR ${inv.calc.grossSubtotal.toFixed(2)}`);
      drawSumRow('Catalog Discount Savings:', `-INR ${inv.calc.catalogDiscount.toFixed(2)}`);
      drawSumRow('Subtotal After Discount:', `INR ${inv.calc.netSubtotal.toFixed(2)}`);
      drawSumRow(
        `Mandatory Service Fee${inv.calc.serviceFeeCode ? ` (${inv.calc.serviceFeeCode})` : ''}:`,
        `+INR ${inv.calc.serviceFee.toFixed(2)}`
      );
      drawSumRow('Round-Off Amount:', formatSignedRoundOff(inv.calc.roundOff));
      drawSumRow('Final Total Payable:', `INR ${inv.calc.total.toFixed(2)}`, true);
    }
    drawSumRow('Amount Paid:', `INR ${inv.amountPaid.toFixed(2)}`);
    drawSumRow('Balance Due:', `INR ${inv.balanceDue.toFixed(2)}`);

    y += 10;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(`Novo Points Earned: ${inv.calc.earned} pts (expires 1 year from issue)`, left, y);
    y += 14;
    doc.text(`Notes: ${inv.notes || '—'}`, left, y);

    y += 38;
    doc.text(studioSettings.billing_footer_note || 'Thank you for choosing Novo Productions!', left, y);
    doc.text('Authorised Signature: __________________________', right, y, { align: 'right' });

    doc.save(`${inv.invoiceNumber}.pdf`);
  };

  const handleSaveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorBanner('');
    try {
      const res = await adminApi.updateBillingSettings(brandingDraft);
      setStudioSettings(res.studioSettings);
      setShowBrandingEditor(false);
      setSuccessBanner('Studio invoice header & tax defaults updated.');
      setTimeout(() => setSuccessBanner(''), 3500);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Unable to save studio settings.');
    } finally {
      setBusy(false);
    }
  };

  const handleCollectFollowupPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!collectTarget?.id) return;
    const amt = Number(collectAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setErrorBanner('Enter a valid payment collection amount.');
      return;
    }

    setBusy(true);
    setErrorBanner('');
    try {
      await adminApi.collectBillingPayment(collectTarget.id, { amount: amt, paymentMethod: collectMethod });
      setCollectTarget(null);
      setCollectAmount('');
      await loadBootstrap();
      setSuccessBanner(`Collected ₹${amt.toFixed(2)} against ${collectTarget.invoice_number}.`);
      setTimeout(() => setSuccessBanner(''), 4000);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenHistoryInvoice = (row: any, fromOffline = false) => {
    if (fromOffline) {
      setPreviewInvoice(row);
      setViewMode('preview');
      return;
    }
    const itemsArr: BillLineItem[] = (row.items || []).map((x: any) => ({
      code: x.code || '',
      name: x.name,
      qty: Number(x.qty || 1),
      cost: Number(x.cost || 0),
      disc: x.disc ?? null,
      discAmt: Number(x.discAmt || 0),
      sale: Number(x.sale || 0),
      isCustom: Boolean(x.isCustom),
      unitLabel: x.unitLabel,
      itemRef: x.itemRef,
      rentalFrom: x.rentalFrom,
      rentalTo: x.rentalTo,
      depositAmount: x.depositAmount !== undefined ? Number(x.depositAmount) : undefined,
      customSalePrice: x.customSalePrice,
      pricingRule: x.pricingRule,
      imageCount: x.imageCount,
      units: x.units,
      clipLengths: x.clipLengths,
      totalSeconds: x.totalSeconds,
      isDoubled: x.isDoubled,
      configNote: x.configNote,
    }));
    setPreviewInvoice({
      id: row.id,
      invoiceNumber: row.invoice_number,
      invoiceDate: row.invoice_date,
      customerId: row.customer_id,
      clientName: row.client_name,
      clientPhone: row.client_phone || '',
      clientEmail: row.client_email || '',
      items: itemsArr,
      gstRate: Number(row.gst_rate || 0),
      paymentMethod: row.payment_method,
      paymentStatus: row.payment_status,
      amountPaid: Number(row.amount_paid || 0),
      balanceDue: Number(row.balance_due || 0),
      notes: row.notes || '',
      syncedFromOffline: Boolean(row.synced_from_offline),
      calc: {
        grossSubtotal: Number(row.gross_subtotal || 0),
        catalogDiscount: Number(row.catalog_discount || 0),
        netSubtotal: Number(row.subtotal || 0),
        serviceFee: Number(row.service_fee || 0),
        serviceFeeCode: String(row.service_fee_code || ''),
        roundOff: Number(row.round_off || 0),
        subtotal: Number(row.subtotal || 0),
        extra: Number(row.extra_discount || 0),
        base: Number(row.taxable_base || 0),
        gst: Number(row.gst_amount || 0),
        redeem: Number(row.points_redeemed || 0),
        pointDiscount: Number(row.points_discount || 0),
        total: Number(row.grand_total || 0),
        earned: Number(row.points_earned || 0),
        bal: 0,
      },
    });
    setViewMode('preview');
  };

  const combinedHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const offlineMapped = offlineQueue.map((item) => ({
      ...item,
      _isOffline: true,
      invoice_number: item.invoiceNumber,
      invoice_date: item.invoiceDate,
      client_name: item.clientName,
      client_phone: item.clientPhone,
      client_email: item.clientEmail,
      payment_status: item.paymentStatus,
      grand_total: item.calc.total,
      balance_due: item.balanceDue,
    }));

    const syncedMapped = dbInvoices.map((row) => ({ ...row, _isOffline: false }));
    const merged =
      historyStatusFilter === 'offline'
        ? offlineMapped
        : historyStatusFilter === 'all'
          ? [...offlineMapped, ...syncedMapped]
          : syncedMapped.filter((r) => r.payment_status === historyStatusFilter);

    if (!q) return merged;
    return merged.filter(
      (r) =>
        String(r.invoice_number || '').toLowerCase().includes(q) ||
        String(r.client_name || '').toLowerCase().includes(q) ||
        String(r.client_phone || '').toLowerCase().includes(q) ||
        String(r.client_email || '').toLowerCase().includes(q)
    );
  }, [offlineQueue, dbInvoices, historySearch, historyStatusFilter]);

  if (loading && products.length === 0) {
    return (
      <div className="space-y-4">
        <div className="h-14 rounded-xl bg-slate-200 dark:bg-slate-800/70 skeleton-shimmer" />
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800/70 skeleton-shimmer" />
          <div className="h-64 rounded-xl bg-slate-200 dark:bg-slate-800/70 skeleton-shimmer" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Studio Header & Offline/Sync Control Bar */}
      <div className="no-print flex flex-col lg:flex-row lg:items-center justify-between gap-3 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-600 text-white flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-lg font-extrabold text-slate-900 dark:text-white tracking-tight">
              Novo Invoice Studio
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Central POS &amp; creative billing connected to Orders, CRM, Inventory, Payments &amp; Novo Points · Staff: {employeeName}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Online / Offline Status & Simulation Switch */}
          <button
            type="button"
            onClick={() => setSimulateOffline((prev) => !prev)}
            title="Toggle simulated offline field-shoot mode"
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
              isOfflineMode
                ? 'bg-amber-500/15 border-amber-500/40 text-amber-700 dark:text-amber-300'
                : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
            }`}
          >
            {isOfflineMode ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
            <span>{simulateOffline ? 'Offline Field Mode (Test)' : isOfflineMode ? 'Offline Mode' : 'Live DB Connected'}</span>
          </button>

          {offlineQueue.length > 0 && (
            <button
              type="button"
              disabled={syncing || isOfflineMode}
              onClick={() => void handleSyncOfflineQueue(false)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              <CloudUpload className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
              <span>Sync Queue ({offlineQueue.length})</span>
            </button>
          )}

          {canManage && (
            <button
              type="button"
              onClick={() => setShowBrandingEditor((prev) => !prev)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-teal-600" />
              <span>Studio Header</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowHistory((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <History className="w-3.5 h-3.5 text-teal-600" />
            <span>History ({dbInvoices.length + offlineQueue.length})</span>
          </button>
        </div>
      </div>

      {/* Status Alerts */}
      {errorBanner && (
        <div className="no-print p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-600 dark:text-red-300 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorBanner}</span>
          </div>
          <button type="button" onClick={() => setErrorBanner('')} className="underline font-bold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {successBanner && (
        <div className="no-print p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successBanner}</span>
          </div>
          <button type="button" onClick={() => setSuccessBanner('')} className="underline font-bold cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Customizable Studio Branding Panel */}
      {showBrandingEditor && canManage && (
        <form
          onSubmit={handleSaveBranding}
          className="no-print rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              Customize Invoice Studio Branding &amp; Tax Defaults
            </h3>
            <button
              type="button"
              onClick={() => setShowBrandingEditor(false)}
              className="text-xs text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Studio Name</label>
              <input
                value={brandingDraft.billing_brand_name || ''}
                onChange={(e) => setBrandingDraft({ ...brandingDraft, billing_brand_name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Subtitle / Services</label>
              <input
                value={brandingDraft.billing_brand_tagline || ''}
                onChange={(e) => setBrandingDraft({ ...brandingDraft, billing_brand_tagline: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Contact Numbers</label>
              <input
                value={brandingDraft.billing_brand_phone || ''}
                onChange={(e) => setBrandingDraft({ ...brandingDraft, billing_brand_phone: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Support Email</label>
              <input
                value={brandingDraft.billing_brand_email || ''}
                onChange={(e) => setBrandingDraft({ ...brandingDraft, billing_brand_email: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Registered Address</label>
              <input
                value={brandingDraft.billing_brand_address || ''}
                onChange={(e) => setBrandingDraft({ ...brandingDraft, billing_brand_address: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">GSTIN (Optional)</label>
              <input
                placeholder="e.g. 20AAACN0000A1Z5"
                value={brandingDraft.billing_gstin || ''}
                onChange={(e) => setBrandingDraft({ ...brandingDraft, billing_gstin: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
              />
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Default GST Rate</label>
              <select
                value={brandingDraft.billing_default_gst || '0'}
                onChange={(e) => setBrandingDraft({ ...brandingDraft, billing_default_gst: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              >
                {[0, 5, 12, 18, 28].map((r) => (
                  <option key={r} value={String(r)}>
                    {r}%
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Footer Appreciation Line</label>
              <input
                value={brandingDraft.billing_footer_note || ''}
                onChange={(e) => setBrandingDraft({ ...brandingDraft, billing_footer_note: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
            >
              Save Studio Configuration
            </button>
          </div>
        </form>
      )}

      {/* Invoice History Drawer */}
      {showHistory && (
        <div className="no-print rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Saved &amp; Offline Queued Invoices</h3>
              <p className="text-[11px] text-slate-500">Open any invoice in Preview/PDF or collect pending balances.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                <input
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Search invoice, client, phone..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
              <select
                value={historyStatusFilter}
                onChange={(e) => setHistoryStatusFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="all">All Statuses</option>
                <option value="Paid">Paid</option>
                <option value="Partially Paid">Partially Paid</option>
                <option value="Unpaid">Unpaid</option>
                <option value="offline">Pending Offline ({offlineQueue.length})</option>
              </select>
            </div>
          </div>

          {collectTarget && (
            <form
              onSubmit={handleCollectFollowupPayment}
              className="p-3 rounded-lg bg-teal-500/10 border border-teal-500/30 flex flex-wrap items-end gap-3 text-xs"
            >
              <div>
                <div className="font-bold text-teal-800 dark:text-teal-300">
                  Collect Balance · {collectTarget.invoice_number}
                </div>
                <div className="text-[11px] text-slate-500">Remaining due: {fmtInr(collectTarget.balance_due)}</div>
              </div>
              <div>
                <label className="block font-bold mb-1">Amount (₹)</label>
                <input
                  type="number"
                  min="1"
                  step="0.01"
                  max={collectTarget.balance_due}
                  value={collectAmount}
                  onChange={(e) => setCollectAmount(e.target.value)}
                  className="w-32 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Method</label>
                <select
                  value={collectMethod}
                  onChange={(e) => setCollectMethod(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option>UPI</option>
                  <option>Bank Transfer</option>
                  <option>Cash</option>
                  <option>Debit/Credit Card</option>
                  <option>Other</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={busy}
                className="px-3 py-1.5 rounded-lg bg-teal-600 text-white font-bold cursor-pointer"
              >
                Record Collection
              </button>
              <button
                type="button"
                onClick={() => setCollectTarget(null)}
                className="px-3 py-1.5 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold cursor-pointer"
              >
                Cancel
              </button>
            </form>
          )}

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 text-left">
                  <th className="py-2 pr-3 font-bold">Invoice #</th>
                  <th className="py-2 pr-3 font-bold">Date</th>
                  <th className="py-2 pr-3 font-bold">Client</th>
                  <th className="py-2 pr-3 font-bold text-right">Total</th>
                  <th className="py-2 pr-3 font-bold text-right">Balance Due</th>
                  <th className="py-2 pr-3 font-bold">Status / Sync</th>
                  <th className="py-2 text-right font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {combinedHistory.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="py-6 text-center text-slate-500">
                      No matching invoices found yet.
                    </td>
                  </tr>
                ) : (
                  combinedHistory.map((row: any) => (
                    <tr key={row.id || row.clientOfflineId || row.invoice_number} className="hover:bg-slate-50 dark:hover:bg-slate-900/50">
                      <td className="py-2.5 pr-3 font-mono font-bold text-slate-900 dark:text-white">
                        {row.invoice_number}
                      </td>
                      <td className="py-2.5 pr-3 font-mono text-slate-500">{row.invoice_date}</td>
                      <td className="py-2.5 pr-3">
                        <div className="font-semibold text-slate-800 dark:text-slate-200">{row.client_name}</div>
                        <div className="text-[11px] text-slate-500">{row.client_phone || row.client_email || 'Walk-in'}</div>
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono font-bold tabular-nums">
                        {fmtInr(row.grand_total)}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-mono tabular-nums">
                        {fmtInr(row.balance_due)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`px-2 py-0.5 rounded font-bold text-[10px] ${
                              row.payment_status === 'Paid'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : row.payment_status === 'Partially Paid'
                                  ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                                  : 'bg-red-500/15 text-red-700 dark:text-red-300'
                            }`}
                          >
                            {row.payment_status}
                          </span>
                          {row._isOffline && (
                            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-700 dark:text-amber-300 font-bold text-[10px]">
                              Offline Pending
                            </span>
                          )}
                          {row.syncError && (
                            <span className="text-[10px] text-red-500 font-semibold">{row.syncError}</span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 text-right whitespace-nowrap space-x-2">
                        {!row._isOffline && canManage && Number(row.balance_due || 0) > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setCollectTarget(row);
                              setCollectAmount(String(row.balance_due));
                              setCollectMethod(row.payment_method || 'UPI');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600/15 text-emerald-700 dark:text-emerald-300 font-bold hover:bg-emerald-600/25 cursor-pointer"
                          >
                            <CreditCard className="w-3 h-3" /> Collect
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleOpenHistoryInvoice(row, Boolean(row._isOffline))}
                          className="px-2.5 py-1 rounded bg-slate-100 dark:bg-slate-800 hover:bg-teal-600 hover:text-white font-semibold cursor-pointer"
                        >
                          Open Preview
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* EDITOR MODE */}
      {viewMode === 'editor' && (
        <div className="space-y-5 no-print">
          {/* Section 1: Invoice & Customer */}
          <section className="rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">1. Invoice &amp; Customer</h3>
              <div className="flex items-center gap-2 text-xs">
                {selectedCustomerId ? (
                  <button
                    type="button"
                    onClick={handleClearCustomerSelection}
                    className="inline-flex items-center gap-1 text-teal-600 dark:text-teal-400 font-bold hover:underline cursor-pointer"
                  >
                    <UserCheck className="w-3.5 h-3.5" /> Linked CRM Client · Switch / Walk-in
                  </button>
                ) : (
                  <span className="text-slate-500">Pick existing CRM client or enter new client details</span>
                )}
              </div>
            </div>

            {/* Quick CRM Customer Picker */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                value={customerSearchQuery}
                onChange={(e) => setCustomerSearchQuery(e.target.value)}
                placeholder="Quick search CRM customers by name, phone, email, or CUST code..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
              />
              {customerSearchQuery.trim() && (
                <div className="absolute z-20 left-0 right-0 mt-1 rounded-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                  {filteredCustomerMatches.length === 0 ? (
                    <div className="p-3 text-xs text-slate-500">
                      No existing CRM record matched. Enter client details below — CRM account auto-creates on save.
                    </div>
                  ) : (
                    filteredCustomerMatches.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => handleSelectCustomer(c)}
                        className="w-full text-left px-3 py-2 hover:bg-teal-50 dark:hover:bg-slate-800 flex items-center justify-between text-xs cursor-pointer"
                      >
                        <div>
                          <div className="font-bold text-slate-900 dark:text-white">
                            {c.full_name} <span className="font-mono text-[10px] text-teal-600">({c.customer_code})</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {c.phone || 'No phone'} · {c.email}
                          </div>
                        </div>
                        <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800">
                          {c.segment}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Invoice Number</label>
                <input
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono font-bold"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Invoice Date</label>
                <input
                  type="date"
                  value={invoiceDate}
                  onChange={(e) => setInvoiceDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Client Name *</label>
                <input
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder="Enter client name"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Phone Number</label>
                <input
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="Enter phone number"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Email</label>
                <input
                  type="email"
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
                  placeholder="Enter client email"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                />
              </div>
            </div>
          </section>

          {/* Section 2: Add Product or Service */}
          <section className="rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div className="flex flex-wrap items-center gap-3">
                <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">2. Add Product or Service</h3>
                <div className="inline-flex rounded-lg bg-slate-100 dark:bg-slate-900 p-1 border border-slate-200 dark:border-slate-700 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setEntryMode('catalogue');
                      setErrorBanner('');
                    }}
                    className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                      entryMode === 'catalogue'
                        ? 'bg-teal-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Catalogue item
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEntryMode('custom');
                      setErrorBanner('');
                    }}
                    className={`px-3 py-1 rounded-md transition-colors cursor-pointer ${
                      entryMode === 'custom'
                        ? 'bg-teal-600 text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    Custom item
                  </button>
                </div>
              </div>
              <span className="text-[11px] font-mono text-slate-500">
                {entryMode === 'catalogue'
                  ? `${billableProducts.length} catalogue items loaded`
                  : 'One-off / rental item (not added to catalogue)'}
              </span>
            </div>

            {entryMode === 'catalogue' ? (
              <>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              <div className="md:col-span-2 relative">
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Product / Service Code or Search
                </label>
                <input
                  list="novo-billing-catalogue-datalist"
                  value={productQuery}
                  onChange={(e) => setProductQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddItem();
                    }
                  }}
                  placeholder="Type code (e.g. SV9CP0H1, OF8FM5G0, PS6CP9D4) or service name"
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                />
                <datalist id="novo-billing-catalogue-datalist">
                  {billableProducts.map((p) => {
                    const isUnset = Boolean(p.priceNotSet || p.pricingRule === 'price_not_set');
                    const isMissing = !isUnset && (Number(p.cost || 0) <= 0 || (p.pricingRule !== 'photo_per_4' && Number(p.sale || 0) <= 0));
                    return (
                      <option key={p.code} value={p.code}>
                        {p.name} — {isUnset ? 'Price on request' : isMissing ? 'Price missing' : fmtInr(p.sale)}
                      </option>
                    );
                  })}
                </datalist>
              </div>
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Quantity</label>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Custom Unit Sale Price (₹)
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  disabled={!matchedProduct || !matchedIsPriceNotSet}
                  value={customPriceInput}
                  onChange={(e) => setCustomPriceInput(e.target.value)}
                  placeholder={matchedIsPriceNotSet ? 'Required for Price on request' : 'Catalogue rule rate'}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono tabular-nums disabled:opacity-50"
                />
              </div>
            </div>

            {/* Dynamic Photo / Video Pricing Configuration Controls */}
            {matchedProduct && matchedProductRule === 'photo_per_4' && (
              <div className="p-3.5 rounded-lg bg-cyan-500/10 border border-cyan-500/30 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end text-xs">
                <div>
                  <label className="block font-bold text-slate-700 dark:text-slate-200 mb-1">
                    Number of Images (Positive Whole #)
                  </label>
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={imageCountInput}
                    onChange={(e) => setImageCountInput(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-cyan-500/40 bg-white dark:bg-slate-900 font-mono tabular-nums"
                  />
                </div>
                <div className="font-mono text-[11px] text-slate-700 dark:text-slate-200 space-y-0.5">
                  <div>
                    Units: <strong>{isImageCountValid ? Math.ceil(parsedImageCountRaw / 4) : 'Invalid'}</strong> (ceil(images / 4))
                  </div>
                  <div>Rate: Rs 50 per unit · No discount</div>
                </div>
                <div className="sm:text-right font-mono text-xs font-extrabold text-teal-700 dark:text-teal-300">
                  {isImageCountValid && matchedLivePreview
                    ? `Unit Rate: ${fmtInr(matchedLivePreview.unitSale)} · Line: ${fmtInr(matchedLivePreview.lineSale)}`
                    : 'Enter positive whole number >= 1'}
                </div>
              </div>
            )}

            {matchedProduct && matchedProductRule === 'video_over_300s' && (
              <div className="p-3.5 rounded-lg bg-indigo-500/10 border border-indigo-500/30 space-y-2.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-slate-800 dark:text-slate-100">
                    Clip Lengths (seconds) — Videos longer than 5 minutes in total cost double (&gt; 300s doubles base price, then 20% discount applied)
                  </div>
                  <button
                    type="button"
                    onClick={() => setClipLengthInputs((prev) => [...prev, '60'])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-600 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> Add Clip
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {clipLengthInputs.map((clipVal, idx) => (
                    <div key={idx} className="inline-flex items-center gap-1">
                      <input
                        type="number"
                        min={1}
                        step="1"
                        value={clipVal}
                        onChange={(e) =>
                          setClipLengthInputs((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                        }
                        placeholder="Seconds"
                        className="w-24 px-2.5 py-1.5 rounded-lg border border-indigo-500/40 bg-white dark:bg-slate-900 font-mono text-xs"
                      />
                      {clipLengthInputs.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setClipLengthInputs((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 rounded bg-red-500/15 text-red-600 dark:text-red-400 cursor-pointer"
                          title="Remove clip"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
                {areClipsValid && matchedLivePreview && (
                  <div className="font-mono text-[11px] text-indigo-800 dark:text-indigo-200 flex flex-wrap gap-4">
                    <span>
                      Total Length: <strong>{matchedLivePreview.totalSeconds}s</strong> (
                      {matchedLivePreview.isDoubled ? '> 300s (> 5 min): 2x Base Price' : '<= 300s (<= 5 min): Normal Base Price'})
                    </span>
                    <span>
                      Final Unit Price: <strong>{fmtInr(matchedLivePreview.unitSale)}</strong> (Line:{' '}
                      <strong>{fmtInr(matchedLivePreview.lineSale)}</strong>)
                    </span>
                  </div>
                )}
              </div>
            )}

            {/* Live Lookup Info Panel */}
            <div className="p-3 rounded-lg bg-teal-500/10 border border-teal-500/20 text-xs text-slate-800 dark:text-slate-200">
              {matchedProduct ? (
                <div className="space-y-1">
                  <div className="font-extrabold text-teal-800 dark:text-teal-300">
                    {matchedProduct.code} — {matchedProduct.name}
                    {matchedProduct.categoryName ? ` (${matchedProduct.categoryName})` : ''}
                  </div>
                  {matchedProduct.bio && (
                    <div className="text-[11px] text-slate-600 dark:text-slate-300">{matchedProduct.bio}</div>
                  )}
                  <div className="font-mono tabular-nums text-[11px]">
                    {matchedIsPriceNotSet ? (
                      <>
                        Original: Price on request | Discount: N/A | Final:{' '}
                        {matchedLivePreview && matchedLivePreview.unitSale > 0
                          ? fmtInr(matchedLivePreview.unitSale)
                          : 'Price on request'}
                      </>
                    ) : matchedIsPriceMissing ? (
                      <span className="font-bold text-rose-600 dark:text-rose-400">
                        Price missing — cannot be added until a valid positive price is set in Catalog.
                      </span>
                    ) : (
                      <>
                        Cost: {fmtInr(matchedLivePreview?.unitCost ?? matchedProduct.cost)} | Discount:{' '}
                        {(matchedLivePreview?.discountPct ?? matchedProduct.disc) === null
                          ? '0%'
                          : `${matchedLivePreview?.discountPct ?? matchedProduct.disc}%`}{' '}
                        | Discount amount:{' '}
                        {fmtInr(
                          Math.max(
                            0,
                            (matchedLivePreview?.unitCost ?? matchedProduct.cost) -
                              (matchedLivePreview?.unitSale ?? matchedProduct.sale)
                          )
                        )}{' '}
                        | Sale price: {fmtInr(matchedLivePreview?.unitSale ?? matchedProduct.sale)}
                      </>
                    )}
                  </div>
                  {matchedProduct.specialRule && (
                    <div className="text-[11px] text-teal-700 dark:text-teal-300 font-semibold">
                      Rule: {matchedProduct.specialRule}
                    </div>
                  )}
                  {matchedIsPriceNotSet && (
                    <div className="font-bold text-amber-700 dark:text-amber-300">
                      Price on request — enter the actual unit sale price above before adding.
                    </div>
                  )}
                </div>
              ) : (
                <span className="text-slate-600 dark:text-slate-400">
                  {productQuery.trim()
                    ? 'Product code not exact yet — pick one of the matching items below or verify code.'
                    : entryFeedback}
                </span>
              )}
            </div>

            {/* Quick Clickable Catalogue Pills for Fast Selection */}
            {filteredProductSuggestions.length > 0 && !matchedProduct && (
              <div className="flex flex-wrap gap-1.5">
                {filteredProductSuggestions.map((p) => {
                  const isUnset = Boolean(p.priceNotSet || p.pricingRule === 'price_not_set');
                  const isMissing = !isUnset && (Number(p.cost || 0) <= 0 || (p.pricingRule !== 'photo_per_4' && Number(p.sale || 0) <= 0));
                  return (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() => setProductQuery(p.code)}
                      className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-teal-500 text-[11px] font-mono text-slate-700 dark:text-slate-300 cursor-pointer"
                    >
                      <span className="font-bold text-teal-600 dark:text-teal-400">{p.code}</span> ·{' '}
                      {p.name.length > 34 ? `${p.name.slice(0, 32)}..` : p.name} (
                      {isUnset ? 'Price on request' : isMissing ? 'Price missing' : fmtInr(p.sale)})
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={matchedIsPriceMissing}
                onClick={handleAddItem}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add to Bill
              </button>
              <button
                type="button"
                onClick={() => {
                  setProductQuery('');
                  setQtyInput('1');
                  setCustomPriceInput('');
                  setImageCountInput('4');
                  setClipLengthInputs(['60']);
                  setEntryFeedback('Enter a product code.');
                }}
                className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
              >
                Clear Fields
              </button>
            </div>
              </>
            ) : (
              <div className="space-y-4 text-xs">
                {/* My usual items (localStorage chips — max 8 shown, pinned first then most used) */}
                {usualCustomChips.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      My usual items <span className="font-normal text-slate-400">(click to fill name, unit, rate &amp; MRP)</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {usualCustomChips.map((u) => (
                        <div
                          key={`${u.name}::${u.unitLabel}`}
                          className={`inline-flex items-center rounded-md border text-[11px] overflow-hidden ${
                            u.pinned
                              ? 'border-amber-500/50 bg-amber-500/10 text-slate-800 dark:text-slate-100'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => handleSelectUsualCustomItem(u)}
                            className="px-2.5 py-1 hover:bg-teal-500/10 text-left cursor-pointer"
                            title={`Fill ${u.name} (${u.unitLabel}) · Rs ${u.rate}`}
                          >
                            <span className="font-semibold">{u.name}</span>
                            <span className="ml-1.5 font-mono text-[10px] text-slate-500 dark:text-slate-400">
                              {u.unitLabel} · ₹{u.rate}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleTogglePinUsualCustomItem(u)}
                            className={`px-1.5 py-1 border-l border-slate-200 dark:border-slate-700 cursor-pointer ${
                              u.pinned
                                ? 'text-amber-500 hover:text-amber-600'
                                : 'text-slate-400 hover:text-amber-500'
                            }`}
                            title={u.pinned ? 'Unpin usual item' : 'Pin usual item'}
                            aria-label={u.pinned ? `Unpin ${u.name}` : `Pin ${u.name}`}
                          >
                            <Star className={`w-3 h-3 ${u.pinned ? 'fill-current' : ''}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveUsualCustomItem(u)}
                            className="px-1.5 py-1 border-l border-slate-200 dark:border-slate-700 text-slate-400 hover:text-red-500 cursor-pointer"
                            title="Remove from My usual items"
                            aria-label={`Remove ${u.name}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="sm:col-span-2 relative">
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Item name *
                    </label>
                    <input
                      type="text"
                      maxLength={120}
                      value={customItemName}
                      onFocus={() => setShowCustomNameSuggestions(true)}
                      onBlur={() => {
                        window.setTimeout(() => setShowCustomNameSuggestions(false), 120);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                          setShowCustomNameSuggestions(false);
                        }
                      }}
                      onChange={(e) => {
                        setCustomItemName(e.target.value);
                        setShowCustomNameSuggestions(true);
                        if (customFieldErrors.name) {
                          setCustomFieldErrors((prev) => ({ ...prev, name: '' }));
                        }
                      }}
                      placeholder="e.g. SanDisk 64 GB SD card (rental)"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    {showCustomNameSuggestions && customNameMatches.length > 0 && (
                      <div className="absolute z-20 left-0 right-0 mt-1 rounded-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 shadow-xl divide-y divide-slate-100 dark:divide-slate-800">
                        {customNameMatches.map((m) => (
                          <button
                            key={`${m.name}::${m.unitLabel}`}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              handleSelectUsualCustomItem(m);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-teal-50 dark:hover:bg-slate-800 flex items-center justify-between gap-2 text-xs cursor-pointer"
                          >
                            <span className="font-semibold text-slate-900 dark:text-white truncate">
                              {m.pinned && <span className="text-amber-500 mr-1">★</span>}
                              {m.name}
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                              {m.unitLabel} · ₹{m.rate}
                              {m.cost && m.cost > m.rate ? ` (MRP ₹${m.cost})` : ''}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                    {customFieldErrors.name && (
                      <p className="mt-1 text-[11px] text-red-600 dark:text-red-400 font-semibold">{customFieldErrors.name}</p>
                    )}
                  </div>

                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Unit type *
                    </label>
                    <select
                      value={customUnitSelect}
                      onChange={(e) => {
                        const selected = e.target.value;
                        setCustomUnitSelect(selected);
                        if (selected === CUSTOM_UNIT_TYPED_OPTION) {
                          setCustomUnitLabel('');
                        } else {
                          setCustomUnitLabel(selected);
                          syncRentalQuantityIfDay(selected, customRentalFrom, customRentalTo);
                        }
                        if (customFieldErrors.unitLabel) {
                          setCustomFieldErrors((prev) => ({ ...prev, unitLabel: '' }));
                        }
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    >
                      {CUSTOM_UNIT_PRESETS.map((unit) => (
                        <option key={unit} value={unit}>
                          {unit}
                        </option>
                      ))}
                      <option value={CUSTOM_UNIT_TYPED_OPTION}>{CUSTOM_UNIT_TYPED_OPTION}</option>
                    </select>
                    {customUnitSelect === CUSTOM_UNIT_TYPED_OPTION && (
                      <input
                        type="text"
                        maxLength={30}
                        value={customUnitLabel}
                        onChange={(e) => {
                          const val = e.target.value;
                          setCustomUnitLabel(val);
                          if (customFieldErrors.unitLabel) {
                            setCustomFieldErrors((prev) => ({ ...prev, unitLabel: '' }));
                          }
                          syncRentalQuantityIfDay(val, customRentalFrom, customRentalTo);
                        }}
                        placeholder="Type unit label..."
                        className="mt-2 w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    )}
                    {customFieldErrors.unitLabel && (
                      <p className="mt-1 text-[11px] text-red-600 dark:text-red-400 font-semibold">{customFieldErrors.unitLabel}</p>
                    )}
                  </div>

                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Quantity *
                    </label>
                    <input
                      type="number"
                      min={0.01}
                      max={100000}
                      step={0.01}
                      value={customQtyInput}
                      onChange={(e) => {
                        setCustomQtyInput(e.target.value);
                        if (customFieldErrors.qty) {
                          setCustomFieldErrors((prev) => ({ ...prev, qty: '' }));
                        }
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono tabular-nums"
                    />
                    {customFieldErrors.qty && (
                      <p className="mt-1 text-[11px] text-red-600 dark:text-red-400 font-semibold">{customFieldErrors.qty}</p>
                    )}
                  </div>

                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Rate per unit (₹) *
                    </label>
                    <input
                      type="number"
                      min={0.01}
                      max={10000000}
                      step="0.01"
                      value={customRateInput}
                      onChange={(e) => {
                        setCustomRateInput(e.target.value);
                        if (customFieldErrors.rate) {
                          setCustomFieldErrors((prev) => ({ ...prev, rate: '' }));
                        }
                      }}
                      placeholder="e.g. 50"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono tabular-nums"
                    />
                    {customFieldErrors.rate && (
                      <p className="mt-1 text-[11px] text-red-600 dark:text-red-400 font-semibold">{customFieldErrors.rate}</p>
                    )}
                  </div>

                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                      MRP / before discount (optional)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000000}
                      step="0.01"
                      value={customCostInput}
                      onChange={(e) => {
                        setCustomCostInput(e.target.value);
                        if (customFieldErrors.cost) {
                          setCustomFieldErrors((prev) => ({ ...prev, cost: '' }));
                        }
                      }}
                      placeholder="Optional original price"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono tabular-nums"
                    />
                    {customFieldErrors.cost && (
                      <p className="mt-1 text-[11px] text-red-600 dark:text-red-400 font-semibold">{customFieldErrors.cost}</p>
                    )}
                  </div>

                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Item ID / serial (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={customItemRefInput}
                      onChange={(e) => {
                        setCustomItemRefInput(e.target.value);
                        if (customFieldErrors.itemRef) {
                          setCustomFieldErrors((prev) => ({ ...prev, itemRef: '' }));
                        }
                      }}
                      placeholder="e.g. SD-014"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                    />
                    {customFieldErrors.itemRef && (
                      <p className="mt-1 text-[11px] text-red-600 dark:text-red-400 font-semibold">{customFieldErrors.itemRef}</p>
                    )}
                  </div>

                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Note (optional)
                    </label>
                    <input
                      type="text"
                      maxLength={200}
                      value={customNoteInput}
                      onChange={(e) => {
                        setCustomNoteInput(e.target.value);
                        if (customFieldErrors.configNote) {
                          setCustomFieldErrors((prev) => ({ ...prev, configNote: '' }));
                        }
                      }}
                      placeholder="Optional item note"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                    {customFieldErrors.configNote && (
                      <p className="mt-1 text-[11px] text-red-600 dark:text-red-400 font-semibold">{customFieldErrors.configNote}</p>
                    )}
                  </div>

                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Rental from (optional)
                    </label>
                    <input
                      type="date"
                      value={customRentalFrom}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomRentalFrom(val);
                        syncRentalQuantityIfDay(customUnitLabel, val, customRentalTo);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                    />
                  </div>

                  <div>
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Return by (optional)
                    </label>
                    <input
                      type="date"
                      value={customRentalTo}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomRentalTo(val);
                        syncRentalQuantityIfDay(customUnitLabel, customRentalFrom, val);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono"
                    />
                    {customFieldErrors.rentalTo && (
                      <p className="mt-1 text-[11px] text-red-600 dark:text-red-400 font-semibold">{customFieldErrors.rentalTo}</p>
                    )}
                  </div>

                  <div className="sm:col-span-2">
                    <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Refundable deposit in ₹ (optional)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={10000000}
                      step="0.01"
                      value={customDepositInput}
                      onChange={(e) => {
                        setCustomDepositInput(e.target.value);
                        if (customFieldErrors.depositAmount) {
                          setCustomFieldErrors((prev) => ({ ...prev, depositAmount: '' }));
                        }
                      }}
                      placeholder="e.g. 500"
                      className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono tabular-nums"
                    />
                    <p className="mt-1 text-[11px] text-slate-500">Shown on the bill only. Not added to the total.</p>
                    {customFieldErrors.depositAmount && (
                      <p className="mt-0.5 text-[11px] text-red-600 dark:text-red-400 font-semibold">{customFieldErrors.depositAmount}</p>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleAddCustomItem}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add to Bill
                  </button>
                  <button
                    type="button"
                    onClick={resetCustomFields}
                    className="px-4 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 text-xs font-semibold cursor-pointer"
                  >
                    Clear Fields
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Section 3: Bill Items & Totals */}
          <section className="rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800">
              3. Bill Items
            </h3>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/70 border-b border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 px-3 text-left font-bold">Code</th>
                    <th className="py-2.5 px-3 text-left font-bold">Product / Service</th>
                    <th className="py-2.5 px-3 text-right font-bold">Qty</th>
                    <th className="py-2.5 px-3 text-right font-bold">Cost</th>
                    <th className="py-2.5 px-3 text-right font-bold">Discount %</th>
                    <th className="py-2.5 px-3 text-right font-bold">Discount ₹</th>
                    <th className="py-2.5 px-3 text-right font-bold">Sale Price</th>
                    <th className="py-2.5 px-3 text-right font-bold">Line Total</th>
                    <th className="py-2.5 px-3 text-right font-bold">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-mono tabular-nums">
                  {items.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="py-6 text-center font-sans text-slate-500">
                        No items added yet. Select or search a product/service above.
                      </td>
                    </tr>
                  ) : (
                    items.map((item, idx) => (
                      <tr key={`${item.code || 'custom'}-${idx}`} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                        <td className="py-2.5 px-3 font-bold text-teal-700 dark:text-teal-400">{item.code || ''}</td>
                        <td className="py-2.5 px-3 font-sans font-medium text-slate-800 dark:text-slate-200">
                          <div>{item.name}</div>
                          {item.configNote && (
                            <div className="text-[11px] font-mono text-teal-600 dark:text-teal-400">{item.configNote}</div>
                          )}
                          {(item.isCustom || !item.code) && (
                            <div className="mt-0.5 space-y-0.5">
                              <div className="text-[11px] font-mono text-slate-600 dark:text-slate-300">
                                {getCustomRateLineText(item)}
                              </div>
                              {getCustomDetailSubLines(item).map((subLine, sIdx) => (
                                <div key={sIdx} className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                                  {subLine}
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(idx, -1)}
                              className="w-5 h-5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold cursor-pointer"
                            >
                              -
                            </button>
                            <span className="min-w-6 px-1 text-center font-bold">{item.qty}</span>
                            <button
                              type="button"
                              onClick={() => handleUpdateQty(idx, 1)}
                              className="w-5 h-5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-bold cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right">{fmtInr(item.cost)}</td>
                        <td className="py-2.5 px-3 text-right">{item.disc === null ? 'N/A' : `${item.disc}%`}</td>
                        <td className="py-2.5 px-3 text-right">{fmtInr(item.discAmt)}</td>
                        <td className="py-2.5 px-3 text-right">{fmtInr(item.sale)}</td>
                        <td className="py-2.5 px-3 text-right font-bold">{fmtInr(fromPaise(getLineSalePaise(item)))}</td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleRemoveItem(idx)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-red-600/15 text-red-600 dark:text-red-400 hover:bg-red-600 hover:text-white font-sans font-bold cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            <div className="max-w-md ml-auto rounded-2xl bg-[#141418] border border-white/10 p-5 shadow-2xl text-slate-100">
              <h4 className="font-display font-bold text-lg text-white pb-3.5 border-b border-white/10 leading-snug">
                Order Receipt Summary
              </h4>

              <div className="space-y-2.5 py-3.5 text-[13px]">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-stone-300">Original Items Subtotal (Non-Discounted)</span>
                  <span className="font-mono font-bold text-white tabular-nums shrink-0 text-right">
                    {formatNoCommaRupees(calc.grossSubtotal)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="font-bold text-emerald-400">Catalog Discount Savings</span>
                  <span className="font-mono font-bold text-emerald-400 tabular-nums shrink-0 text-right">
                    -{formatNoCommaRupees(calc.catalogDiscount)}
                  </span>
                </div>
              </div>

              <div className="border-t border-white/10" />

              <div className="space-y-2.5 py-3.5 text-[13px]">
                <div className="flex items-center justify-between gap-4">
                  <span className="text-stone-300">Subtotal After Discount</span>
                  <span className="font-mono text-stone-200 tabular-nums shrink-0 text-right">
                    {formatNoCommaRupees(calc.netSubtotal)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-stone-300">
                    Mandatory Service Fee{calc.serviceFeeCode ? ` (${calc.serviceFeeCode})` : ''}
                  </span>
                  <span className="font-mono text-stone-200 tabular-nums shrink-0 text-right">
                    +{formatNoCommaRupees(calc.serviceFee)}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <span className="text-stone-300">Round-Off Amount</span>
                  <span className="font-mono text-stone-200 tabular-nums shrink-0 text-right">
                    {formatSignedRoundOff(calc.roundOff)}
                  </span>
                </div>
              </div>

              <div className="border-t border-white/10" />

              <div className="pt-4 flex items-center justify-between gap-4">
                <span className="font-bold text-[15px] text-white">Final Total Payable</span>
                <span className="font-mono font-black text-2xl text-[#ff5a1f] tabular-nums shrink-0 text-right leading-none">
                  {formatNoCommaRupees(calc.total)}
                </span>
              </div>
            </div>
          </section>

          {/* Section 4: Payment & Novo Points */}
          <section className="rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800">
              4. Payment &amp; Novo Points
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Payment Method</label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option>UPI</option>
                  <option>Bank Transfer</option>
                  <option>Cash</option>
                  <option>Debit/Credit Card</option>
                  <option>Other</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Payment Status</label>
                <select
                  value={paymentStatus}
                  onChange={(e) => {
                    const next = e.target.value as 'Paid' | 'Partially Paid' | 'Unpaid';
                    setPaymentStatus(next);
                    setAmountPaidEdited(false);
                    if (next === 'Paid') setAmountPaidInput(calc.total.toFixed(2));
                    if (next === 'Unpaid') setAmountPaidInput('0');
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                >
                  <option value="Paid">Paid</option>
                  <option value="Partially Paid">Partially Paid</option>
                  <option value="Unpaid">Unpaid</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Amount Paid (₹) · <span className="font-mono text-amber-600">Due: {fmtInr(balanceDue)}</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={amountPaidInput}
                  onChange={(e) => {
                    setAmountPaidEdited(true);
                    setAmountPaidInput(e.target.value);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono tabular-nums"
                />
              </div>
              <div>
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Customer Points Balance {pointsLookupLoading ? '(checking...)' : ''}
                </label>
                <input
                  readOnly
                  value={effectivePointsBalance}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 font-mono font-bold tabular-nums"
                />
              </div>
              <div className="sm:col-span-2 lg:col-span-2">
                <label className="block font-bold text-slate-600 dark:text-slate-300 mb-1">Points Earned on This Bill</label>
                <input
                  readOnly
                  value={calc.earned}
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 font-mono font-bold text-teal-600 dark:text-teal-400 tabular-nums"
                />
              </div>
            </div>

            <div className="p-3 rounded-lg bg-teal-500/10 border border-teal-500/20 text-xs text-slate-700 dark:text-slate-300 flex items-start gap-2">
              <Sparkles className="w-4 h-4 text-teal-600 shrink-0 mt-0.5" />
              <div>
                <div>
                  Earn 1 point per ₹10 on Final Total Payable. Points expire one year after earning.
                </div>
                <div className="text-[11px] font-semibold mt-1 text-teal-700 dark:text-teal-300">
                  {customerKey || selectedCustomerId
                    ? `Available unexpired Novo Points for this client: ${effectivePointsBalance} pts`
                    : 'Enter customer phone or email (or select CRM client) to load unexpired Novo Points.'}
                </div>
              </div>
            </div>
          </section>

          {/* Section 5: Notes & Generate Actions */}
          <section className="rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white pb-3 border-b border-slate-100 dark:border-slate-800">
              5. Notes &amp; Generate
            </h3>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                Invoice Notes (optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Delivery details, render deliverables, additional information..."
                className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleGeneratePreview}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5" /> Generate Bill Preview
              </button>

              {canManage && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveInvoice()}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-teal-700 hover:bg-slate-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>{isOfflineMode ? 'Save to Offline Queue' : busy ? 'Saving...' : 'Save Invoice'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5 text-teal-600" /> Download PDF
              </button>

              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5 text-teal-600" /> Print / Save PDF
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => {
                    if (items.length === 0) {
                      executeReset();
                    } else {
                      setConfirmReset(true);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold cursor-pointer"
                >
                  <FilePlus2 className="w-3.5 h-3.5" /> New Bill
                </button>
              ) : (
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-amber-500/15 border border-amber-500/30 text-xs">
                  <span className="font-bold text-amber-800 dark:text-amber-300">Clear current bill items?</span>
                  <button
                    type="button"
                    onClick={executeReset}
                    className="px-2.5 py-1 rounded bg-red-600 text-white font-bold cursor-pointer"
                  >
                    Yes, Clear
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2.5 py-1 rounded bg-slate-200 dark:bg-slate-800 font-semibold cursor-pointer"
                  >
                    Keep
                  </button>
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* PREVIEW / PRINT SHEET */}
      {viewMode === 'preview' && previewInvoice && (
        <div className="space-y-4">
          <div className="no-print flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setViewMode('editor')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-bold cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Editor
              </button>
              {previewInvoice.isOfflinePending && (
                <span className="px-2.5 py-1 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-xs font-bold">
                  Offline Queued · Pending Sync
                </span>
              )}
              {previewInvoice.id && !previewInvoice.isOfflinePending && (
                <span className="px-2.5 py-1 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                  Saved in Central DB
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canManage && !previewInvoice.id && !previewInvoice.isOfflinePending && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleSaveInvoice()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 text-white text-xs font-bold cursor-pointer"
                >
                  <Save className="w-3.5 h-3.5" /> {isOfflineMode ? 'Save Offline' : 'Save Invoice'}
                </button>
              )}
              <button
                type="button"
                onClick={handleDownloadPdf}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Download PDF
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Print / Save PDF
              </button>
              <button
                type="button"
                onClick={executeReset}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                <FilePlus2 className="w-3.5 h-3.5" /> New Bill
              </button>
            </div>
          </div>

          {/* Crisp Light-Paper Official Invoice Surface */}
          <div
            id="novo-invoice-preview-sheet"
            data-preserve-white="true"
            className="invoice-print-surface bg-white text-slate-900 border border-slate-200 rounded-xl p-6 md:p-8 shadow-sm max-w-4xl mx-auto"
          >
            {/* Brand Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
              <div className="flex items-start gap-4">
                <img
                  src="/brand-logo.svg"
                  alt="Novo Productions"
                  className="w-20 h-20 object-contain rounded-lg border border-slate-100 bg-white p-1 shrink-0"
                />
                <div>
                  <h1 className="text-xl font-extrabold text-[#159e98] tracking-tight">
                    {studioSettings.billing_brand_name || 'NOVO PRODUCTIONS'}
                  </h1>
                  <div className="text-xs font-bold text-slate-800">
                    {studioSettings.billing_brand_tagline || 'Video Editing & Creative Services'}
                  </div>
                  <div className="text-[11px] text-slate-600 mt-1 space-y-0.5 leading-snug">
                    <div>{studioSettings.billing_brand_phone}</div>
                    <div>{studioSettings.billing_brand_email}</div>
                    <div>{studioSettings.billing_brand_address}</div>
                    {studioSettings.billing_gstin && (
                      <div className="font-mono font-semibold">GSTIN: {studioSettings.billing_gstin}</div>
                    )}
                  </div>
                </div>
              </div>

              <div className="sm:text-right shrink-0">
                <div className="text-2xl font-extrabold text-[#12343b] tracking-wide">INVOICE</div>
                <div className="text-sm font-mono font-bold text-slate-900 mt-1">{previewInvoice.invoiceNumber}</div>
                <div className="text-xs text-slate-600 mt-0.5">Date: {previewInvoice.invoiceDate}</div>
              </div>
            </div>

            {/* Bill To */}
            <div className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3">
              <div>
                <div className="text-[11px] uppercase font-bold tracking-wider text-slate-500">Bill To</div>
                <div className="text-sm font-extrabold text-slate-900 mt-0.5">{previewInvoice.clientName}</div>
                {previewInvoice.clientPhone && (
                  <div className="text-xs text-slate-700 font-mono">{previewInvoice.clientPhone}</div>
                )}
                {previewInvoice.clientEmail && (
                  <div className="text-xs text-slate-700">{previewInvoice.clientEmail}</div>
                )}
              </div>
              <div className="sm:text-right text-xs text-slate-700 space-y-0.5">
                <div>
                  Payment: <span className="font-bold">{previewInvoice.paymentMethod}</span>
                </div>
                <div>
                  Status: <span className="font-bold">{previewInvoice.paymentStatus}</span>
                </div>
                <div>
                  Novo Points earned: <span className="font-mono font-bold text-[#159e98]">{previewInvoice.calc.earned}</span>
                </div>
              </div>
            </div>

            {/* Itemized Table */}
            <div className="overflow-x-auto my-2">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-[#edf6f5] text-[#26494d] border-y border-slate-200">
                    <th className="py-2 px-2.5 text-left font-bold">Code</th>
                    <th className="py-2 px-2.5 text-left font-bold">Description</th>
                    <th className="py-2 px-2.5 text-right font-bold">Qty</th>
                    <th className="py-2 px-2.5 text-right font-bold">Cost</th>
                    <th className="py-2 px-2.5 text-right font-bold">Disc %</th>
                    <th className="py-2 px-2.5 text-right font-bold">Disc ₹</th>
                    <th className="py-2 px-2.5 text-right font-bold">Sale</th>
                    <th className="py-2 px-2.5 text-right font-bold">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 font-mono tabular-nums">
                  {previewInvoice.items.map((x, i) => (
                    <tr key={`${x.code || 'custom'}-${i}`}>
                      <td className="py-2 px-2.5 font-bold">{x.code || ''}</td>
                      <td className="py-2 px-2.5 font-sans">
                        <div>{x.name}</div>
                        {x.configNote && (
                          <div className="text-[10px] font-mono text-slate-500">{x.configNote}</div>
                        )}
                        {(x.isCustom || !x.code) && (
                          <div className="mt-0.5 space-y-0.5">
                            <div className="text-[10px] font-mono text-slate-700">
                              {getCustomRateLineText(x)}
                            </div>
                            {getCustomDetailSubLines(x).map((subLine, sIdx) => (
                              <div key={sIdx} className="text-[10px] font-mono text-slate-500">
                                {subLine}
                              </div>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="py-2 px-2.5 text-right">{x.qty}</td>
                      <td className="py-2 px-2.5 text-right">{fmtInr(x.cost)}</td>
                      <td className="py-2 px-2.5 text-right">{x.disc === null ? 'N/A' : `${x.disc}%`}</td>
                      <td className="py-2 px-2.5 text-right">{fmtInr(x.discAmt)}</td>
                      <td className="py-2 px-2.5 text-right">{fmtInr(x.sale)}</td>
                      <td className="py-2 px-2.5 text-right font-bold">{fmtInr(fromPaise(getLineSalePaise(x)))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Totals Breakdown */}
            <div className="max-w-sm ml-auto mt-5 space-y-1.5 text-xs">
              {previewInvoice.calc.gst > 0 ||
              previewInvoice.calc.extra > 0 ||
              previewInvoice.calc.pointDiscount > 0 ||
              (previewInvoice.items.length > 0 &&
                previewInvoice.calc.grossSubtotal <= 0 &&
                previewInvoice.calc.subtotal > 0) ? (
                <>
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span>Subtotal:</span>
                    <span className="font-mono font-bold tabular-nums">{fmtInr(previewInvoice.calc.subtotal)}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span>Extra discount:</span>
                    <span className="font-mono font-bold tabular-nums">{fmtInr(previewInvoice.calc.extra)}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span>GST ({previewInvoice.gstRate}%):</span>
                    <span className="font-mono font-bold tabular-nums">{fmtInr(previewInvoice.calc.gst)}</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span>Points redeemed ({previewInvoice.calc.redeem}):</span>
                    <span className="font-mono font-bold tabular-nums">-{fmtInr(previewInvoice.calc.pointDiscount)}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b-2 border-slate-300 text-base font-extrabold text-[#07877f]">
                    <span>Grand Total:</span>
                    <span className="font-mono tabular-nums">{fmtInr(previewInvoice.calc.total)}</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span>Original Items Subtotal (Non-Discounted)</span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatNoCommaRupees(previewInvoice.calc.grossSubtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200 text-emerald-700 font-bold">
                    <span>Catalog Discount Savings</span>
                    <span className="font-mono font-bold tabular-nums">
                      -{formatNoCommaRupees(previewInvoice.calc.catalogDiscount)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span>Subtotal After Discount</span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatNoCommaRupees(previewInvoice.calc.netSubtotal)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span>
                      Mandatory Service Fee
                      {previewInvoice.calc.serviceFeeCode ? ` (${previewInvoice.calc.serviceFeeCode})` : ''}
                    </span>
                    <span className="font-mono font-bold tabular-nums">
                      +{formatNoCommaRupees(previewInvoice.calc.serviceFee)}
                    </span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-200">
                    <span>Round-Off Amount</span>
                    <span className="font-mono font-bold tabular-nums">
                      {formatSignedRoundOff(previewInvoice.calc.roundOff)}
                    </span>
                  </div>
                  <div className="flex justify-between py-2 border-b-2 border-slate-300 text-base font-extrabold text-[#07877f]">
                    <span>Final Total Payable</span>
                    <span className="font-mono tabular-nums">
                      {formatNoCommaRupees(previewInvoice.calc.total)}
                    </span>
                  </div>
                </>
              )}
              <div className="flex justify-between py-1">
                <span>Amount paid:</span>
                <span className="font-mono font-bold tabular-nums">{formatNoCommaRupees(previewInvoice.amountPaid)}</span>
              </div>
              <div className="flex justify-between py-1">
                <span>Balance due:</span>
                <span className="font-mono font-bold tabular-nums">{formatNoCommaRupees(previewInvoice.balanceDue)}</span>
              </div>
            </div>

            {/* Footer Notes & Signature */}
            <div className="mt-6 pt-4 border-t border-slate-200 text-xs text-slate-700 space-y-2">
              <div>
                <span className="font-bold">Notes:</span> {previewInvoice.notes || '—'}
              </div>
              <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-6 pt-6">
                <div className="font-semibold text-slate-800">
                  {studioSettings.billing_footer_note || 'Thank you for choosing Novo Productions!'}
                </div>
                <div className="text-right font-semibold text-slate-800">
                  Authorised Signature _________________________
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
