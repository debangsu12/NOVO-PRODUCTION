import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShoppingBag,
  X,
  Plus,
  Minus,
  Trash2,
  ArrowRight,
  ArrowLeft,
  ShieldCheck,
  Search,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  User,
  LogOut,
  AlertCircle,
  Lock,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import {
  PRODUCT_CATALOG,
  findRenewedCatalogProduct,
  stripCatalogCodePrefix,
  parsePositivePrice,
  calculateProductLinePricing,
  round2,
  formatNoCommaRupees,
  formatSignedRoundOff,
} from '../data/productsData';
import { isServiceFeeProduct } from '../data/productsData';
import { ProductItem, CartItem } from '../types/product';
import { generateHtmlInvoice } from '../lib/invoiceDispatcher';
import { sendBookingAlert, sendCustomerInvoiceEmail } from '../lib/emailService';
import { validateEmail, validatePhone } from '../lib/security';
import {
  storeApi,
  getCustomerToken,
  setCustomerToken,
  type DeliveryMethod,
  type NoticePayload,
  type SubscriptionPlan,
} from '../lib/storeApi';
import { DeliveryMethodSvg, CartCategoryIcon } from './checkout/DeliveryIcons';
import { CheckoutSummaryPanel, type SummaryQuote } from './checkout/CheckoutSummaryPanel';
import { NoticeModal } from './NoticeModal';

interface CartDrawerProps {
  onNavigateToCatalog?: () => void;
  onOpenBooking?: (initialScope?: string) => void;
}

const DRAFT_STORAGE_KEY = 'novo_checkout_draft_v1';

interface CheckoutDraft {
  step: 1 | 2 | 3;
  deliveryMethodCode: string;
  deliveryOptionCode: string;
  couponCode: string;
  paymentMethod: 'UPI' | 'BankTransfer' | 'Cash' | 'Other';
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  shippingAddress: {
    line1: string;
    line2: string;
    city: string;
    state: string;
    postalCode: string;
    country: string;
  };
  notes: string;
}

const EMPTY_DRAFT: CheckoutDraft = {
  step: 1,
  deliveryMethodCode: '',
  deliveryOptionCode: '',
  couponCode: '',
  paymentMethod: 'UPI',
  clientName: '',
  clientEmail: '',
  clientPhone: '',
  shippingAddress: {
    line1: '',
    line2: '',
    city: '',
    state: '',
    postalCode: '',
    country: 'India',
  },
  notes: '',
};

function loadSessionDraft(): CheckoutDraft {
  try {
    const raw = sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return EMPTY_DRAFT;
    const parsed = JSON.parse(raw);
    return {
      ...EMPTY_DRAFT,
      ...parsed,
      step: parsed?.step === 2 || parsed?.step === 3 ? parsed.step : 1,
      shippingAddress: {
        ...EMPTY_DRAFT.shippingAddress,
        ...(parsed?.shippingAddress || {}),
      },
    };
  } catch {
    return EMPTY_DRAFT;
  }
}

