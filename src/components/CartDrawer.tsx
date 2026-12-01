import React, { useState, useEffect, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ShoppingBag,
  X,
  Plus,
  Minus,
  Trash2,
  ArrowRight,
  MessageSquare,
  Send,
  ShieldCheck,
  Sparkles,
  Search,
  Check,
  CheckCircle2,
  FileText,
  Mail,
  User,
  Phone,
  MapPin,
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
  toPaise,
  fromPaise,
  halfUpRupeesFromPaise,
  isServiceFeeProduct,
} from '../data/productsData';
import { ProductItem } from '../types/product';
import {
  submitCustomerInquiry,
  ADMIN_NOTIFICATION_EMAIL,
  InquirySubmissionResult,
} from '../lib/invoiceDispatcher';
import { storeApi } from '../lib/storeApi';

interface CartDrawerProps {
  onNavigateToCatalog?: () => void;
  onOpenBooking?: (initialScope?: string) => void;
}

export const CartDrawer: React.FC<CartDrawerProps> = ({
  onNavigateToCatalog,
}) => {
  const {
    cart,
    totalCount,
    novoCreditsEarned,
    serviceFeeProduct,
    cartTotals,
    isCartOpen,
    closeCart,
    updateQuantity,
    updateItemConfig,
    removeFromCart,
    clearCartSilently,
    addToCartSilently,
  } = useCart();

  const [catalogList, setCatalogList] = useState<ProductItem[]>(PRODUCT_CATALOG);
  const [searchCode, setSearchCode] = useState('');
  const [quickQty, setQuickQty] = useState(1);
  const [quickAddError, setQuickAddError] = useState('');
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [clientName, setClientName] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [projectNote, setProjectNote] = useState('');

  const [isInquiryModalOpen, setIsInquiryModalOpen] = useState(false);
  const [isSubmittingInquiry, setIsSubmittingInquiry] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [inquiryResult, setInquiryResult] = useState<InquirySubmissionResult | null>(null);
  const [showInvoiceHtml, setShowInvoiceHtml] = useState(false);

  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; discountAmount: number } | null>(null);
  const [couponError, setCouponError] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'Razorpay' | 'Stripe' | 'PayPal'>('UPI');

  const [isClosing, setIsClosing] = useState(false);
  const [shouldRender, setShouldRender] = useState(isCartOpen);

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
            const cardLine = String(p.cardLine || p.short_description || ref?.cardLine || '');
            const about = String(p.about || p.detailed_description || ref?.bio || '');
            const whatYouGet =
              Array.isArray(p.whatYouGet) && p.whatYouGet.length > 0
                ? (p.whatYouGet as string[])
                : ref?.whatYouGet || [];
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
              cardLine,
              bio: about,
              description: about,
              whatYouGet,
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
    } else if (shouldRender) {
      setIsClosing(true);
      const timer = window.setTimeout(() => {
        setShouldRender(false);
        setIsClosing(false);
      }, 250);
      return () => clearTimeout(timer);
    }
  }, [isCartOpen, shouldRender]);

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
      setQuickAddError(`${matched.code} (${matched.name}) does not have a valid price and cannot be added to cart.`);
      return true;
    }

    const safeQty = Math.min(99, Math.max(1, Math.floor(Number(qtyValue) || 1)));
    addToCartSilently(matched, safeQty);
    setSearchCode('');
    setQuickQty(1);
    return true;
  };

  if (!shouldRender) return null;

  const handleCodeInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const entered = e.target.value;
    setSearchCode(entered);
    setQuickAddError('');
    if (entered.trim().length >= 6) {
      tryQuickAddByCode(entered, quickQty);
    }
  };

  const handleCodeKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const matched = tryQuickAddByCode(searchCode, quickQty);
      if (!matched && searchCode.trim()) {
        setQuickAddError(`Product code "${searchCode.trim().toUpperCase()}" is not available in the storefront catalogue.`);
      }
    }
  };

  const generateOrderText = () => {
    const itemsList = cart
      .map((item, idx) => {
        const pricing = calculateProductLinePricing(item.product, item.config, item.quantity);
        const ruleInfo = pricing.configNote ? ` [${pricing.configNote}]` : '';
        return `${idx + 1}. [${item.product.code}] ${item.product.name}${ruleInfo} x${item.quantity} = ${formatNoCommaRupees(pricing.lineSale)}`;
      })
      .join('\n');

    return (
      `*NOVO PRODUCTIONS ORDER INQUIRY*\n` +
      `-------------------------------------\n` +
      `*Client:* ${clientName || 'Valued Client'}\n` +
      `*Phone/WhatsApp:* ${clientPhone || 'Not provided'}\n` +
      `*Email:* ${clientEmail || 'Not provided'}\n` +
      `-------------------------------------\n` +
      `*Selected Items (${totalCount}):*\n${itemsList}\n` +
      `-------------------------------------\n` +
      `*Original Items Subtotal (Non-Discounted):* ${formatNoCommaRupees(cartTotals.grossSubtotal)}\n` +
      `*Catalog Discount Savings:* -${formatNoCommaRupees(cartTotals.totalDiscount)}\n` +
      `*Subtotal After Discount:* ${formatNoCommaRupees(cartTotals.netSubtotal)}\n` +
      `*Mandatory Service Fee${cartTotals.serviceFeeCode ? ` (${cartTotals.serviceFeeCode})` : ''}:* +${formatNoCommaRupees(cartTotals.serviceFee)}\n` +
      `*Round-Off Amount:* ${formatSignedRoundOff(cartTotals.roundOff)}\n` +
      `*Final Total Payable:* ${formatNoCommaRupees(cartTotals.finalTotal)}\n` +
      `*Novo Credits Earned:* +${novoCreditsEarned} Credits (₹${novoCreditsEarned} value)\n` +
      `-------------------------------------\n` +
      (projectNote ? `*Project Notes:* ${projectNote}\n` : '') +
      `Studio: Debangsu Chakraborty | Telco Colony, Jamshedpur`
    );
  };

  const whatsappCheckoutUrl = `https://wa.me/918986729644?text=${encodeURIComponent(generateOrderText())}`;

  const handleApplyCoupon = async () => {
    setCouponError('');
    try {
      const res = await storeApi.validateCoupon(couponInput.trim().toUpperCase(), Number(cartTotals.netSubtotal || 0));
      setAppliedCoupon({ code: res.code, discountAmount: round2(res.discountAmount) });
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : 'Invalid coupon code.');
    }
  };

  const couponSavingsPaise = appliedCoupon
    ? Math.min(toPaise(cartTotals.netSubtotal), toPaise(appliedCoupon.discountAmount))
    : 0;
  const finalPayableWithCoupon = appliedCoupon
    ? fromPaise(
        halfUpRupeesFromPaise(
          Math.max(0, toPaise(cartTotals.netSubtotal) - couponSavingsPaise) +
            toPaise(cartTotals.serviceFee)
        )
      )
    : cartTotals.finalTotal;

  const handleSubmitInquiry = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!clientName.trim() || !clientEmail.trim() || !clientPhone.trim()) {
      setCheckoutError('Please enter your name, email address, and phone number.');
      return;
    }

    const hasInvalidPriceItem = cart.some((item) => {
      const pricing = calculateProductLinePricing(item.product, item.config, item.quantity);
      return (
        item.product.priceNotSet ||
        item.product.cost <= 0 ||
        item.product.sale <= 0 ||
        pricing.unitSale <= 0 ||
        pricing.lineSale <= 0
      );
    });
    if (cart.length === 0 || hasInvalidPriceItem) {
      setCheckoutError('One or more items in your cart do not have a valid price. Please remove them before checkout.');
      return;
    }

    setCheckoutError('');
    setIsSubmittingInquiry(true);
    try {
      const orderRes = await storeApi.checkout({
        customerName: clientName.trim(),
        customerEmail: clientEmail.trim(),
        customerPhone: clientPhone.trim(),
        paymentMethod,
        couponCode: appliedCoupon?.code || '',
        notes: projectNote.trim(),
        shippingAddress: { line1: clientAddress.trim() || 'Digital Delivery Vault' },
        items: cart.map((item) => ({
          productCode: item.product.code,
          quantity: item.quantity,
          ...(item.config?.imageCount !== undefined ? { imageCount: item.config.imageCount } : {}),
          ...(item.config?.clipLengths !== undefined ? { clipLengths: item.config.clipLengths } : {}),
        })),
      });

      const backendOrderNumber = orderRes.orderNumber;
      let result: InquirySubmissionResult;
      try {
        result = await submitCustomerInquiry(
          {
            fullName: clientName.trim(),
            phone: clientPhone.trim(),
            email: clientEmail.trim(),
            address: clientAddress.trim(),
            notes: projectNote.trim(),
          },
          cart,
          cartTotals,
          serviceFeeProduct
        );
      } catch {
        result = {
          success: true,
          message: 'Order Inquiry Placed Successfully! We will contact you shortly.',
          inquiryId: backendOrderNumber,
          htmlInvoice: '',
          recipient: ADMIN_NOTIFICATION_EMAIL,
          timestamp: new Date().toISOString(),
        };
      }

      setInquiryResult({
        ...result,
        inquiryId: backendOrderNumber || result.inquiryId,
      });
      setAppliedCoupon(null);
      setCouponInput('');
      clearCartSilently();
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Unable to submit order. Please review your cart and try again.');
    } finally {
      setIsSubmittingInquiry(false);
    }
  };

  const handleCloseInquiryModal = () => {
    setIsInquiryModalOpen(false);
    setInquiryResult(null);
    setCheckoutError('');
    setShowInvoiceHtml(false);
  };

  const handleOpenInquiryForm = () => {
    setInquiryResult(null);
    setCheckoutError('');
    setShowInvoiceHtml(false);
    setIsInquiryModalOpen(true);
  };

  const quickPillars = [
    { code: 'SV9CP0H1', label: 'Photo Editing (Rs 50 / up to 4 images)' },
    { code: 'SV8CV1E2', label: 'Technical Video Editing (Rs 96.00)' },
    { code: 'SV5CV4E5', label: 'Gaming Video Editing (Rs 200.00)' },
    { code: 'OF9FP5P4', label: 'Full Post Production Suite (Rs 1,499.50)' },
  ];

  return (
    <div
      id="cart-overlay-modal"
      className={`cart-overlay-full-viewport text-slate-100 ${isClosing ? 'cart-overlay-closing closing' : ''}`}
      data-state={isClosing ? 'closing' : 'open'}
      role="dialog"
      aria-modal="true"
      aria-label="Shopping Cart Overlay"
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
                <span>Shopping Cart</span>
                <span className="text-xs px-2.5 py-0.5 rounded-full bg-teal-600 text-white font-mono font-bold">
                  {totalCount} {totalCount === 1 ? 'item' : 'items'}
                </span>
              </h2>
              <p className="text-[11px] text-slate-400">
                Novo Productions Storefront Cart &amp; Live Quote Summary
              </p>
            </div>
          </div>

          <div className="cart-quick-add-group">
            <div className="quick-add-inputs-row flex-1 flex items-center gap-2">
              <div className="relative flex-1 flex items-center min-w-[140px]">
                <Search className="w-4 h-4 text-stone-400 absolute left-3 pointer-events-none" />
                <input
                  id="cart-code-search"
                  type="text"
                  value={searchCode}
                  onChange={handleCodeInputChange}
                  onKeyDown={handleCodeKeyDown}
                  placeholder="Enter Product Code (e.g., SV9CP0H1, SV8CV1E2, OF9FP5P4)..."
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
        </div>

        {quickAddError && (
          <div className="mx-1 mb-3 px-4 py-2 rounded-xl bg-amber-950/60 border border-amber-500/40 text-amber-200 text-xs">
            {quickAddError}
          </div>
        )}

        {/* MAIN CART AREA */}
        {cart.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center p-8 space-y-6">
            <div className="w-20 h-20 rounded-full bg-white/5 border border-white/10 flex items-center justify-center text-stone-400">
              <ShoppingBag className="w-10 h-10 stroke-[1.5]" />
            </div>

            <div className="space-y-2 max-w-md">
              <h3 className="font-display font-bold text-2xl text-white">Your cart is currently empty</h3>
              <p className="text-xs sm:text-sm text-stone-400 leading-relaxed">
                Enter any valid product code above or explore our catalogue to configure Photo Editing, Video Editing, packs, software, and services.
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
          <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start pb-8">
            {/* LEFT COLUMN: ACTIVE ITEMS WITH ITEM DETAIL BOXES & LIVE RULE INPUTS */}
            <div className="lg:col-span-7 xl:col-span-8 space-y-4">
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

                    return (
                      <motion.div
                        key={item.product.code}
                        initial={{ opacity: 0, x: -16 }}
                        animate={{ opacity: 1, x: 0 }}
                        transition={{ duration: 0.25, delay: Math.min(idx * 0.04, 0.3) }}
                        className="cart-item-card rounded-xl border border-white/10 bg-[#141418] p-4 flex flex-col gap-3 transition-all hover:border-white/20"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="space-y-1.5 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-teal-500/20 text-teal-300 border border-teal-500/30">
                                {item.product.code}
                              </span>
                              <span className="text-[11px] text-stone-300 bg-white/5 px-2 py-0.5 rounded-full">
                                {item.product.category}
                              </span>
                            </div>

                            <h4 className="cart-item-title font-bold text-white text-sm sm:text-base leading-tight">
                              {item.product.name}
                            </h4>

                            {/* Card Line & Item Detail Box: About this product + What you get */}
                            {item.product.cardLine && (
                              <p className="text-xs font-medium text-teal-300 leading-snug">
                                {item.product.cardLine}
                              </p>
                            )}

                            <div className="rounded-lg bg-white/5 border border-white/10 p-3 space-y-2 text-xs">
                              <div>
                                <div className="text-[10px] uppercase tracking-wider font-bold text-stone-400 mb-1">
                                  About this product
                                </div>
                                <div className="space-y-1.5 text-stone-300 leading-relaxed">
                                  {item.product.bio
                                    .split(/\n\n+/)
                                    .map((para) => para.trim())
                                    .filter(Boolean)
                                    .map((para, pIdx) => (
                                      <p key={pIdx}>{para}</p>
                                    ))}
                                </div>
                              </div>

                              {(Boolean(item.product.whatYouGet?.length) ||
                                item.product.pricingRule === 'photo_per_4' ||
                                item.product.pricingRule === 'video_over_300s') && (
                                <div className="pt-1.5 border-t border-white/10 space-y-1">
                                  <div className="text-[10px] uppercase tracking-wider font-bold text-stone-400">
                                    What you get
                                  </div>
                                  {item.product.whatYouGet && item.product.whatYouGet.length > 0 && (
                                    <ul className="space-y-1 text-stone-300">
                                      {item.product.whatYouGet.map((bullet, bIdx) => (
                                        <li key={bIdx} className="flex items-start gap-2">
                                          <span className="mt-1.5 w-1 h-1 rounded-full bg-teal-400 shrink-0" />
                                          <span>{bullet}</span>
                                        </li>
                                      ))}
                                    </ul>
                                  )}
                                  {item.product.pricingRule === 'photo_per_4' && (
                                    <p className="text-[11px] text-teal-300 font-medium pt-0.5">
                                      Each unit covers up to 4 images.
                                    </p>
                                  )}
                                  {item.product.pricingRule === 'video_over_300s' && (
                                    <p className="text-[11px] text-teal-300 font-medium pt-0.5">
                                      Videos longer than 5 minutes in total cost double.
                                    </p>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => removeFromCart(item.product.code)}
                            className="cart-tap-target text-stone-400 hover:text-rose-400 p-2 rounded-lg hover:bg-white/5 transition-colors cursor-pointer flex items-center justify-center shrink-0"
                            title="Remove item"
                            aria-label={`Remove ${item.product.name}`}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>

                        {/* Interactive Photo Editing Rule Editor (SV9CP0H1) */}
                        {item.product.pricingRule === 'photo_per_4' && (
                          <div className="p-3 rounded-lg bg-[#1a242b] border border-teal-500/30 space-y-2">
                            <div className="flex flex-wrap items-center justify-between gap-3">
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
                                Units: <strong className="text-teal-300">{pricing.units}</strong> (Rs 50 per up to 4 images) •{' '}
                                <strong className="text-white">Rs {pricing.unitSale.toFixed(2)}</strong> / qty
                              </div>
                            </div>
                          </div>
                        )}

                        {/* Interactive Video Editing Rule Editor (>300s doubles rate) */}
                        {item.product.pricingRule === 'video_over_300s' && (
                          <div className="p-3 rounded-lg bg-[#1a242b] border border-teal-500/30 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-xs font-semibold text-teal-300">
                                Clip Lengths ({clips.length} {clips.length === 1 ? 'clip' : 'clips'} • Total: {pricing.totalSeconds}s)
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateItemConfig(item.product.code, { clipLengths: [...clips, 60] })
                                }
                                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold cursor-pointer"
                              >
                                <Plus className="w-3 h-3" />
                                <span>Add Clip</span>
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
                                      className="text-stone-400 hover:text-rose-400 cursor-pointer ml-0.5"
                                      aria-label={`Remove clip ${cIdx + 1}`}
                                    >
                                      <X className="w-3 h-3" />
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>

                            <div className="text-[11px] font-mono text-stone-300">
                              {pricing.isDoubled
                                ? `Over 5 minutes (${pricing.totalSeconds}s): Videos longer than 5 minutes in total cost double (Rs ${pricing.unitCost.toFixed(2)}, ${pricing.discountPct}% off → Rs ${pricing.unitSale.toFixed(2)})`
                                : `Up to 5 minutes (${pricing.totalSeconds}s): Normal base price Rs ${pricing.unitCost.toFixed(2)}, ${pricing.discountPct}% off → Rs ${pricing.unitSale.toFixed(2)}`}
                            </div>
                          </div>
                        )}

                        {/* Item Price Breakdown & Quantity Counter */}
                        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-white/10">
                          <div className="flex items-center gap-2.5 flex-wrap">
                            <span className="font-mono font-bold text-base text-white">
                              {item.product.pricingRule === 'photo_per_4'
                                ? `Rs ${pricing.lineSale.toFixed(2)} (Rs 50 per up to 4 images)`
                                : `Rs ${pricing.lineSale.toFixed(2)}`}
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
                              className="cart-tap-target p-2 text-stone-300 hover:bg-white/10 transition-colors cursor-pointer flex items-center justify-center min-w-[36px]"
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
                              className="cart-tap-target p-2 text-stone-300 hover:bg-white/10 transition-colors cursor-pointer flex items-center justify-center min-w-[36px]"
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
            </div>

            {/* RIGHT COLUMN: ORDER SUMMARY */}
            <div className="lg:col-span-5 xl:col-span-4 space-y-4">
              <div className="space-y-4 sticky top-4">
                {/* CARD 1: Order Receipt Summary */}
                <div className="rounded-2xl bg-[#141418] border border-white/10 p-5 shadow-2xl">
                  <h3 className="font-display font-bold text-lg text-white pb-3.5 border-b border-white/10 leading-snug">
                    Order Receipt Summary
                  </h3>

                  <div className="space-y-2.5 py-3.5 text-[13px]">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-stone-300">Original Items Subtotal (Non-Discounted)</span>
                      <span className="font-mono font-bold text-white tabular-nums shrink-0 text-right">
                        {formatNoCommaRupees(cartTotals.grossSubtotal)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <span className="font-bold text-emerald-400">Catalog Discount Savings</span>
                      <span className="font-mono font-bold text-emerald-400 tabular-nums shrink-0 text-right">
                        -{formatNoCommaRupees(cartTotals.totalDiscount)}
                      </span>
                    </div>
                  </div>

                  <div className="border-t border-white/10" />

                  <div className="space-y-2.5 py-3.5 text-[13px]">
                    <div className="flex items-center justify-between gap-4">
                      <span className="text-stone-300">Subtotal After Discount</span>
                      <span className="font-mono text-stone-200 tabular-nums shrink-0 text-right">
                        {formatNoCommaRupees(cartTotals.netSubtotal)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <span className="text-stone-300">
                        Mandatory Service Fee{cartTotals.serviceFeeCode ? ` (${cartTotals.serviceFeeCode})` : ''}
                      </span>
                      <span className="font-mono text-stone-200 tabular-nums shrink-0 text-right">
                        +{formatNoCommaRupees(cartTotals.serviceFee)}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-4">
                      <span className="text-stone-300">Round-Off Amount</span>
                      <span className="font-mono text-stone-200 tabular-nums shrink-0 text-right">
                        {formatSignedRoundOff(cartTotals.roundOff)}
                      </span>
                    </div>
                  </div>

                  <div className="border-t border-white/10" />

                  <div className="pt-4 flex items-center justify-between gap-4">
                    <span className="font-bold text-[15px] text-white">Final Total Payable</span>
                    <span className="font-mono font-black text-2xl text-[#ff5a1f] tabular-nums shrink-0 text-right leading-none">
                      {formatNoCommaRupees(cartTotals.finalTotal)}
                    </span>
                  </div>
                </div>

                {/* CARD 2: Novo Credits + Optional Client Details + Actions */}
                <div className="rounded-2xl bg-[#141418] border border-white/10 p-5 space-y-3.5 shadow-2xl">
                  <div className="flex items-center justify-between gap-2 flex-wrap px-3.5 py-2.5 rounded-xl bg-[#21190c] border border-amber-500/35 text-xs">
                    <span className="flex items-center gap-2 font-semibold text-amber-100">
                      <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>Novo Credits Earned:</span>
                    </span>
                    <span className="font-mono font-bold text-amber-300 bg-[#4b3510] border border-amber-500/20 px-2.5 py-0.5 rounded-full tabular-nums">
                      +{novoCreditsEarned} Credits (₹{novoCreditsEarned} value)
                    </span>
                  </div>

                  <div className="border-t border-white/10 pt-3">
                    <button
                      type="button"
                      onClick={() => setIsCheckingOut(!isCheckingOut)}
                      className="w-full text-left py-0.5 text-[13px] font-bold text-[#36D1DC] flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3.5 h-3.5 shrink-0" />
                        <span>Add Client Details for Direct WhatsApp/Booking</span>
                      </span>
                      <span className="text-xs font-normal underline text-stone-400 shrink-0">
                        Optional
                      </span>
                    </button>

                    {isCheckingOut && (
                      <div className="mt-2.5 space-y-2 p-3 rounded-xl bg-[#1c1c22] border border-white/10 text-xs">
                        <div>
                          <label className="block text-[11px] text-stone-300 mb-1">Your Name</label>
                          <input
                            type="text"
                            placeholder="e.g. Rahul Sharma"
                            value={clientName}
                            onChange={(e) => setClientName(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg bg-[#141418] border border-white/15 text-white focus:outline-[#2A8080]"
                          />
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="block text-[11px] text-stone-300 mb-1">WhatsApp / Phone</label>
                            <input
                              type="tel"
                              placeholder="+91..."
                              value={clientPhone}
                              onChange={(e) => setClientPhone(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg bg-[#141418] border border-white/15 text-white focus:outline-[#2A8080]"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-stone-300 mb-1">Email</label>
                            <input
                              type="email"
                              placeholder="client@mail.com"
                              value={clientEmail}
                              onChange={(e) => setClientEmail(e.target.value)}
                              className="w-full px-3 py-1.5 rounded-lg bg-[#141418] border border-white/15 text-white focus:outline-[#2A8080]"
                            />
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] text-stone-300 mb-1">Project Brief / Notes</label>
                          <textarea
                            rows={2}
                            placeholder="Instructions..."
                            value={projectNote}
                            onChange={(e) => setProjectNote(e.target.value)}
                            className="w-full px-3 py-1.5 rounded-lg bg-[#141418] border border-white/15 text-white focus:outline-[#2A8080] resize-none"
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-2.5 pt-0.5">
                    <button
                      type="button"
                      onClick={handleOpenInquiryForm}
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-[#ea580c] hover:bg-[#f97316] text-white font-bold text-xs uppercase tracking-wider transition-colors shadow-md cursor-pointer min-h-[46px]"
                    >
                      <Send className="w-4 h-4" />
                      <span>CONFIRM INQUIRY / CHECKOUT</span>
                    </button>

                    <a
                      href={whatsappCheckoutUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="w-full inline-flex items-center justify-center gap-2 px-4 py-3.5 rounded-xl bg-[#059669] hover:bg-[#10b981] text-white font-bold text-xs uppercase tracking-wider transition-colors shadow-md cursor-pointer min-h-[46px]"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>ORDER VIA WHATSAPP</span>
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* MOBILE CHECKOUT BAR */}
        {cart.length > 0 && !isInquiryModalOpen && (
          <div className="lg:hidden fixed bottom-0 left-0 right-0 p-3 bg-[#141418]/95 backdrop-blur-md border-t border-white/10 z-50 flex items-center justify-between gap-3 shadow-2xl">
            <div className="flex flex-col min-w-[90px]">
              <span className="text-[10px] uppercase tracking-wider text-stone-400 font-medium">Final Total Payable</span>
              <span className="font-mono text-base sm:text-lg font-black text-[#ff5a1f] tabular-nums leading-tight">
                {formatNoCommaRupees(cartTotals.finalTotal)}
              </span>
            </div>
            <button
              type="button"
              onClick={handleOpenInquiryForm}
              className="flex-1 py-3 px-4 rounded-xl bg-[#ea580c] hover:bg-[#f97316] text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg min-h-[44px] cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>CONFIRM INQUIRY / CHECKOUT</span>
            </button>
          </div>
        )}

        {/* CHECKOUT MODAL */}
        {isInquiryModalOpen && (
          <div
            className="fixed inset-0 z-[100000] bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="inquiry-form-title"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.9, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="w-full max-w-lg bg-[#141418] border border-white/15 rounded-2xl p-5 sm:p-6 shadow-2xl space-y-4 my-auto relative"
            >
              <button
                type="button"
                onClick={handleCloseInquiryModal}
                className="absolute top-4 right-4 p-2 rounded-lg text-stone-400 hover:text-white bg-white/5 hover:bg-white/10 transition-colors cursor-pointer"
                aria-label="Close inquiry modal"
              >
                <X className="w-5 h-5" />
              </button>

              {inquiryResult ? (
                <div className="py-4 text-center space-y-4">
                  <div className="w-16 h-16 rounded-full bg-emerald-950/60 border border-emerald-500/40 text-emerald-400 flex items-center justify-center mx-auto shadow-lg">
                    <CheckCircle2 className="w-10 h-10" />
                  </div>

                  <div className="space-y-1.5">
                    <h3 className="font-display font-bold text-xl sm:text-2xl text-white">
                      Order Placed Successfully!
                    </h3>
                    <p className="text-sm text-stone-300">We will contact you shortly.</p>
                  </div>

                  <div className="p-3.5 rounded-xl bg-white/5 border border-white/10 text-xs text-left space-y-1.5 font-mono">
                    <div className="flex justify-between text-stone-400">
                      <span>Order Reference:</span>
                      <span className="font-bold text-[#36D1DC]">{inquiryResult.inquiryId}</span>
                    </div>
                  </div>

                  {showInvoiceHtml && inquiryResult.htmlInvoice && (
                    <div className="text-left p-2 rounded-xl bg-black/60 border border-white/10 overflow-hidden">
                      <iframe
                        srcDoc={inquiryResult.htmlInvoice}
                        sandbox=""
                        title="Order Invoice"
                        className="w-full h-56 rounded-lg border-0 bg-[#090D14]"
                      />
                    </div>
                  )}

                  <div className="flex flex-col sm:flex-row gap-2 pt-2">
                    {inquiryResult.htmlInvoice && (
                      <button
                        type="button"
                        onClick={() => setShowInvoiceHtml(!showInvoiceHtml)}
                        className="flex-1 py-2.5 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-stone-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>{showInvoiceHtml ? 'Hide HTML Invoice' : 'View HTML Invoice'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        handleCloseInquiryModal();
                        closeCart();
                      }}
                      className="flex-1 py-2.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold uppercase tracking-wider inline-flex items-center justify-center gap-1.5 cursor-pointer shadow-md"
                    >
                      <Check className="w-4 h-4" />
                      <span>Done</span>
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmitInquiry} className="space-y-4">
                  <div>
                    <h3 id="inquiry-form-title" className="font-display font-bold text-lg sm:text-xl text-white flex items-center gap-2">
                      <Send className="w-5 h-5 text-teal-400" />
                      <span>Confirm Order &amp; Checkout</span>
                    </h3>
                    <p className="text-xs text-stone-400 mt-0.5">
                      Enter your contact details to submit your order. Server verifies item pricing on submission.
                    </p>
                  </div>

                  {checkoutError && (
                    <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-rose-300 text-xs font-medium">
                      {checkoutError}
                    </div>
                  )}

                  <div className="p-3 rounded-xl bg-[#1c1c22] border border-white/10 space-y-2.5 text-xs">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Promo Coupon"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                        className="flex-1 px-3 py-2 rounded-lg bg-[#141418] border border-white/15 text-white font-mono uppercase text-xs"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        className="px-3.5 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 text-white font-bold cursor-pointer"
                      >
                        Apply
                      </button>
                    </div>
                    {couponError && <div className="text-[11px] text-rose-400">{couponError}</div>}
                    {appliedCoupon && (
                      <div className="text-[11px] text-emerald-400 font-semibold">
                        Coupon {appliedCoupon.code} applied: -₹{appliedCoupon.discountAmount.toFixed(2)} savings
                      </div>
                    )}
                    <div>
                      <label className="block text-[11px] text-stone-400 mb-1">Payment Method</label>
                      <div className="grid grid-cols-4 gap-1.5">
                        {(['UPI', 'Razorpay', 'Stripe', 'PayPal'] as const).map((gw) => (
                          <button
                            key={gw}
                            type="button"
                            onClick={() => setPaymentMethod(gw)}
                            className={`py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                              paymentMethod === gw
                                ? 'border-teal-500 bg-teal-500/20 text-teal-300'
                                : 'border-white/10 bg-[#141418] text-stone-400'
                            }`}
                          >
                            {gw}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  <div className="p-3 rounded-xl bg-slate-900/80 border border-white/10 flex items-center justify-between text-xs">
                    <div>
                      <span className="text-stone-400">Final Total Payable:</span>
                      <span className="font-mono font-bold text-base text-[#ff5a1f] ml-2 tabular-nums">
                        {formatNoCommaRupees(finalPayableWithCoupon)}
                      </span>
                    </div>
                    <span className="font-mono text-stone-400">{totalCount} Items</span>
                  </div>

                  <div className="space-y-3 text-xs">
                    <div>
                      <label className="block text-stone-300 font-semibold mb-1 flex items-center gap-1.5">
                        <User className="w-3.5 h-3.5 text-teal-400" />
                        <span>Full Name <span className="text-rose-400">*</span></span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Rahul Sharma"
                        value={clientName}
                        onChange={(e) => setClientName(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#1c1c22] border border-white/15 text-white placeholder-stone-500 focus:outline-none focus:border-teal-500 text-xs sm:text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-stone-300 font-semibold mb-1 flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-teal-400" />
                          <span>Phone / WhatsApp <span className="text-rose-400">*</span></span>
                        </label>
                        <input
                          type="tel"
                          required
                          placeholder="+91 98765 43210"
                          value={clientPhone}
                          onChange={(e) => setClientPhone(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#1c1c22] border border-white/15 text-white placeholder-stone-500 focus:outline-none focus:border-teal-500 text-xs sm:text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-stone-300 font-semibold mb-1 flex items-center gap-1.5">
                          <Mail className="w-3.5 h-3.5 text-teal-400" />
                          <span>Email Address <span className="text-rose-400">*</span></span>
                        </label>
                        <input
                          type="email"
                          required
                          placeholder="client@example.com"
                          value={clientEmail}
                          onChange={(e) => setClientEmail(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-xl bg-[#1c1c22] border border-white/15 text-white placeholder-stone-500 focus:outline-none focus:border-teal-500 text-xs sm:text-sm"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-stone-300 font-semibold mb-1 flex items-center gap-1.5">
                        <MapPin className="w-3.5 h-3.5 text-stone-400" />
                        <span>Delivery / Contact Address <span className="text-[10px] text-stone-400 font-normal">(Optional)</span></span>
                      </label>
                      <input
                        type="text"
                        placeholder="City, State, or Address..."
                        value={clientAddress}
                        onChange={(e) => setClientAddress(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-xl bg-[#1c1c22] border border-white/15 text-white placeholder-stone-500 focus:outline-none focus:border-teal-500 text-xs sm:text-sm"
                      />
                    </div>

                    <div>
                      <label className="block text-stone-300 font-semibold mb-1">
                        <span>Project Brief / Notes <span className="text-[10px] text-stone-400 font-normal">(Optional)</span></span>
                      </label>
                      <textarea
                        rows={2}
                        placeholder="Instructions..."
                        value={projectNote}
                        onChange={(e) => setProjectNote(e.target.value)}
                        className="w-full px-3.5 py-2 rounded-xl bg-[#1c1c22] border border-white/15 text-white placeholder-stone-500 focus:outline-none focus:border-teal-500 text-xs resize-none"
                      />
                    </div>
                  </div>

                  <div className="pt-2 flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      onClick={handleCloseInquiryModal}
                      className="py-3 px-4 rounded-xl bg-white/10 hover:bg-white/15 text-stone-300 text-xs font-semibold transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={isSubmittingInquiry || !clientName.trim() || !clientEmail.trim() || !clientPhone.trim()}
                      className="flex-1 py-3 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 shadow-lg transition-all cursor-pointer min-h-[44px]"
                    >
                      {isSubmittingInquiry ? (
                        <span>Submitting Order...</span>
                      ) : (
                        <>
                          <Send className="w-4 h-4" />
                          <span>Submit Order</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}
            </motion.div>
          </div>
        )}
      </div>
    </div>
  );
};