interface ConfirmedSnapshot {
  orderNumber: string;
  invoiceNumber: string;
  customerCode?: string | null;
  subscriptions?: Array<{
    subscriptionCode: string;
    tokenNumber: string;
    planName: string;
    periodDays: number;
    status: string;
  }>;
  paymentStatus: string;
  paymentPendingMessage: string;
  deliveryMethodName: string;
  deliveryOptionLabel: string;
  shippingCharge: number;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  addressText: string;
  notes: string;
  itemsSnapshot: CartItem[];
  quote: SummaryQuote;
  htmlInvoice: string;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({ onNavigateToCatalog }) => {
  const {
    cart,
    totalCount,
    cartTotals,
    isCartOpen,
    openCart,
    closeCart,
    updateQuantity,
    updateItemConfig,
    removeFromCart,
    clearCartSilently,
    addToCartSilently,
  } = useCart();

  // Optional single-plan Subscription checkout mode (qty = 1, requires signed-in customer)
  const [subscriptionPlan, setSubscriptionPlan] = useState<SubscriptionPlan | null>(null);

  const [catalogList, setCatalogList] = useState<ProductItem[]>(PRODUCT_CATALOG);
  const [searchCode, setSearchCode] = useState('');
  const [quickQty, setQuickQty] = useState(1);
  const [quickAddError, setQuickAddError] = useState('');
  const [expandedAbout, setExpandedAbout] = useState<Record<string, boolean>>({});

  // Wizard State (persisted in sessionStorage only — never localStorage)
  const initialDraft = useMemo(() => loadSessionDraft(), []);
  const [step, setStep] = useState<1 | 2 | 3>(initialDraft.step);
  const [subStep, setSubStep] = useState<'form' | 'review'>('form');
  const [deliveryMethods, setDeliveryMethods] = useState<DeliveryMethod[]>([]);
  const [deliveryLoading, setDeliveryLoading] = useState(false);
  const [deliveryMethodCode, setDeliveryMethodCode] = useState(initialDraft.deliveryMethodCode);
  const [deliveryOptionCode, setDeliveryOptionCode] = useState(initialDraft.deliveryOptionCode);

  const [notice, setNotice] = useState<NoticePayload | null>(null);
  const [noticeModalOpen, setNoticeModalOpen] = useState(false);

  const [clientName, setClientName] = useState(initialDraft.clientName);
  const [clientEmail, setClientEmail] = useState(initialDraft.clientEmail);
  const [clientPhone, setClientPhone] = useState(initialDraft.clientPhone);
  const [shippingAddress, setShippingAddress] = useState(initialDraft.shippingAddress);
  const [notes, setNotes] = useState(initialDraft.notes);
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'BankTransfer' | 'Cash' | 'Other'>(
    initialDraft.paymentMethod
  );

  // Privacy Consent checkboxes — ALWAYS start unchecked
  const [consentAccepted, setConsentAccepted] = useState(false);
  const [marketingOptIn, setMarketingOptIn] = useState(false);
  const [declinedMessage, setDeclinedMessage] = useState('');

  // Coupon & Server Quote
  const [couponInput, setCouponInput] = useState(initialDraft.couponCode);
  const [appliedCouponCode, setAppliedCouponCode] = useState(initialDraft.couponCode);
  const [couponError, setCouponError] = useState('');
  const [serverQuote, setServerQuote] = useState<SummaryQuote | null>(null);
  const [quoteError, setQuoteError] = useState('');

  // Customer Portal Auth inline panel
  const [signedInUser, setSignedInUser] = useState<{ id: string; fullName: string; email: string; phone?: string } | null>(null);
  const [authPanelOpen, setAuthPanelOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authForm, setAuthForm] = useState({ fullName: '', email: '', phone: '', password: '' });
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  // Submission & Confirmation State
  const [clientRequestId, setClientRequestId] = useState(() =>
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
  );
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [confirmedOrder, setConfirmedOrder] = useState<ConfirmedSnapshot | null>(null);
  const [showInvoiceHtmlModal, setShowInvoiceHtmlModal] = useState(false);

  // Summary actions & mobile toggle
  const [summaryCopied, setSummaryCopied] = useState(false);
  const [actionNotice, setActionNotice] = useState('');
  const [allActionsChecked, setAllActionsChecked] = useState(false);
  const [emailInput, setEmailInput] = useState('');
  const [emailStatus, setEmailStatus] = useState<{ state: 'idle' | 'sending' | 'sent' | 'error'; message: string }>({
    state: 'idle',
    message: '',
  });
  const [mobileSummaryOpen, setMobileSummaryOpen] = useState(false);

  // Drawer mount animation
  const [isClosing, setIsClosing] = useState(false);
  const [shouldRender, setShouldRender] = useState(isCartOpen);

  // Sync draft to sessionStorage only (NO PII in localStorage)
  useEffect(() => {
    if (confirmedOrder) return;
    try {
      const draft: CheckoutDraft = {
        step,
        deliveryMethodCode,
        deliveryOptionCode,
        couponCode: appliedCouponCode,
        paymentMethod,
        clientName,
        clientEmail,
        clientPhone,
        shippingAddress,
        notes,
      };
      sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // ignore storage errors
    }
  }, [
    confirmedOrder,
    step,
    deliveryMethodCode,
    deliveryOptionCode,
    appliedCouponCode,
    paymentMethod,
    clientName,
    clientEmail,
    clientPhone,
    shippingAddress,
    notes,
  ]);

  // Keep right-hand email input synced if clientEmail changes and user hasn't typed a separate one
  useEffect(() => {
    if (clientEmail && !emailInput) {
      setEmailInput(clientEmail);
    }
  }, [clientEmail, emailInput]);

  // Listen for Subscription Plan checkout trigger from Customer Portal
  useEffect(() => {
    const onSubCheckout = (ev: Event) => {
      const custom = ev as CustomEvent<SubscriptionPlan>;
      const plan = custom.detail;
      if (!plan || !plan.id) return;
      setSubscriptionPlan(plan);
      setConfirmedOrder(null);
      setServerQuote(null);
      setAppliedCouponCode('');
      setCouponInput('');
      setDeliveryMethodCode('normal_sharing');
      setDeliveryOptionCode('');
      setConsentAccepted(false);
      setMarketingOptIn(false);
      setCheckoutError('');
      setSubStep('form');
      setStep(3);
      openCart();
    };
    window.addEventListener('novo-checkout-subscription', onSubCheckout);
    return () => window.removeEventListener('novo-checkout-subscription', onSubCheckout);
  }, [openCart]);

  // Fetch products, delivery methods, notice, and customer session when cart opens
  useEffect(() => {
    if (isCartOpen) {
      setShouldRender(true);
      setIsClosing(false);

      storeApi
        .getProducts()
        .then((res) => {
          if (!Array.isArray(res.products) || res.products.length === 0) return;
          const mapped: ProductItem[] = [];
          for (const p of res.products) {
            const code = stripCatalogCodePrefix(p.product_code || p.code || p.sku);
            if (!code) continue;
            const ref = findRenewedCatalogProduct(code);
            if ((ref && !ref.storefrontVisible) || isServiceFeeProduct(ref) || isServiceFeeProduct(p)) continue;
            const pricingRule = p.pricingRule || ref?.pricingRule || 'fixed';
            const priceNotSet = Boolean(p.priceNotSet ?? (pricingRule === 'price_not_set'));
            const parsedCost = parsePositivePrice(p.regular_price ?? p.mrp ?? p.cost);
            const parsedSale = parsePositivePrice(p.sale_price ?? p.base_price ?? p.sale);
            const cost = priceNotSet ? 0 : (parsedCost ?? (ref && ref.cost > 0 ? ref.cost : 0));
            const sale = priceNotSet ? 0 : (parsedSale ?? (ref && ref.sale > 0 ? ref.sale : 0));
            const rawDisc = p.discount_pct ?? p.discount_percent;
            const discountPct = priceNotSet
              ? null
              : p.discountNull
                ? null
                : typeof rawDisc === 'number' && Number.isFinite(rawDisc)
                  ? round2(rawDisc)
                  : cost > 0 && sale > 0 && sale < cost
                    ? round2(((cost - sale) / cost) * 100)
                    : ref?.discountPct ?? null;
            mapped.push({
              sl: Number(p.sortOrder ?? ref?.sl ?? mapped.length + 1),
              code,
              name: String(p.name || ref?.name || code),
              cost,
              discountPct,
              discount_pct: priceNotSet ? 'Not set' : discountPct && discountPct > 0 ? `${discountPct}%` : '0%',
              sale,
              category: String(p.category_name || ref?.category || 'Services'),
              categoryId: String(p.category_id || ref?.categoryId || 'cat_services'),
              group: ref?.group || 'services',
              cardLine: String(p.cardLine || p.short_description || ref?.cardLine || ''),
              bio: String(p.about || p.detailed_description || ref?.bio || ''),
              description: String(p.about || p.detailed_description || ref?.bio || ''),
              whatYouGet:
                Array.isArray(p.whatYouGet) && p.whatYouGet.length > 0
                  ? (p.whatYouGet as string[])
                  : ref?.whatYouGet || [],
              pricingRule,
              priceNotSet,
              specialRule:
                p.specialRule !== undefined && p.specialRule !== ''
                  ? String(p.specialRule)
                  : ref?.specialRule,
              storefrontVisible: true,
              isService: Boolean(p.is_service ?? ref?.isService ?? true),
            });
          }
          if (mapped.length > 0) setCatalogList(mapped);
        })
        .catch(() => {});

      setDeliveryLoading(true);
      storeApi
        .getDeliveryMethods()
        .then((res) => setDeliveryMethods(res.methods || []))
        .catch(() => {})
        .finally(() => setDeliveryLoading(false));

      storeApi
        .getNotice()
        .then((res) => setNotice(res))
        .catch(() => {});

      if (getCustomerToken()) {
        storeApi
          .me()
          .then((res) => {
            if (res.user) {
              setSignedInUser(res.user);
              setClientName((prev) => prev || res.user.fullName || '');
              setClientEmail((prev) => prev || res.user.email || '');
              setClientPhone((prev) => prev || res.user.phone || '');
            }
          })
          .catch(() => {});
      }
    } else if (shouldRender) {
      setIsClosing(true);
      const timer = window.setTimeout(() => {
        setShouldRender(false);
        setIsClosing(false);
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [isCartOpen, shouldRender]);

  // Live server quote recalculation whenever cart, subscription plan, delivery method/option, or coupon changes
  const refreshServerQuote = useCallback(async () => {
    if ((cart.length === 0 && !subscriptionPlan) || confirmedOrder) return;
    setQuoteError('');
    try {
      const itemsPayload = subscriptionPlan
        ? [{ itemType: 'subscription', planId: subscriptionPlan.id, quantity: 1 }]
        : cart.map((item) => ({
            productCode: item.product.code,
            quantity: item.quantity,
            ...(item.config?.imageCount !== undefined ? { imageCount: item.config.imageCount } : {}),
            ...(item.config?.clipLengths !== undefined ? { clipLengths: item.config.clipLengths } : {}),
          }));
      const q = await storeApi.getCheckoutQuote({
        couponCode: appliedCouponCode,
        deliveryMethodCode: deliveryMethodCode || (subscriptionPlan ? 'normal_sharing' : undefined),
        deliveryOptionCode: deliveryOptionCode || undefined,
        items: itemsPayload,
      });
      setServerQuote(q);
    } catch (err) {
      setQuoteError(err instanceof Error ? err.message : 'Unable to refresh quote.');
    }
  }, [cart, subscriptionPlan, confirmedOrder, appliedCouponCode, deliveryMethodCode, deliveryOptionCode]);

  useEffect(() => {
    if (!isCartOpen || (cart.length === 0 && !subscriptionPlan) || confirmedOrder) return;
    const t = window.setTimeout(() => {
      refreshServerQuote();
    }, 120);
    return () => clearTimeout(t);
  }, [isCartOpen, cart, subscriptionPlan, confirmedOrder, refreshServerQuote]);

  // Selected delivery method object
  const selectedMethod = useMemo(
    () => deliveryMethods.find((m) => m.code === deliveryMethodCode) || null,
    [deliveryMethods, deliveryMethodCode]
  );
  const selectedOption = useMemo(
    () => selectedMethod?.options.find((o) => o.optionCode === deliveryOptionCode) || null,
    [selectedMethod, deliveryOptionCode]
  );

  const isDeliverySelectionValid = useMemo(() => {
    if (subscriptionPlan && (!deliveryMethodCode || deliveryMethodCode === 'normal_sharing')) {
      return true;
    }
    if (!selectedMethod || !selectedMethod.available) return false;
    if (selectedMethod.options.length > 0) {
      return Boolean(selectedOption && selectedOption.available);
    }
    return true;
  }, [subscriptionPlan, deliveryMethodCode, selectedMethod, selectedOption]);

  // Fallback local quote while initial server quote loads
  const activeQuote: SummaryQuote = useMemo(() => {
    if (confirmedOrder) return confirmedOrder.quote;
    if (serverQuote) return serverQuote;
    if (subscriptionPlan) {
      return {
        grossSubtotal: subscriptionPlan.priceRupees,
        catalogDiscount: 0,
        saleSubtotal: subscriptionPlan.priceRupees,
        couponCode: appliedCouponCode,
        couponDiscount: 0,
        netAfterCoupon: subscriptionPlan.priceRupees,
        transactionAmount: subscriptionPlan.priceRupees,
        serviceFee: 0,
        serviceFeeCode: 'SERVICE_CHARGE',
        shippingCharge: 0,
        deliveryMethodName: selectedMethod?.name || 'Normal Sharing',
        deliveryOptionLabel: selectedOption?.label || '',
        roundOff: 0,
        finalTotal: subscriptionPlan.priceRupees,
        novoCredits: Math.floor(Math.floor(subscriptionPlan.priceRupees) / 10),
      };
    }
    return {
      grossSubtotal: cartTotals.grossSubtotal,
      catalogDiscount: cartTotals.totalDiscount,
      saleSubtotal: cartTotals.netSubtotal,
      couponCode: appliedCouponCode,
      couponDiscount: 0,
      netAfterCoupon: cartTotals.netSubtotal,
      transactionAmount: cartTotals.netSubtotal,
      serviceFee: cartTotals.serviceFee,
      serviceFeeCode: 'SERVICE_CHARGE',
      shippingCharge: 0,
      deliveryMethodName: selectedMethod?.name || '',
      deliveryOptionLabel: selectedOption?.label || '',
      roundOff: cartTotals.roundOff,
      finalTotal: cartTotals.finalTotal,
      novoCredits: cartTotals.novoCredits,
    };
  }, [confirmedOrder, serverQuote, subscriptionPlan, cartTotals, appliedCouponCode, selectedMethod, selectedOption]);

  const tryQuickAddByCode = (rawCode: string, qtyValue: number): boolean => {
    const cleanCode = stripCatalogCodePrefix(rawCode);
    if (!cleanCode) return false;
    setQuickAddError('');

    const matched = catalogList.find((p) => stripCatalogCodePrefix(p.code) === cleanCode);
    if (!matched || isServiceFeeProduct(matched)) return false;
    if (matched.priceNotSet || matched.pricingRule === 'price_not_set') {
      setQuickAddError(`${matched.code} (${matched.name}) is Price on request and cannot be added to cart.`);
      return true;
    }
    if (matched.cost <= 0 || matched.sale <= 0) {
      setQuickAddError(`${matched.code} (${matched.name}) does not have a valid price.`);
      return true;
    }
    const safeQty = Math.min(99, Math.max(1, Math.floor(Number(qtyValue) || 1)));
    addToCartSilently(matched, safeQty);
    setConfirmedOrder(null);
    setSearchCode('');
    setQuickQty(1);
    return true;
  };

  if (!shouldRender) return null;

  const handleApplyCoupon = async () => {
    setCouponError('');
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setCouponError('Enter a coupon code first.');
      return;
    }
    try {
      await storeApi.validateCoupon(code, Number(cartTotals.netSubtotal || 0));
      setAppliedCouponCode(code);
    } catch (err) {
      setAppliedCouponCode('');
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon code.');
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCouponCode('');
    setCouponInput('');
    setCouponError('');
  };

  const buildSummaryText = () => {
    const itemsSrc = confirmedOrder ? confirmedOrder.itemsSnapshot : cart;
    const lines = itemsSrc
      .map((item, idx) => {
        const pricing = calculateProductLinePricing(item.product, item.config, item.quantity);
        const note = pricing.configNote ? ` [${pricing.configNote}]` : '';
        return `${idx + 1}. [${item.product.code}] ${item.product.name}${note} x${item.quantity} = ${formatNoCommaRupees(pricing.lineSale)}`;
      })
      .join('\n');

    const delivLine = activeQuote.deliveryMethodName
      ? `${activeQuote.deliveryMethodName}${activeQuote.deliveryOptionLabel ? ` (${activeQuote.deliveryOptionLabel})` : ''}: ${activeQuote.shippingCharge === 0 ? 'FREE' : formatNoCommaRupees(activeQuote.shippingCharge)}`
      : 'Delivery: Not yet selected';

    return (
      `NOVO PRODUCTIONS INVOICE SUMMARY${confirmedOrder ? ` (${confirmedOrder.invoiceNumber || confirmedOrder.orderNumber})` : ''}\n` +
      (confirmedOrder?.customerCode ? `Customer Code: ${confirmedOrder.customerCode}\n` : '') +
      (confirmedOrder?.subscriptions && confirmedOrder.subscriptions.length > 0
        ? confirmedOrder.subscriptions
            .map((s) => `Subscription: ${s.subscriptionCode} | Token #${s.tokenNumber} (${s.planName})\n`)
            .join('')
        : '') +
      `Status: ${confirmedOrder ? 'PAYMENT PENDING' : 'QUOTE'}\n` +
      `-------------------------------------\n` +
      `${lines}\n` +
      `-------------------------------------\n` +
      `Original Subtotal: ${formatNoCommaRupees(activeQuote.grossSubtotal)}\n` +
      `Catalogue Discount: -${formatNoCommaRupees(activeQuote.catalogDiscount)}\n` +
      (activeQuote.couponDiscount > 0 ? `Coupon (${activeQuote.couponCode}): -${formatNoCommaRupees(activeQuote.couponDiscount)}\n` : '') +
      `Transaction Amount: ${formatNoCommaRupees(activeQuote.transactionAmount ?? activeQuote.netAfterCoupon)}\n` +
      `Service Charge: +${formatNoCommaRupees(activeQuote.serviceFee)}\n` +
      (activeQuote.serviceChargeNotice ? `(${activeQuote.serviceChargeNotice})\n` : '') +
      `${delivLine}\n` +
      `Round-Off: ${formatSignedRoundOff(activeQuote.roundOff)}\n` +
      `Final Total: ${formatNoCommaRupees(activeQuote.finalTotal)}\n` +
      `Novo Points: ${activeQuote.novoCredits} pts (credited once payment is confirmed)`
    );
  };

  const handleCopySummary = async () => {
    const text = buildSummaryText();
    try {
      await navigator.clipboard.writeText(text);
      setSummaryCopied(true);
      setActionNotice('Invoice summary copied to clipboard.');
      setTimeout(() => setSummaryCopied(false), 3000);
    } catch {
      setActionNotice('Clipboard blocked by browser. Please copy manually after placing order.');
    }
  };

  const handleDownloadInvoice = () => {
    if (!confirmedOrder) return;
    const blob = new Blob([confirmedOrder.htmlInvoice], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${confirmedOrder.invoiceNumber || confirmedOrder.orderNumber}.html`;
    a.click();
    URL.revokeObjectURL(url);
    setActionNotice(`Downloaded ${confirmedOrder.invoiceNumber || confirmedOrder.orderNumber}.html`);
  };

  const handleSendInvoiceEmail = async () => {
    const target = emailInput.trim() || clientEmail.trim();
    if (!validateEmail(target)) {
      setEmailStatus({ state: 'error', message: 'Enter a valid email address first.' });
      return;
    }
    setEmailStatus({ state: 'sending', message: '' });
    const itemsSrc = confirmedOrder ? confirmedOrder.itemsSnapshot : cart;
    const itemLines = itemsSrc
      .map((item) => {
        const pricing = calculateProductLinePricing(item.product, item.config, item.quantity);
        return `${item.product.code} | ${item.product.name} x${item.quantity} = Rs ${pricing.lineSale.toFixed(2)}`;
      })
      .join('\n');

    const res = await sendCustomerInvoiceEmail(target, {
      bookingId: confirmedOrder?.orderNumber || 'QUOTE-PREVIEW',
      customerName: confirmedOrder?.customerName || clientName || 'Valued Client',
      customerEmail: target,
      customerPhone: confirmedOrder?.customerPhone || clientPhone,
      customerAddress:
        confirmedOrder?.addressText ||
        (activeQuote.deliveryMethodName ? `Delivery: ${activeQuote.deliveryMethodName}` : 'Digital Delivery'),
      serviceItemsSummary: itemLines,
      grossSubtotal: activeQuote.grossSubtotal,
      discountSavings: activeQuote.catalogDiscount + activeQuote.couponDiscount,
      netSubtotal: activeQuote.netAfterCoupon,
      serviceFee: activeQuote.serviceFee + activeQuote.shippingCharge,
      serviceFeeCode: activeQuote.serviceFeeCode,
      roundOff: activeQuote.roundOff,
      finalTotal: activeQuote.finalTotal,
      notes: confirmedOrder?.notes || notes,
    });
    if (res.success) {
      setEmailStatus({ state: 'sent', message: 'Sent' });
    } else {
      setEmailStatus({ state: 'error', message: res.error || 'Email delivery failed.' });
    }
  };

  const handleSelectAllActions = async () => {
    setAllActionsChecked(true);
    await handleCopySummary();
    if (confirmedOrder) {
      handleDownloadInvoice();
      setShowInvoiceHtmlModal(true);
    }
    if ((emailInput || clientEmail).trim()) {
      await handleSendInvoiceEmail();
    }
    setTimeout(() => setAllActionsChecked(false), 1500);
  };

  const handleSelectDeliveryMethod = (m: DeliveryMethod) => {
    if (!m.available) return;
    setDeliveryMethodCode(m.code);
    if (m.options.length > 0) {
      const firstAvail = m.options.find((o) => o.available);
      setDeliveryOptionCode(firstAvail ? firstAvail.optionCode : '');
    } else {
      setDeliveryOptionCode('');
    }
  };

  const handleCustomerAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    try {
      const res =
        authMode === 'login'
          ? await storeApi.login({ email: authForm.email, password: authForm.password })
          : await storeApi.register(authForm);
      setCustomerToken(res.token);
      setSignedInUser(res.user);
      setClientName(res.user.fullName || '');
      setClientEmail(res.user.email || '');
      if (res.user.phone) setClientPhone(res.user.phone);
      setAuthPanelOpen(false);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCustomerLogout = async () => {
    try {
      await storeApi.logout();
    } catch {
      // ignore
    }
    setCustomerToken(null);
    setSignedInUser(null);
  };

  const validateStep3AndProceedReview = () => {
    setCheckoutError('');
    setDeclinedMessage('');
    if (subscriptionPlan && !signedInUser) {
      setAuthPanelOpen(true);
      setCheckoutError('Please sign in to your customer account to purchase a subscription.');
      return;
    }
    if (!isDeliverySelectionValid) {
      setCheckoutError('Please select a valid delivery method in Step 2.');
      return;
    }
    if (!clientName.trim() || !validateEmail(clientEmail.trim())) {
      setCheckoutError('Please enter your full name and a valid email address.');
      return;
    }
    if (clientPhone.trim() && (!validatePhone(clientPhone.trim()) || clientPhone.replace(/\D/g, '').length < 7)) {
      setCheckoutError('Please enter a valid phone number (7–15 digits) or leave phone blank.');
      return;
    }
    if (selectedMethod?.requiresAddress) {
      if (
        shippingAddress.line1.trim().length < 3 ||
        shippingAddress.city.trim().length < 2 ||
        shippingAddress.state.trim().length < 2 ||
        !/^[A-Za-z0-9\s-]{4,12}$/.test(shippingAddress.postalCode.trim())
      ) {
        setCheckoutError('Street address, city, state, and a valid PIN/postal code are required for Pendrive delivery.');
        return;
      }
    }
    if (!consentAccepted) {
      setCheckoutError('Please tick the required consent checkbox accepting the Privacy Notice and Order Terms.');
      return;
    }
    setSubStep('review');
  };

  const handlePlaceOrder = async () => {
    setCheckoutError('');
    if (subscriptionPlan && !signedInUser) {
      setAuthPanelOpen(true);
      setCheckoutError('Please sign in to your customer account to purchase a subscription.');
      return;
    }
    setSubmittingOrder(true);
    const itemsSnapshot: CartItem[] = subscriptionPlan
      ? [
          {
            product: {
              sl: 1,
              code: `SUB-${subscriptionPlan.id.slice(-8).toUpperCase()}`,
              name: subscriptionPlan.name,
              cost: subscriptionPlan.priceRupees,
              sale: subscriptionPlan.priceRupees,
              discountPct: null,
              category: 'Subscription',
              categoryId: 'cat_subscription',
              group: 'services',
              description: subscriptionPlan.description || `${subscriptionPlan.periodDays} days`,
              storefrontVisible: true,
              isService: true,
            },
            quantity: 1,
            effectiveCost: subscriptionPlan.priceRupees,
            effectiveSale: subscriptionPlan.priceRupees,
            configNote: `${subscriptionPlan.periodDays} days`,
          } as CartItem,
        ]
      : cart.map((i) => ({ ...i }));

    try {
      const orderRes = await storeApi.checkout({
        clientRequestId,
        customerName: clientName.trim(),
        customerEmail: clientEmail.trim(),
        customerPhone: clientPhone.trim(),
        paymentMethod,
        couponCode: appliedCouponCode,
        deliveryMethodCode: deliveryMethodCode || (subscriptionPlan ? 'normal_sharing' : ''),
        deliveryOptionCode: deliveryOptionCode || undefined,
        notes: notes.trim(),
        shippingAddress: selectedMethod?.requiresAddress
          ? {
              line1: shippingAddress.line1.trim(),
              line2: shippingAddress.line2.trim(),
              city: shippingAddress.city.trim(),
              state: shippingAddress.state.trim(),
              postalCode: shippingAddress.postalCode.trim(),
              country: shippingAddress.country.trim() || 'India',
            }
          : {},
        consent: {
          accepted: true,
          noticeVersion: notice?.version || '1.0',
          marketingOptIn,
        },
        items: subscriptionPlan
          ? [{ itemType: 'subscription', planId: subscriptionPlan.id, quantity: 1 }]
          : cart.map((item) => ({
              productCode: item.product.code,
              quantity: item.quantity,
              ...(item.config?.imageCount !== undefined ? { imageCount: item.config.imageCount } : {}),
              ...(item.config?.clipLengths !== undefined ? { clipLengths: item.config.clipLengths } : {}),
            })),
      });

      const quoteSnapshot: SummaryQuote = {
        grossSubtotal: orderRes.grossSubtotal,
        catalogDiscount: orderRes.catalogDiscount,
        saleSubtotal: orderRes.saleSubtotal,
        couponCode: appliedCouponCode,
        couponDiscount: orderRes.couponDiscount,
        netAfterCoupon: orderRes.netAfterCoupon,
        transactionAmount: orderRes.transactionAmount ?? orderRes.netAfterCoupon,
        serviceFee: orderRes.serviceFee,
        serviceFeeCode: orderRes.serviceFeeCode,
        serviceChargeEnabled: orderRes.serviceChargeEnabled,
        serviceChargePercent: orderRes.serviceChargePercent,
        serviceChargeCap: orderRes.serviceChargeCap,
        serviceChargeNotice: orderRes.serviceChargeNotice,
        shippingCharge: orderRes.shippingCharge,
        deliveryMethodName: orderRes.deliveryMethodName,
        deliveryOptionLabel: orderRes.deliveryOptionLabel,
        roundOff: orderRes.roundOff,
        finalTotal: orderRes.finalTotal,
        novoCredits: orderRes.novoCredits,
      };

      const addrStr = selectedMethod?.requiresAddress
        ? `${shippingAddress.line1}, ${shippingAddress.city}, ${shippingAddress.state} ${shippingAddress.postalCode}`
        : `${orderRes.deliveryMethodName}${orderRes.deliveryOptionLabel ? ` (${orderRes.deliveryOptionLabel})` : ''}`;

      const htmlInvoice = generateHtmlInvoice(
        {
          fullName: clientName.trim(),
          phone: clientPhone.trim() || 'Not provided',
          email: clientEmail.trim(),
          deliveryAddress: addrStr,
          notes: notes.trim(),
        },
        itemsSnapshot,
        {
          grossSubtotal: orderRes.grossSubtotal,
          totalDiscount: orderRes.catalogDiscount + orderRes.couponDiscount,
          netSubtotal: orderRes.netAfterCoupon,
          netTotal: orderRes.netAfterCoupon,
          subtotal: orderRes.netAfterCoupon,
          serviceFee: orderRes.serviceFee,
          serviceFeeCode: orderRes.serviceFeeCode,
          serviceFeeName: 'Service Charge',
          serviceFeeCost: orderRes.serviceFee,
          serviceFeeDiscountPct: null,
          unroundedTotal: orderRes.netAfterCoupon + orderRes.serviceFee + orderRes.shippingCharge,
          roundOff: orderRes.roundOff,
          finalTotal: orderRes.finalTotal,
          novoCredits: orderRes.novoCredits,
          tax: 0,
          grandTotal: orderRes.finalTotal,
        },
        orderRes.invoiceNumber || orderRes.orderNumber,
        new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }),
        {
          label: `${orderRes.deliveryMethodName}${orderRes.deliveryOptionLabel ? ` (${orderRes.deliveryOptionLabel})` : ''}`,
          charge: Number(orderRes.shippingCharge || 0),
        },
        {
          customerCode: orderRes.customerCode || orderRes.customerDigits || '000000000',
          serviceChargeNotice: orderRes.serviceChargeNotice,
          subscriptions: orderRes.subscriptions,
        }
      );

      // Non-blocking admin booking alert (zero localStorage PII)
      sendBookingAlert({
        bookingId: orderRes.orderNumber,
        customerName: clientName.trim(),
        customerEmail: clientEmail.trim(),
        customerPhone: clientPhone.trim() || 'Not provided',
        customerAddress: addrStr,
        serviceItemsSummary: itemsSnapshot
          .map((it) => `${it.product.code} x${it.quantity}`)
          .join(', '),
        grossSubtotal: orderRes.grossSubtotal,
        discountSavings: orderRes.catalogDiscount + orderRes.couponDiscount,
        netSubtotal: orderRes.netAfterCoupon,
        serviceFee: orderRes.serviceFee + orderRes.shippingCharge,
        serviceFeeCode: orderRes.serviceFeeCode,
        roundOff: orderRes.roundOff,
        finalTotal: orderRes.finalTotal,
        notes: notes.trim(),
      }).catch(() => {});

      setConfirmedOrder({
        orderNumber: orderRes.orderNumber,
        invoiceNumber: orderRes.invoiceNumber,
        customerCode: orderRes.customerCode || null,
        subscriptions: orderRes.subscriptions || [],
        paymentStatus: orderRes.paymentStatus || 'pending',
        paymentPendingMessage:
          orderRes.paymentPendingMessage ||
          'Your order is placed. Payment is pending. We will contact you with payment details.',
        deliveryMethodName: orderRes.deliveryMethodName,
        deliveryOptionLabel: orderRes.deliveryOptionLabel,
        shippingCharge: orderRes.shippingCharge,
        customerName: clientName.trim(),
        customerEmail: clientEmail.trim(),
        customerPhone: clientPhone.trim(),
        addressText: addrStr,
        notes: notes.trim(),
        itemsSnapshot,
        quote: quoteSnapshot,
        htmlInvoice,
      });

      if (!subscriptionPlan) {
        clearCartSilently();
      }
      setSubscriptionPlan(null);
      try {
        sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {
        // ignore
      }
      // Prepare fresh request ID for any future order
      setClientRequestId(
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `req-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
      );
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to submit order. Please try again.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleBackToStoreFromConfirm = () => {
    setConfirmedOrder(null);
    setSubscriptionPlan(null);
    setStep(1);
    setSubStep('form');
    setConsentAccepted(false);
    setMarketingOptIn(false);
    setAppliedCouponCode('');
    setCouponInput('');
    closeCart();
  };

  const quickPillars = [
    { code: 'SV9CP0H1', label: 'Photo Editing (Rs 50 / up to 4 images)' },
    { code: 'SV8CV1E2', label: 'Technical Video Editing (Rs 96.00)' },
    { code: 'SV5CV4E5', label: 'Gaming Video Editing (Rs 200.00)' },
    { code: 'OF9FP5P4', label: 'Full Post Production Suite (Rs 1,499.50)' },
  ];

  const showWorkspace = cart.length > 0 || Boolean(subscriptionPlan) || Boolean(confirmedOrder);

  return (
    <div
      id="cart-overlay-modal"
      className={`cart-overlay-full-viewport text-slate-100 overflow-x-hidden ${isClosing ? 'cart-overlay-closing closing' : ''}`}
      data-state={isClosing ? 'closing' : 'open'}
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Cart and 3-Step Checkout"
    >
      <div className="max-w-7xl mx-auto w-full flex-1 flex flex-col">
        {/* TOP BAR */}
        <div className="cart-top-bar">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-teal-500/20 text-teal-400 flex items-center justify-center font-bold shrink-0">
              <ShoppingBag className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-display font-bold text-lg sm:text-xl text-white flex items-center gap-2">
                <span>{confirmedOrder ? 'Order Confirmation' : 'Shopping Cart & Checkout'}</span>
                {!confirmedOrder && (
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-teal-600 text-white font-mono font-bold">
                    {totalCount} {totalCount === 1 ? 'item' : 'items'}
                  </span>
                )}
              </h2>
              <p className="text-[11px] text-slate-400">
                Novo Productions · Server-verified pricing &amp; privacy-first checkout
              </p>
            </div>
          </div>

          {!confirmedOrder ? (
            <div className="cart-quick-add-group">
              <div className="quick-add-inputs-row flex-1 flex items-center gap-2">
                <div className="relative flex-1 flex items-center min-w-[140px]">
                  <Search className="w-4 h-4 text-stone-400 absolute left-3 pointer-events-none" />
                  <input
                    id="cart-code-search"
                    type="text"
                    value={searchCode}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSearchCode(val);
                      setQuickAddError('');
                      if (val.trim().length >= 6) tryQuickAddByCode(val, quickQty);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const matched = tryQuickAddByCode(searchCode, quickQty);
                        if (!matched && searchCode.trim()) {
                          setQuickAddError(`Product code "${searchCode.trim().toUpperCase()}" is not available.`);
                        }
                      }
                    }}
                    placeholder="Quick-add by Product Code (e.g., SV9CP0H1)..."
                    className="cart-search-input pl-9 text-xs sm:text-sm"
                    autoComplete="off"
                  />
                </div>
                <input
                  id="cart-qty-select"
                  type="number"
                  min="1"
                  value={quickQty}
                  onChange={(e) => setQuickQty(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  className="cart-quantity-input font-mono text-xs sm:text-sm"
                  title="Quantity to add"
                />
              </div>

              <button
                type="button"
                id="clear-cart-btn"
                className="clear-cart-btn text-xs sm:text-sm shrink-0 inline-flex items-center gap-1.5"
                onClick={clearCartSilently}
              >
                <Trash2 className="w-4 h-4" />
                <span>Clear Cart</span>
              </button>

              <button
                type="button"
                id="close-cart-btn"
                onClick={closeCart}
                className="p-2.5 rounded-lg text-white/70 hover:text-white bg-white/10 hover:bg-white/20 transition-colors cursor-pointer flex items-center justify-center shrink-0 ml-1"
                aria-label="Close cart"
              >
                <X className="w-6 h-6" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              id="close-cart-btn"
              onClick={handleBackToStoreFromConfirm}
              className="p-2.5 rounded-lg text-white/70 hover:text-white bg-white/10 hover:bg-white/20 transition-colors cursor-pointer flex items-center justify-center shrink-0 self-end sm:self-auto"
              aria-label="Close confirmation"
            >
              <X className="w-6 h-6" />
            </button>
          )}
        </div>

        {quickAddError && (
          <div className="mb-3 px-4 py-2 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-200 text-xs">
            {quickAddError}
          </div>
        )}

        {/* EMPTY CART STATE */}
        {!showWorkspace ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-6 sm:p-8 space-y-6">
            <div className="w-20 h-20 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-stone-400">
              <ShoppingBag className="w-10 h-10 stroke-[1.5]" />
            </div>
            <div className="space-y-2 max-w-md">
              <h3 className="font-display font-bold text-2xl text-white">Your cart is currently empty</h3>
              <p className="text-xs sm:text-sm text-stone-400 leading-relaxed">
                Enter any valid product code above or explore our catalogue to configure Photo Editing, Video Editing, packs, and services.
              </p>
            </div>
            <div className="space-y-2 w-full max-w-lg">
              <span className="text-[11px] uppercase tracking-wider text-stone-400 font-semibold block">
                Quick-Add Catalogue Items:
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {quickPillars.map((p) => {
                  const prod = catalogList.find((item) => item.code === p.code);
                  if (!prod || prod.priceNotSet || prod.cost <= 0 || prod.sale <= 0) return null;
                  return (
                    <button
                      key={p.code}
                      type="button"
                      onClick={() => addToCartSilently(prod, 1)}
                      className="p-2.5 rounded-xl bg-[#18181b] hover:bg-[#232328] border border-white/10 hover:border-teal-500 text-left transition-all cursor-pointer group"
                    >
                      <span className="font-mono text-[10px] font-bold text-teal-400 block">{p.code}</span>
                      <span className="text-xs text-white group-hover:text-teal-300 transition-colors block truncate">
                        {p.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                closeCart();
                onNavigateToCatalog?.();
              }}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold uppercase tracking-wider transition-all shadow-md cursor-pointer"
            >
              <span>Explore Catalogue</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <div className="flex-1 flex flex-col space-y-5 pb-24 lg:pb-8">
            {/* 3-STEP PROGRESS BAR */}
            {!confirmedOrder && (
              <nav
                aria-label="Checkout progress"
                className="rounded-xl bg-[#141418] border border-white/10 p-2 sm:p-3 flex items-center justify-between gap-2"
              >
                {[
                  { id: 1 as const, label: '1. Items', enabled: true },
                  { id: 2 as const, label: '2. Delivery', enabled: cart.length > 0 },
                  { id: 3 as const, label: '3. Details & Consent', enabled: isDeliverySelectionValid },
                ].map((s, idx) => {
                  const isActive = step === s.id;
                  const isCompleted = step > s.id;
                  return (
                    <React.Fragment key={s.id}>
                      <button
                        type="button"
                        disabled={!s.enabled && !isActive && !isCompleted}
                        onClick={() => {
                          if (s.enabled || isCompleted) {
                            setStep(s.id);
                            setSubStep('form');
                            setCheckoutError('');
                          }
                        }}
                        className={`flex-1 py-2 px-3 rounded-lg text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 transition-colors ${
                          isActive
                            ? 'bg-teal-600 text-white shadow'
                            : isCompleted
                            ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 cursor-pointer hover:bg-emerald-500/25'
                            : s.enabled
                            ? 'bg-white/5 text-stone-300 hover:bg-white/10 cursor-pointer'
                            : 'bg-white/5 text-stone-500 cursor-not-allowed'
                        }`}
                      >
                        {isCompleted && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
                        <span className="truncate">{s.label}</span>
                      </button>
                      {idx < 2 && <span className="text-stone-600 text-xs hidden sm:inline">›</span>}
                    </React.Fragment>
                  );
                })}
              </nav>
            )}

            {quoteError && (
              <div className="px-4 py-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-300">
                {quoteError}
              </div>
            )}

            {/* 2-COLUMN WORKSPACE: LEFT ACTIVE STEP / RIGHT SUMMARY PANEL */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* LEFT COLUMN */}
              <div className="lg:col-span-7 xl:col-span-7 space-y-4">
                {confirmedOrder ? (
                  /* ==================== CONFIRMATION VIEW ==================== */
                  <div className="rounded-2xl bg-[#141418] border border-white/10 p-6 space-y-5 shadow-2xl">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
                      <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                          <CheckCircle2 className="w-6 h-6 text-amber-400" />
                        </div>
                        <div>
                          <div className="text-xs uppercase tracking-wider font-bold text-stone-400">
                            Order Confirmed
                          </div>
                          <h3 className="text-xl font-extrabold font-mono text-white">
                            {confirmedOrder.orderNumber}
                          </h3>
                        </div>
                      </div>
                      <span className="inline-flex items-center px-3 py-1 rounded-full bg-amber-500/20 border border-amber-500/40 text-amber-300 text-xs font-extrabold uppercase tracking-wider self-start sm:self-auto">
                        Payment pending
                      </span>
                    </div>

                    <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs sm:text-sm text-amber-100 leading-relaxed">
                      {confirmedOrder.paymentPendingMessage}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-1">
                        <div className="text-stone-400 font-semibold">Invoice Number</div>
                        <div className="font-mono font-bold text-white">{confirmedOrder.invoiceNumber}</div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-1">
                        <div className="text-stone-400 font-semibold">Customer Code</div>
                        <div className="font-mono font-bold text-teal-300">
                          {confirmedOrder.customerCode || '000000000 (Guest)'}
                        </div>
                      </div>
                      {confirmedOrder.subscriptions && confirmedOrder.subscriptions.length > 0 && (
                        <div className="sm:col-span-2 p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-1.5">
                          <div className="text-amber-300 font-semibold">Subscription Identifiers</div>
                          {confirmedOrder.subscriptions.map((s) => (
                            <div key={s.subscriptionCode} className="font-mono text-white flex flex-wrap gap-3">
                              <span>Code: <strong>{s.subscriptionCode}</strong></span>
                              <span>Token: <strong>#{s.tokenNumber}</strong></span>
                              <span className="text-amber-200">{s.planName} ({s.periodDays} days · pending payment)</span>
                            </div>
                          ))}
                        </div>
                      )}
                      <div className="sm:col-span-2 p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-1">
                        <div className="text-stone-400 font-semibold">Delivery Selected</div>
                        <div className="font-bold text-white">
                          {confirmedOrder.deliveryMethodName}
                          {confirmedOrder.deliveryOptionLabel ? ` (${confirmedOrder.deliveryOptionLabel})` : ''}
                        </div>
                        <div className="text-stone-400 text-[11px]">{confirmedOrder.addressText}</div>
                      </div>
                    </div>

                    <div className="text-xs text-stone-400">
                      Use the <strong className="text-white">Invoice summary</strong> panel to copy your summary, download your HTML invoice, open formatted invoice details, or send a copy to your email.
                    </div>

                    <div className="pt-2 flex flex-wrap gap-3">
                      <button
                        type="button"
                        onClick={handleBackToStoreFromConfirm}
                        className="px-5 py-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                      >
                        Back to store
                      </button>
                    </div>
                  </div>
                ) : step === 1 ? (
                  /* ==================== STEP 1: ITEMS ==================== */
                  <div className="space-y-4">
                    <div className="flex items-center justify-between gap-3 px-4 py-2.5 rounded-xl bg-emerald-950/40 border border-emerald-800/40 text-emerald-300 text-xs">
                      <div className="flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 shrink-0 text-emerald-400" />
                        <span>Server-Verified Catalogue Pricing</span>
                      </div>
                      <span className="font-mono text-[11px] text-emerald-400 font-bold shrink-0">
                        {totalCount} Total Units
                      </span>
                    </div>

                    <div className="space-y-3">
                      <AnimatePresence initial={false}>
                        {cart.map((item, idx) => {
                          const pricing = calculateProductLinePricing(item.product, item.config, item.quantity);
                          const hasDiscount = pricing.discountPct !== null && pricing.discountPct > 0;
                          const clips = item.config?.clipLengths || [60];
                          const aboutOpen = Boolean(expandedAbout[item.product.code]);

                          return (
                            <motion.div
                              key={item.product.code}
                              initial={{ opacity: 0, x: -12 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ duration: 0.2, delay: Math.min(idx * 0.03, 0.2) }}
                              className="rounded-xl border border-white/10 bg-[#141418] p-4 flex flex-col gap-3 hover:border-white/20"
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="space-y-1.5 flex-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="w-7 h-7 rounded-lg bg-white/5 border border-white/10 flex items-center justify-center shrink-0">
                                      <CartCategoryIcon
                                        category={item.product.category}
                                        pricingRule={item.product.pricingRule}
                                      />
                                    </span>
                                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-500/30">
                                      {item.product.code}
                                    </span>
                                    <span className="text-[11px] text-stone-300 bg-white/5 px-2 py-0.5 rounded-full">
                                      {item.product.category}
                                    </span>
                                  </div>

                                  <h4 className="font-bold text-white text-sm sm:text-base leading-tight">
                                    {item.product.name}
                                  </h4>

                                  {item.product.cardLine && (
                                    <p className="text-xs font-medium text-teal-300 leading-snug">
                                      {item.product.cardLine}
                                    </p>
                                  )}

                                  <button
                                    type="button"
                                    onClick={() =>
                                      setExpandedAbout((prev) => ({
                                        ...prev,
                                        [item.product.code]: !prev[item.product.code],
                                      }))
                                    }
                                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-400 hover:text-teal-300 cursor-pointer"
                                  >
                                    {aboutOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                    <span>{aboutOpen ? 'Hide details' : 'About this product & deliverables'}</span>
                                  </button>

                                  {aboutOpen && (
                                    <div className="rounded-lg bg-white/5 border border-white/10 p-3 space-y-2 text-xs text-stone-300">
                                      {item.product.bio
                                        .split(/\n\n+/)
                                        .map((p) => p.trim())
                                        .filter(Boolean)
                                        .map((para, pIdx) => (
                                          <p key={pIdx}>{para}</p>
                                        ))}
                                      {(item.product.whatYouGet?.length ?? 0) > 0 && (
                                        <ul className="pt-1.5 border-t border-white/10 space-y-1">
                                          {(item.product.whatYouGet || []).map((b, bIdx) => (
                                            <li key={bIdx} className="flex items-start gap-2">
                                              <span className="mt-1.5 w-1 h-1 rounded-full bg-teal-400 shrink-0" />
                                              <span>{b}</span>
                                            </li>
                                          ))}
                                        </ul>
                                      )}
                                    </div>
                                  )}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => removeFromCart(item.product.code)}
                                  className="text-stone-400 hover:text-rose-400 p-2 rounded-lg hover:bg-white/5 cursor-pointer shrink-0"
                                  title="Remove item"
                                  aria-label={`Remove ${item.product.name}`}
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>

                              {/* Interactive Photo Rule */}
                              {item.product.pricingRule === 'photo_per_4' && (
                                <div className="p-3 rounded-lg bg-[#1a242b] border border-teal-500/30 flex flex-wrap items-center justify-between gap-3">
                                  <label className="text-xs text-teal-300 font-semibold flex items-center gap-2">
                                    <span>Images:</span>
                                    <input
                                      type="number"
                                      min={1}
                                      step={1}
                                      value={item.config?.imageCount || 4}
                                      onChange={(e) => {
                                        const raw = Math.floor(Number(e.target.value));
                                        if (Number.isInteger(raw) && raw >= 1) {
                                          updateItemConfig(item.product.code, { imageCount: raw });
                                        }
                                      }}
                                      className="w-20 px-2.5 py-1 rounded bg-[#121820] border border-teal-500/40 text-white font-mono text-xs font-bold"
                                    />
                                  </label>
                                  <div className="text-xs font-mono text-stone-200">
                                    Units: <strong className="text-teal-300">{pricing.units}</strong> (Rs 50 / 4 images) ·{' '}
                                    <strong className="text-white">Rs {pricing.unitSale.toFixed(2)}</strong> / qty
                                  </div>
                                </div>
                              )}

                              {/* Interactive Video Rule */}
                              {item.product.pricingRule === 'video_over_300s' && (
                                <div className="p-3 rounded-lg bg-[#1a242b] border border-teal-500/30 space-y-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-semibold text-teal-300">
                                      Clips ({clips.length}) · Total: {pricing.totalSeconds}s
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() => updateItemConfig(item.product.code, { clipLengths: [...clips, 60] })}
                                      className="inline-flex items-center gap-1 px-2 py-1 rounded bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold cursor-pointer"
                                    >
                                      <Plus className="w-3 h-3" /> Add Clip
                                    </button>
                                  </div>
                                  <div className="flex flex-wrap gap-2">
                                    {clips.map((clipSec, cIdx) => (
                                      <div
                                        key={cIdx}
                                        className="inline-flex items-center gap-1 bg-[#121820] border border-white/15 rounded-lg px-2 py-1"
                                      >
                                        <span className="text-[10px] text-stone-400 font-mono">#{cIdx + 1}</span>
                                        <input
                                          type="number"
                                          min={1}
                                          step="any"
                                          value={clipSec}
                                          onChange={(e) => {
                                            const val = Number(e.target.value);
                                            if (!Number.isFinite(val) || val <= 0) return;
                                            const next = [...clips];
                                            next[cIdx] = round2(val);
                                            updateItemConfig(item.product.code, { clipLengths: next });
                                          }}
                                          className="w-16 bg-transparent text-white font-mono text-xs focus:outline-none"
                                        />
                                        <span className="text-[10px] text-stone-400">s</span>
                                        {clips.length > 1 && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              updateItemConfig(item.product.code, {
                                                clipLengths: clips.filter((_, idx2) => idx2 !== cIdx),
                                              })
                                            }
                                            className="text-stone-400 hover:text-rose-400 cursor-pointer"
                                            aria-label={`Remove clip ${cIdx + 1}`}
                                          >
                                            <X className="w-3 h-3" />
                                          </button>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {/* Line total + Qty controls */}
                              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                                <div className="flex items-center gap-2.5 flex-wrap">
                                  <span className="font-mono font-bold text-base text-white">
                                    Rs {pricing.lineSale.toFixed(2)}
                                  </span>
                                  {hasDiscount && (
                                    <>
                                      <span className="line-through text-stone-400 text-xs font-mono">
                                        Rs {pricing.lineCost.toFixed(2)}
                                      </span>
                                      <span className="text-[10px] font-bold text-orange-400 bg-orange-950/60 border border-orange-500/30 px-1.5 py-0.5 rounded">
                                        {pricing.discountPct}% OFF
                                      </span>
                                    </>
                                  )}
                                </div>

                                <div className="flex items-center border border-white/15 rounded-lg bg-[#18181b] overflow-hidden">
                                  <button
                                    type="button"
                                    onClick={() => updateQuantity(item.product.code, item.quantity - 1)}
                                    className="p-2 text-stone-300 hover:bg-white/10 cursor-pointer min-w-[36px] flex items-center justify-center"
                                    aria-label="Decrease quantity"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <span className="px-3 py-1 text-xs font-mono font-bold text-white min-w-[32px] text-center">
                                    {item.quantity}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => updateQuantity(item.product.code, item.quantity + 1)}
                                    className="p-2 text-stone-300 hover:bg-white/10 cursor-pointer min-w-[36px] flex items-center justify-center"
                                    aria-label="Increase quantity"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>
                            </motion.div>
                          );
                        })}
                      </AnimatePresence>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => {
                          closeCart();
                          onNavigateToCatalog?.();
                        }}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-bold text-stone-200 cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" /> Back to catalogue
                      </button>
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold uppercase tracking-wider shadow-lg cursor-pointer"
                      >
                        <span>Next: Delivery</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : step === 2 ? (
                  /* ==================== STEP 2: DELIVERY ==================== */
                  <div className="rounded-2xl bg-[#141418] border border-white/10 p-5 space-y-4 shadow-2xl">
                    <div>
                      <h3 className="text-lg font-bold text-white">Choose how you want your files delivered</h3>
                      <p className="text-xs text-stone-400">
                        Delivery charge updates your server-verified invoice summary immediately.
                      </p>
                    </div>

                    {deliveryLoading ? (
                      <div className="py-8 text-center text-xs text-stone-400">Loading delivery options...</div>
                    ) : (
                      <div className="grid grid-cols-1 gap-3">
                        {deliveryMethods.map((m) => {
                          const isSelected = deliveryMethodCode === m.code;
                          const isUnavailable = !m.available;
                          return (
                            <div
                              key={m.code}
                              onClick={() => m.available && handleSelectDeliveryMethod(m)}
                              role="button"
                              tabIndex={m.available ? 0 : -1}
                              onKeyDown={(e) => {
                                if ((e.key === 'Enter' || e.key === ' ') && m.available) {
                                  e.preventDefault();
                                  handleSelectDeliveryMethod(m);
                                }
                              }}
                              className={`rounded-xl border p-4 transition-all flex flex-col gap-3 ${
                                isUnavailable
                                  ? 'border-white/5 bg-white/[0.02] opacity-55 cursor-not-allowed'
                                  : isSelected
                                  ? 'border-teal-500 bg-teal-500/10 ring-1 ring-teal-500/40 cursor-pointer'
                                  : 'border-white/10 bg-white/[0.03] hover:border-white/25 cursor-pointer'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-start gap-3 min-w-0">
                                  <div
                                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                                      isSelected ? 'bg-teal-500/20 text-teal-300' : 'bg-white/5 text-stone-300'
                                    }`}
                                  >
                                    <DeliveryMethodSvg code={m.code} className="w-7 h-7" />
                                  </div>
                                  <div className="space-y-1 min-w-0">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <span className="font-bold text-sm text-white">{m.name}</span>
                                      {m.badgeText && (
                                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-white/10 text-stone-300 font-semibold">
                                          {m.badgeText}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-stone-300">{m.description}</p>
                                    {m.conditionsText && (
                                      <p className="text-[11px] text-stone-400">{m.conditionsText}</p>
                                    )}
                                  </div>
                                </div>

                                <div className="text-right shrink-0">
                                  {isUnavailable ? (
                                    <span className="inline-block px-2.5 py-1 rounded-lg bg-stone-800 text-stone-400 text-[11px] font-bold">
                                      Currently unavailable
                                    </span>
                                  ) : m.options.length > 0 ? (
                                    <span className="text-xs font-mono font-bold text-teal-300">
                                      Choose option
                                    </span>
                                  ) : m.priceRupees === 0 ? (
                                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-mono text-xs font-extrabold">
                                      FREE
                                    </span>
                                  ) : (
                                    <span className="font-mono font-bold text-sm text-white">
                                      Rs {Number(m.priceRupees).toLocaleString('en-IN')}
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* TeraBox or Sub-Options */}
                              {m.options.length > 0 && isSelected && (
                                <div
                                  className="pl-14 grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1"
                                  onClick={(e) => e.stopPropagation()}
                                >
                                  {m.options.map((opt) => {
                                    const optSelected = deliveryOptionCode === opt.optionCode;
                                    return (
                                      <label
                                        key={opt.optionCode}
                                        className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs ${
                                          !opt.available
                                            ? 'border-white/5 text-stone-500 cursor-not-allowed'
                                            : optSelected
                                            ? 'border-teal-400 bg-teal-500/20 text-white cursor-pointer'
                                            : 'border-white/15 bg-[#121820] text-stone-200 cursor-pointer'
                                        }`}
                                      >
                                        <span className="flex items-center gap-2 font-semibold">
                                          <input
                                            type="radio"
                                            name={`deliv_opt_${m.code}`}
                                            disabled={!opt.available}
                                            checked={optSelected}
                                            onChange={() => setDeliveryOptionCode(opt.optionCode)}
                                          />
                                          <span>{opt.label}</span>
                                        </span>
                                        <span className="font-mono font-bold">
                                          {!opt.available
                                            ? 'Unavailable'
                                            : opt.priceRupees === 0
                                            ? 'FREE'
                                            : `Rs ${Number(opt.priceRupees).toLocaleString('en-IN')}`}
                                        </span>
                                      </label>
                                    );
                                  })}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        onClick={() => setStep(subscriptionPlan ? 3 : 1)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-bold text-stone-200 cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" /> {subscriptionPlan ? 'Back to details' : 'Back to items'}
                      </button>
                      <button
                        type="button"
                        disabled={!isDeliverySelectionValid}
                        onClick={() => {
                          setSubStep('form');
                          setStep(3);
                        }}
                        className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-teal-600 hover:bg-teal-500 disabled:opacity-40 text-white text-xs font-bold uppercase tracking-wider shadow-lg cursor-pointer disabled:cursor-not-allowed"
                      >
                        <span>Next: Your details</span>
                        <ArrowRight className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ) : subStep === 'review' ? (
                  /* ==================== STEP 3B: FINAL REVIEW ==================== */
                  <div className="rounded-2xl bg-[#141418] border border-white/10 p-5 sm:p-6 space-y-5 shadow-2xl">
                    <div>
                      <h3 className="text-lg font-bold text-white">Final Review &amp; Confirm Order</h3>
                      <p className="text-xs text-stone-400">
                        Verify your contact details, delivery option, and invoice total before placing your order.
                      </p>
                    </div>

                    {checkoutError && (
                      <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-xs text-red-200 flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{checkoutError}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-1">
                        <div className="text-stone-400 font-semibold">Contact Details</div>
                        <div className="font-bold text-white">{clientName}</div>
                        <div className="text-stone-300">{clientEmail}</div>
                        <div className="text-stone-400">{clientPhone.trim() || 'Phone not provided'}</div>
                      </div>
                      <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 space-y-1">
                        <div className="text-stone-400 font-semibold">Delivery &amp; Payment</div>
                        <div className="font-bold text-white">
                          {selectedMethod?.name}
                          {selectedOption ? ` (${selectedOption.label})` : ''} ·{' '}
                          {activeQuote.shippingCharge === 0
                            ? 'FREE'
                            : formatNoCommaRupees(activeQuote.shippingCharge)}
                        </div>
                        {selectedMethod?.requiresAddress && (
                          <div className="text-stone-300">
                            {shippingAddress.line1}, {shippingAddress.city}, {shippingAddress.state}{' '}
                            {shippingAddress.postalCode}
                          </div>
                        )}
                        <div className="text-teal-300">Preferred payment: {paymentMethod}</div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 space-y-1">
                      <div className="font-bold">Privacy Consent Accepted (Notice v{notice?.version || '1.0'})</div>
                      <div>
                        Order total of <strong className="font-mono text-white">{formatNoCommaRupees(activeQuote.finalTotal)}</strong> will be placed with status <strong>Payment pending</strong>. No online card charge happens here.
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                      <button
                        type="button"
                        disabled={submittingOrder}
                        onClick={() => setSubStep('form')}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-bold text-stone-200 cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" /> Edit details
                      </button>
                      <button
                        type="button"
                        disabled={submittingOrder}
                        onClick={handlePlaceOrder}
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#ea580c] hover:bg-[#f97316] disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider shadow-lg cursor-pointer"
                      >
                        <Lock className="w-4 h-4" />
                        <span>{submittingOrder ? 'Placing Order...' : 'Confirm & Place Order'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  /* ==================== STEP 3A: DETAILS & CONSENT ==================== */
                  <div className="rounded-2xl bg-[#141418] border border-white/10 p-5 space-y-5 shadow-2xl">
                    {subscriptionPlan && (
                      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs">
                        <div>
                          <div className="font-bold text-amber-200">
                            Subscription Checkout: {subscriptionPlan.name} (Qty: 1)
                          </div>
                          <div className="text-[11px] text-amber-100/80">
                            {subscriptionPlan.periodDays} {subscriptionPlan.periodDays === 1 ? 'day' : 'days'} · Starts when payment is recorded · Sign-in required
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSubscriptionPlan(null);
                            setServerQuote(null);
                            setStep(1);
                          }}
                          className="text-amber-200 underline font-bold cursor-pointer"
                        >
                          Cancel Plan
                        </button>
                      </div>
                    )}

                    {/* Delivery summary bar with Change link */}
                    <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl bg-teal-500/10 border border-teal-500/30 text-xs">
                      <span>
                        Delivery you selected:{' '}
                        <strong className="text-white">
                          {selectedMethod?.name || (subscriptionPlan ? 'Normal Sharing' : '')}
                          {selectedOption ? ` (${selectedOption.label})` : ''}{' '}
                          {activeQuote.shippingCharge === 0
                            ? 'FREE'
                            : `Rs ${Number(activeQuote.shippingCharge).toLocaleString('en-IN')}`}
                        </strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="text-teal-300 underline font-bold cursor-pointer"
                      >
                        Change
                      </button>
                    </div>

                    {/* Customer Sign-In / Sign-Up / Guest Inline Box */}
                    <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 text-xs space-y-2.5">
                      {signedInUser ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-emerald-300 font-semibold">
                            <User className="w-4 h-4" />
                            Signed in as <strong className="text-white">{signedInUser.fullName}</strong> ({signedInUser.email})
                          </span>
                          <button
                            type="button"
                            onClick={handleCustomerLogout}
                            className="inline-flex items-center gap-1 text-stone-400 hover:text-rose-300 cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" /> Sign out
                          </button>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-stone-300">
                              Have a customer account? Sign in to prefill details &amp; link this order, or continue as Guest below.
                            </span>
                            <button
                              type="button"
                              onClick={() => setAuthPanelOpen((v) => !v)}
                              className="px-3 py-1 rounded-lg bg-white/10 hover:bg-white/15 text-teal-300 font-bold cursor-pointer shrink-0"
                            >
                              {authPanelOpen ? 'Continue as Guest' : 'Sign in / Register'}
                            </button>
                          </div>

                          {authPanelOpen && (
                            <form onSubmit={handleCustomerAuth} className="p-3 rounded-lg bg-[#121820] border border-white/10 space-y-2.5">
                              <div className="flex gap-1.5">
                                {(['login', 'register'] as const).map((mode) => (
                                  <button
                                    key={mode}
                                    type="button"
                                    onClick={() => {
                                      setAuthMode(mode);
                                      setAuthError('');
                                    }}
                                    className={`flex-1 py-1.5 rounded-lg font-bold capitalize cursor-pointer ${
                                      authMode === mode ? 'bg-teal-600 text-white' : 'bg-white/5 text-stone-400'
                                    }`}
                                  >
                                    {mode === 'login' ? 'Sign In' : 'Create Account'}
                                  </button>
                                ))}
                              </div>
                              {authError && <div className="text-red-400">{authError}</div>}
                              {authMode === 'register' && (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                  <input
                                    required
                                    placeholder="Full Name *"
                                    value={authForm.fullName}
                                    onChange={(e) => setAuthForm({ ...authForm, fullName: e.target.value })}
                                    className="px-3 py-2 rounded-lg bg-[#18181b] border border-white/15 text-white"
                                  />
                                  <input
                                    placeholder="Phone (Optional)"
                                    value={authForm.phone}
                                    onChange={(e) => setAuthForm({ ...authForm, phone: e.target.value })}
                                    className="px-3 py-2 rounded-lg bg-[#18181b] border border-white/15 text-white"
                                  />
                                </div>
                              )}
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                <input
                                  required
                                  type="email"
                                  placeholder="Email *"
                                  value={authForm.email}
                                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                                  className="px-3 py-2 rounded-lg bg-[#18181b] border border-white/15 text-white"
                                />
                                <input
                                  required
                                  type="password"
                                  placeholder="Password *"
                                  value={authForm.password}
                                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                                  className="px-3 py-2 rounded-lg bg-[#18181b] border border-white/15 text-white"
                                />
                              </div>
                              <button
                                type="submit"
                                disabled={authBusy}
                                className="px-4 py-2 rounded-lg bg-teal-600 text-white font-bold cursor-pointer"
                              >
                                {authBusy ? 'Please wait...' : authMode === 'login' ? 'Sign In & Prefill' : 'Create Account'}
                              </button>
                            </form>
                          )}
                        </div>
                      )}
                    </div>

                    {/* Customer Contact Form */}
                    <div className="space-y-3 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-stone-300 font-semibold mb-1">Full Name *</label>
                          <input
                            type="text"
                            required
                            value={clientName}
                            onChange={(e) => setClientName(e.target.value)}
                            placeholder="e.g. Riya Kapoor"
                            className="w-full px-3 py-2 rounded-lg bg-[#1c1c22] border border-white/15 text-white focus:outline-none focus:border-teal-400"
                          />
                        </div>
                        <div>
                          <label className="block text-stone-300 font-semibold mb-1">Email Address *</label>
                          <input
                            type="email"
                            required
                            value={clientEmail}
                            onChange={(e) => setClientEmail(e.target.value)}
                            placeholder="you@example.com"
                            className="w-full px-3 py-2 rounded-lg bg-[#1c1c22] border border-white/15 text-white focus:outline-none focus:border-teal-400"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-stone-300 font-semibold mb-1">Phone / WhatsApp (Optional)</label>
                          <input
                            type="tel"
                            value={clientPhone}
                            onChange={(e) => setClientPhone(e.target.value)}
                            placeholder="+91 9876543210 (optional)"
                            className="w-full px-3 py-2 rounded-lg bg-[#1c1c22] border border-white/15 text-white focus:outline-none focus:border-teal-400"
                          />
                        </div>
                        <div>
                          <label className="block text-stone-300 font-semibold mb-1">Preferred payment method</label>
                          <select
                            value={paymentMethod}
                            onChange={(e) => setPaymentMethod(e.target.value as any)}
                            className="w-full px-3 py-2 rounded-lg bg-[#1c1c22] border border-white/15 text-white focus:outline-none focus:border-teal-400"
                          >
                            <option value="UPI">UPI</option>
                            <option value="BankTransfer">Bank Transfer (NEFT/IMPS)</option>
                            <option value="Cash">Cash</option>
                            <option value="Other">Other / Coordinate later</option>
                          </select>
                        </div>
                      </div>

                      {/* Conditional Address Fields for Pendrive Delivery */}
                      {selectedMethod?.requiresAddress && (
                        <div className="p-3.5 rounded-xl bg-amber-500/5 border border-amber-500/30 space-y-2.5">
                          <div className="font-bold text-amber-200">
                            Pendrive Delivery Address (Required)
                          </div>
                          <input
                            type="text"
                            required
                            value={shippingAddress.line1}
                            onChange={(e) => setShippingAddress({ ...shippingAddress, line1: e.target.value })}
                            placeholder="Street Address / House & Road *"
                            className="w-full px-3 py-2 rounded-lg bg-[#1c1c22] border border-white/15 text-white"
                          />
                          <input
                            type="text"
                            value={shippingAddress.line2}
                            onChange={(e) => setShippingAddress({ ...shippingAddress, line2: e.target.value })}
                            placeholder="Apartment / Landmark (Optional)"
                            className="w-full px-3 py-2 rounded-lg bg-[#1c1c22] border border-white/15 text-white"
                          />
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <input
                              type="text"
                              required
                              value={shippingAddress.city}
                              onChange={(e) => setShippingAddress({ ...shippingAddress, city: e.target.value })}
                              placeholder="City *"
                              className="px-3 py-2 rounded-lg bg-[#1c1c22] border border-white/15 text-white"
                            />
                            <input
                              type="text"
                              required
                              value={shippingAddress.state}
                              onChange={(e) => setShippingAddress({ ...shippingAddress, state: e.target.value })}
                              placeholder="State *"
                              className="px-3 py-2 rounded-lg bg-[#1c1c22] border border-white/15 text-white"
                            />
                            <input
                              type="text"
                              required
                              value={shippingAddress.postalCode}
                              onChange={(e) => setShippingAddress({ ...shippingAddress, postalCode: e.target.value })}
                              placeholder="PIN Code *"
                              className="px-3 py-2 rounded-lg bg-[#1c1c22] border border-white/15 text-white font-mono"
                            />
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block text-stone-300 font-semibold mb-1">Project Notes (Optional)</label>
                        <textarea
                          rows={2}
                          value={notes}
                          onChange={(e) => setNotes(e.target.value)}
                          placeholder="Sharing links, deadlines, or instructions..."
                          className="w-full px-3 py-2 rounded-lg bg-[#1c1c22] border border-white/15 text-white resize-none focus:outline-none focus:border-teal-400"
                        />
                      </div>
                    </div>

                    {/* Privacy Notice & Two Unchecked Consent Boxes */}
                    <div className="rounded-xl border border-white/15 bg-[#111319] p-4 space-y-3 text-xs">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-white">Privacy Notice &amp; Order Terms (v{notice?.version || '1.0'})</span>
                        <button
                          type="button"
                          onClick={() => setNoticeModalOpen(true)}
                          className="text-teal-300 underline font-bold cursor-pointer"
                        >
                          Read full notice
                        </button>
                      </div>

                      <div className="max-h-36 overflow-y-auto space-y-2 pr-1 text-[11px] text-stone-300 leading-relaxed border-y border-white/10 py-2.5">
                        {(notice?.sections || []).map((sec) => (
                          <div key={sec.id}>
                            <strong className="text-white">{sec.number}. {sec.title}:</strong> {sec.body}
                          </div>
                        ))}
                      </div>

                      <label className="flex items-start gap-2.5 cursor-pointer select-none text-stone-200">
                        <input
                          type="checkbox"
                          checked={consentAccepted}
                          onChange={(e) => setConsentAccepted(e.target.checked)}
                          className="mt-0.5 rounded border-white/30 bg-[#1c1c22] text-teal-500 focus:ring-teal-500"
                        />
                        <span>
                          I have read and agree to the <strong>Privacy Notice and Order Terms</strong> (Required).
                        </span>
                      </label>

                      <label className="flex items-start gap-2.5 cursor-pointer select-none text-stone-300">
                        <input
                          type="checkbox"
                          checked={marketingOptIn}
                          onChange={(e) => setMarketingOptIn(e.target.checked)}
                          className="mt-0.5 rounded border-white/30 bg-[#1c1c22] text-teal-500 focus:ring-teal-500"
                        />
                        <span>
                          I agree to receive occasional updates and promotional offers from Novo Productions (Optional).
                        </span>
                      </label>
                    </div>

                    {checkoutError && (
                      <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/40 text-xs text-red-200">
                        {checkoutError}
                      </div>
                    )}

                    {declinedMessage && (
                      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/35 text-xs text-amber-200">
                        {declinedMessage}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setStep(2)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-bold text-stone-200 cursor-pointer"
                      >
                        <ArrowLeft className="w-4 h-4" /> Back to delivery
                      </button>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setConsentAccepted(false);
                            setDeclinedMessage(
                              'No order was placed and your cart remains saved. Accept the Privacy Notice whenever you are ready to proceed.'
                            );
                          }}
                          className="px-4 py-2.5 rounded-xl border border-white/20 text-stone-300 hover:bg-white/10 text-xs font-bold cursor-pointer"
                        >
                          Decline
                        </button>
                        <button
                          type="button"
                          onClick={validateStep3AndProceedReview}
                          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-teal-600 hover:bg-teal-500 text-white text-xs font-bold uppercase tracking-wider shadow-lg cursor-pointer"
                        >
                          <span>Accept &amp; Review Order</span>
                          <ArrowRight className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* RIGHT COLUMN: STICKY INVOICE SUMMARY */}
              <div className="lg:col-span-5 xl:col-span-5 lg:sticky lg:top-4">
                <CheckoutSummaryPanel
                  quote={activeQuote}
                  hasConfirmedOrder={Boolean(confirmedOrder)}
                  couponInput={couponInput}
                  onCouponInputChange={setCouponInput}
                  appliedCouponCode={appliedCouponCode}
                  couponError={couponError}
                  onApplyCoupon={handleApplyCoupon}
                  onRemoveCoupon={handleRemoveCoupon}
                  summaryCopied={summaryCopied}
                  onCopySummary={handleCopySummary}
                  onDownloadInvoice={handleDownloadInvoice}
                  onOpenInvoiceDetails={() => confirmedOrder && setShowInvoiceHtmlModal(true)}
                  actionNotice={actionNotice}
                  emailInput={emailInput}
                  onEmailInputChange={setEmailInput}
                  emailStatus={emailStatus}
                  onSendEmail={handleSendInvoiceEmail}
                  onSelectAllActions={handleSelectAllActions}
                  allActionsChecked={allActionsChecked}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* MOBILE STICKY SUMMARY TOGGLE BAR (non-overlapping below lg) */}
      {showWorkspace && !confirmedOrder && (
        <div className="lg:hidden fixed bottom-0 left-0 right-0 z-[100005] bg-[#141418]/95 backdrop-blur-md border-t border-white/15 px-4 py-3 flex items-center justify-between gap-3 shadow-2xl">
          <button
            type="button"
            onClick={() => setMobileSummaryOpen((v) => !v)}
            className="text-left min-w-0 cursor-pointer"
          >
            <div className="text-[10px] uppercase tracking-wider text-stone-400 font-semibold flex items-center gap-1">
              <span>Final Total</span>
              {mobileSummaryOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronUp className="w-3 h-3" />}
            </div>
            <div className="font-mono font-black text-lg text-[#ff5a1f] tabular-nums leading-tight">
              {formatNoCommaRupees(activeQuote.finalTotal)}
            </div>
          </button>

          {step === 1 && (
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-4 py-2.5 rounded-xl bg-teal-600 text-white text-xs font-bold uppercase tracking-wider cursor-pointer shrink-0"
            >
              Next: Delivery ›
            </button>
          )}
          {step === 2 && (
            <button
              type="button"
              disabled={!isDeliverySelectionValid}
              onClick={() => {
                setSubStep('form');
                setStep(3);
              }}
              className="px-4 py-2.5 rounded-xl bg-teal-600 disabled:opacity-40 text-white text-xs font-bold uppercase tracking-wider cursor-pointer shrink-0"
            >
              Next: Details ›
            </button>
          )}
          {step === 3 && subStep === 'form' && (
            <button
              type="button"
              onClick={validateStep3AndProceedReview}
              className="px-4 py-2.5 rounded-xl bg-teal-600 text-white text-xs font-bold uppercase tracking-wider cursor-pointer shrink-0"
            >
              Accept &amp; Review ›
            </button>
          )}
          {step === 3 && subStep === 'review' && (
            <button
              type="button"
              disabled={submittingOrder}
              onClick={handlePlaceOrder}
              className="px-4 py-2.5 rounded-xl bg-[#ea580c] disabled:opacity-50 text-white text-xs font-bold uppercase tracking-wider cursor-pointer shrink-0"
            >
              {submittingOrder ? 'Placing...' : 'Place Order'}
            </button>
          )}
        </div>
      )}

      {/* MOBILE EXPANDED SUMMARY SHEET */}
      {mobileSummaryOpen && showWorkspace && !confirmedOrder && (
        <div className="lg:hidden fixed inset-x-0 bottom-16 z-[100004] max-h-[65vh] overflow-y-auto p-4 bg-[#0B0D14]/98 border-t border-white/15 shadow-2xl">
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-bold text-stone-300 uppercase">Invoice Breakdown</span>
            <button type="button" onClick={() => setMobileSummaryOpen(false)} className="text-xs text-teal-400 underline cursor-pointer">
              Close
            </button>
          </div>
          <CheckoutSummaryPanel
            quote={activeQuote}
            hasConfirmedOrder={Boolean(confirmedOrder)}
            couponInput={couponInput}
            onCouponInputChange={setCouponInput}
            appliedCouponCode={appliedCouponCode}
            couponError={couponError}
            onApplyCoupon={handleApplyCoupon}
            onRemoveCoupon={handleRemoveCoupon}
            summaryCopied={summaryCopied}
            onCopySummary={handleCopySummary}
            onDownloadInvoice={handleDownloadInvoice}
            onOpenInvoiceDetails={() => confirmedOrder && setShowInvoiceHtmlModal(true)}
            actionNotice={actionNotice}
            emailInput={emailInput}
            onEmailInputChange={setEmailInput}
            emailStatus={emailStatus}
            onSendEmail={handleSendInvoiceEmail}
            onSelectAllActions={handleSelectAllActions}
            allActionsChecked={allActionsChecked}
          />
        </div>
      )}

      {/* HTML INVOICE MODAL POST-CONFIRMATION */}
      {showInvoiceHtmlModal && confirmedOrder && (
        <div
          className="fixed inset-0 z-[100025] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Invoice Details"
        >
          <div className="w-full max-w-3xl max-h-[90vh] rounded-2xl bg-[#0F172A] border border-white/15 shadow-2xl flex flex-col overflow-hidden">
            <div className="px-5 py-3.5 border-b border-white/10 flex items-center justify-between">
              <span className="font-mono font-bold text-sm text-white">
                Invoice Details · {confirmedOrder.invoiceNumber || confirmedOrder.orderNumber}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadInvoice}
                  className="px-3 py-1.5 rounded-lg bg-teal-600 text-white text-xs font-bold cursor-pointer"
                >
                  Download
                </button>
                <button
                  type="button"
                  onClick={() => setShowInvoiceHtmlModal(false)}
                  className="p-1.5 rounded-lg hover:bg-white/10 text-stone-300 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>
            <iframe
              title="Order Invoice HTML"
              srcDoc={confirmedOrder.htmlInvoice}
              className="w-full flex-1 min-h-[70vh] bg-[#090D14] border-0"
              sandbox="allow-same-origin"
            />
          </div>
        </div>
      )}

      <NoticeModal isOpen={noticeModalOpen} onClose={() => setNoticeModalOpen(false)} initialNotice={notice} />
    </div>
  );
};
