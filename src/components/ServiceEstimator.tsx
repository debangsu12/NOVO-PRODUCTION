import React, { useState, useMemo } from 'react';
import {
  Calculator,
  Sparkles,
  Check,
  ShoppingBag,
  Calendar,
  Copy,
  RotateCcw,
  Film,
  Layers,
  CheckCircle2,
  ShieldCheck,
  Plus,
  Minus,
  Trash2,
  Info,
} from 'lucide-react';
import {
  PRODUCT_CATALOG,
  calculateProductLinePricing,
  calculateReceiptSummary,
  formatINR,
  normalizeClipLengths,
  normalizePositiveWholeNumber,
} from '../data/productsData';
import { useCart } from '../context/CartContext';
import { ProductItem, ProductLineConfig } from '../types/product';

export interface ServiceEstimatorProps {
  onOpenBooking?: (scope: string) => void;
  onNavigateContact?: () => void;
}

const PRICED_STOREFRONT_PRODUCTS = PRODUCT_CATALOG.filter(
  (p) => !p.priceNotSet && p.cost > 0 && p.sale > 0
);
const FEATURED_CODES = ['SV9CP0H1', 'SV8CV1E2', 'SV5CV4E5', 'SV6CV3E4', 'SV2CC4S6', 'OF9FP5P4'];

export const ServiceEstimator: React.FC<ServiceEstimatorProps> = ({
  onOpenBooking,
  onNavigateContact,
}) => {
  const { addToCart } = useCart();

  const [selectedCode, setSelectedCode] = useState<string>('SV9CP0H1');
  const [imageCount, setImageCount] = useState<number>(4);
  const [imageInputRaw, setImageInputRaw] = useState<string>('4');
  const [clipLengths, setClipLengths] = useState<number[]>([120, 180]);
  const [newClipSeconds, setNewClipSeconds] = useState<string>('60');
  const [quantity, setQuantity] = useState<number>(1);
  const [copiedSummary, setCopiedSummary] = useState<boolean>(false);
  const [addedToCartFeedback, setAddedToCartFeedback] = useState<boolean>(false);

  const selectedProduct: ProductItem = useMemo(() => {
    return (
      PRICED_STOREFRONT_PRODUCTS.find((p) => p.code === selectedCode) ||
      PRICED_STOREFRONT_PRODUCTS[0]
    );
  }, [selectedCode]);

  const featuredProducts = useMemo(() => {
    const picked = FEATURED_CODES.map((c) =>
      PRICED_STOREFRONT_PRODUCTS.find((p) => p.code === c)
    ).filter(Boolean) as ProductItem[];
    return picked.length > 0 ? picked : PRICED_STOREFRONT_PRODUCTS.slice(0, 6);
  }, []);

  const activeConfig: ProductLineConfig | undefined = useMemo(() => {
    if (selectedProduct.pricingRule === 'photo_per_4') {
      return { imageCount: normalizePositiveWholeNumber(imageCount, 1) };
    }
    if (selectedProduct.pricingRule === 'video_over_300s') {
      return { clipLengths: normalizeClipLengths(clipLengths) };
    }
    return undefined;
  }, [selectedProduct.pricingRule, imageCount, clipLengths]);

  const linePricing = useMemo(() => {
    return calculateProductLinePricing(selectedProduct, activeConfig, quantity);
  }, [selectedProduct, activeConfig, quantity]);

  const summary = useMemo(() => {
    return calculateReceiptSummary(
      [
        {
          product: selectedProduct,
          quantity,
          config: activeConfig,
        },
      ],
      { includeServiceFee: false }
    );
  }, [selectedProduct, quantity, activeConfig]);

  const handleSelectProduct = (code: string) => {
    setSelectedCode(code);
    setQuantity(1);
    const next = PRICED_STOREFRONT_PRODUCTS.find((p) => p.code === code);
    if (next?.pricingRule === 'photo_per_4') {
      setImageCount(4);
      setImageInputRaw('4');
    } else if (next?.pricingRule === 'video_over_300s') {
      setClipLengths([120, 180]);
    }
  };

  const handleImageCountChange = (val: string) => {
    setImageInputRaw(val);
    const trimmed = val.trim();
    if (!trimmed) return;
    const parsed = Number(trimmed);
    if (Number.isInteger(parsed) && parsed >= 1) {
      setImageCount(Math.min(10000, parsed));
    }
  };

  const commitImageCountBlur = () => {
    const safe = normalizePositiveWholeNumber(Number(imageInputRaw), 1);
    setImageCount(safe);
    setImageInputRaw(String(safe));
  };

  const handleClipChange = (idx: number, raw: string) => {
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    setClipLengths((prev) => prev.map((c, i) => (i === idx ? Math.min(86400, parsed) : c)));
  };

  const handleAddClip = () => {
    const parsed = Number(newClipSeconds);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    setClipLengths((prev) => [...prev, Math.min(86400, parsed)]);
  };

  const handleRemoveClip = (idx: number) => {
    setClipLengths((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== idx) : prev));
  };

  const handleReset = () => {
    setSelectedCode('SV9CP0H1');
    setImageCount(4);
    setImageInputRaw('4');
    setClipLengths([120, 180]);
    setQuantity(1);
  };

  const handleAddToCart = () => {
    addToCart(selectedProduct, quantity, true, activeConfig);
    setAddedToCartFeedback(true);
    setTimeout(() => setAddedToCartFeedback(false), 2200);
  };

  const generateEstimateText = () => {
    return (
      `NOVO PRODUCTION - CATALOG ESTIMATE\n` +
      `--------------------------------------\n` +
      `Item: ${selectedProduct.name} (${selectedProduct.code})\n` +
      `Category: ${selectedProduct.category}\n` +
      (linePricing.configNote ? `Rule Details: ${linePricing.configNote}\n` : '') +
      `Quantity: ${quantity}\n` +
      `Original Price: ${formatINR(summary.grossSubtotal)}\n` +
      `Catalog Discount: -${formatINR(summary.totalDiscount)}\n` +
      `Final Total Payable: ${formatINR(summary.finalTotal)}\n` +
      `--------------------------------------`
    );
  };

  const handleCopyEstimate = () => {
    navigator.clipboard.writeText(generateEstimateText());
    setCopiedSummary(true);
    setTimeout(() => setCopiedSummary(false), 2000);
  };

  const handleBookEstimate = () => {
    const scope =
      `Catalog Estimate: ${quantity}x ${selectedProduct.name} (${selectedProduct.code})` +
      (linePricing.configNote ? ` — ${linePricing.configNote}` : '') +
      ` — Total: ${formatINR(summary.finalTotal)}`;
    if (onOpenBooking) {
      onOpenBooking(scope);
    } else if (onNavigateContact) {
      onNavigateContact();
    } else {
      const el = document.getElementById('contact');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section
      id="estimator"
      className="py-20 lg:py-28 bg-stone-100/60 dark:bg-[#0A0E17] border-y border-stone-200 dark:border-slate-800/80 relative overflow-hidden"
    >
      <div className="absolute top-0 right-1/4 w-96 h-96 bg-[#2A8080]/5 dark:bg-[#36D1DC]/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 left-1/4 w-96 h-96 bg-amber-500/5 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#2A8080] dark:text-[#36D1DC] mb-3 bg-[#E6F4F1] dark:bg-[#12232B] px-3.5 py-1 rounded-full border border-[#2A8080]/20">
              <Calculator className="w-3.5 h-3.5" />
              <span>Catalog Pricing Calculator</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold text-[#1A2E30] dark:text-white tracking-tight leading-tight">
              Interactive Service Estimator
            </h2>
            <p className="text-sm sm:text-base text-[#536060] dark:text-slate-400 mt-2.5 leading-relaxed">
              Calculate exact totals using our live pricing rules, including Photo Editing and Video Editing clip totals.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap self-start md:self-auto">
            <button
              type="button"
              onClick={() => handleSelectProduct('SV9CP0H1')}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-stone-700 dark:text-slate-300 hover:border-[#2A8080] dark:hover:border-[#36D1DC] transition-all cursor-pointer shadow-2xs"
            >
              Photo Editing
            </button>
            <button
              type="button"
              onClick={() => handleSelectProduct('SV8CV1E2')}
              className="text-xs font-semibold px-3 py-1.5 rounded-lg border border-stone-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-stone-700 dark:text-slate-300 hover:border-[#2A8080] dark:hover:border-[#36D1DC] transition-all cursor-pointer shadow-2xs"
            >
              Video Editing
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="p-1.5 rounded-lg border border-stone-200 dark:border-slate-800 text-stone-500 dark:text-slate-400 hover:text-stone-900 dark:hover:text-white hover:bg-stone-200/50 dark:hover:bg-slate-800 transition-all cursor-pointer"
              title="Reset calculator"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* 2-Column Estimator Console */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column */}
          <div className="lg:col-span-7 space-y-6">
            {/* Step 1: Select Catalog Product */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0D131F] border border-stone-200 dark:border-slate-800 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400 flex items-center gap-2">
                  <Film className="w-4 h-4 text-[#2A8080] dark:text-[#36D1DC]" />
                  <span>1. Choose Catalog Product</span>
                </label>
                <span className="text-[11px] font-mono font-bold text-[#2A8080] dark:text-[#36D1DC]">
                  {selectedProduct.code}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {featuredProducts.map((item) => {
                  const isSelected = selectedProduct.code === item.code;
                  return (
                    <button
                      key={item.code}
                      type="button"
                      onClick={() => handleSelectProduct(item.code)}
                      className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between ${
                        isSelected
                          ? 'border-[#2A8080] dark:border-[#36D1DC] bg-[#E6F4F1]/50 dark:bg-[#12232B] shadow-xs'
                          : 'border-stone-200 dark:border-slate-800/80 bg-stone-50/50 dark:bg-slate-900/40 hover:border-stone-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 mb-1.5">
                        <div>
                          <span className="font-mono text-[10px] font-bold text-[#2A8080] dark:text-[#36D1DC]">
                            {item.code}
                          </span>
                          <div className="text-xs font-bold text-[#1A2E30] dark:text-white leading-snug">
                            {item.name}
                          </div>
                        </div>
                        {isSelected && (
                          <CheckCircle2 className="w-4 h-4 text-[#2A8080] dark:text-[#36D1DC] shrink-0" />
                        )}
                      </div>

                      <div className="flex items-baseline justify-between mt-2 pt-2 border-t border-stone-100 dark:border-slate-800/60 text-[11px] font-mono">
                        <span className="text-orange-600 dark:text-orange-400 font-bold">
                          {item.discountPct && item.discountPct > 0 ? `${item.discountPct}% OFF` : ''}
                        </span>
                        <span className="font-bold text-emerald-600 dark:text-emerald-400">
                          {item.pricingRule === 'photo_per_4'
                            ? `Rs ${Math.round(item.sale)} per up to 4 images`
                            : formatINR(item.sale)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Full Storefront Dropdown */}
              <div>
                <label className="block text-[11px] font-semibold text-stone-500 dark:text-slate-400 mb-1.5">
                  Or pick any priced item from the storefront catalog ({PRICED_STOREFRONT_PRODUCTS.length} items):
                </label>
                <select
                  value={selectedProduct.code}
                  onChange={(e) => handleSelectProduct(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 dark:bg-slate-900 border border-stone-200 dark:border-slate-700 text-xs font-semibold text-[#1A2E30] dark:text-white focus:outline-hidden focus:ring-2 focus:ring-[#2A8080]"
                >
                  {PRICED_STOREFRONT_PRODUCTS.map((p) => (
                    <option key={p.code} value={p.code}>
                      {p.code} — {p.name} ({p.category}) — {formatINR(p.sale)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Step 2: Rule-Specific Inputs */}
            {selectedProduct.pricingRule === 'photo_per_4' && (
              <div className="p-6 rounded-2xl bg-white dark:bg-[#0D131F] border border-stone-200 dark:border-slate-800 shadow-xs space-y-4">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400 flex items-center gap-2">
                    <Layers className="w-4 h-4 text-[#2A8080] dark:text-[#36D1DC]" />
                    <span>2. Photo Editing Image Count</span>
                  </label>
                  <span className="text-[11px] font-mono font-bold text-teal-600 dark:text-teal-400">
                    Each unit covers up to 4 images.
                  </span>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const next = Math.max(1, imageCount - 1);
                        setImageCount(next);
                        setImageInputRaw(String(next));
                      }}
                      disabled={imageCount <= 1}
                      className="w-9 h-9 rounded-lg border border-stone-200 dark:border-slate-700 flex items-center justify-center cursor-pointer disabled:opacity-40"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="number"
                      min={1}
                      step={1}
                      value={imageInputRaw}
                      onChange={(e) => handleImageCountChange(e.target.value)}
                      onBlur={commitImageCountBlur}
                      className="w-24 px-3 py-2 text-center font-mono font-bold text-sm rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-[#1A2E30] dark:text-white"
                      aria-label="Number of images"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const next = imageCount + 1;
                        setImageCount(next);
                        setImageInputRaw(String(next));
                      }}
                      className="w-9 h-9 rounded-lg border border-stone-200 dark:border-slate-700 flex items-center justify-center cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {[1, 4, 5, 8, 12, 20].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => {
                          setImageCount(n);
                          setImageInputRaw(String(n));
                        }}
                        className={`px-2.5 py-1 rounded-md text-xs font-mono font-bold cursor-pointer ${
                          imageCount === n
                            ? 'bg-[#1A2E30] text-white dark:bg-white dark:text-slate-950'
                            : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300'
                        }`}
                      >
                        {n} img{n > 1 ? 's' : ''}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-500/20 text-xs flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Images: <strong>{linePricing.imageCount}</strong> → Units:{' '}
                    <strong>{linePricing.units}</strong> (Rs 50 per up to 4 images)
                  </span>
                  <span className="font-mono font-bold text-teal-700 dark:text-teal-300">
                    {formatINR(linePricing.unitSale)}
                  </span>
                </div>
              </div>
            )}

            {selectedProduct.pricingRule === 'video_over_300s' && (
              <div className="p-6 rounded-2xl bg-white dark:bg-[#0D131F] border border-stone-200 dark:border-slate-800 shadow-xs space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400 flex items-center gap-2">
                    <Film className="w-4 h-4 text-[#2A8080] dark:text-[#36D1DC]" />
                    <span>2. Clip Lengths (Seconds)</span>
                  </label>
                  <span
                    className={`text-[11px] font-mono font-bold px-2 py-0.5 rounded ${
                      linePricing.isDoubled
                        ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    Total: {linePricing.totalSeconds}s ({linePricing.isDoubled ? 'Over 5 min = 2x Base' : '≤ 5 min = Normal 1x'})
                  </span>
                </div>

                <div className="space-y-2">
                  {clipLengths.map((len, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-xs font-mono text-stone-500 w-16">Clip #{idx + 1}</span>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={len}
                        onChange={(e) => handleClipChange(idx, e.target.value)}
                        className="w-28 px-3 py-1.5 text-xs font-mono font-bold rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900 text-[#1A2E30] dark:text-white"
                      />
                      <span className="text-xs text-stone-400">seconds</span>
                      {clipLengths.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveClip(idx)}
                          className="ml-auto p-1.5 text-stone-400 hover:text-rose-500 cursor-pointer"
                          title="Remove clip"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-stone-100 dark:border-slate-800">
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={newClipSeconds}
                    onChange={(e) => setNewClipSeconds(e.target.value)}
                    className="w-24 px-2.5 py-1.5 text-xs font-mono rounded-lg border border-stone-200 dark:border-slate-700 bg-stone-50 dark:bg-slate-900"
                    placeholder="Seconds"
                  />
                  <button
                    type="button"
                    onClick={handleAddClip}
                    className="px-3 py-1.5 rounded-lg bg-[#2A8080] text-white text-xs font-bold hover:bg-[#1f6161] inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Clip</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setClipLengths([150, 150])}
                    className="px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-slate-800 text-[11px] font-mono cursor-pointer"
                  >
                    Try 300s (1x)
                  </button>
                  <button
                    type="button"
                    onClick={() => setClipLengths([150, 151])}
                    className="px-2.5 py-1.5 rounded-lg bg-stone-100 dark:bg-slate-800 text-[11px] font-mono cursor-pointer"
                  >
                    Try 301s (2x)
                  </button>
                </div>

                <div className="p-3 rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200 dark:border-slate-800 text-xs text-stone-600 dark:text-slate-300">
                  Videos longer than 5 minutes in total cost double.
                </div>
              </div>
            )}

            {/* Step 3: Quantity */}
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0D131F] border border-stone-200 dark:border-slate-800 shadow-xs space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400 flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#2A8080] dark:text-[#36D1DC]" />
                  <span>
                    {selectedProduct.pricingRule === 'fixed' ? '2. Quantity' : '3. Quantity'}
                  </span>
                </label>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    disabled={quantity <= 1}
                    className="w-8 h-8 rounded-lg border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-900 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="font-mono text-base font-bold text-[#1A2E30] dark:text-white px-2 min-w-8 text-center">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                    disabled={quantity >= 20}
                    className="w-8 h-8 rounded-lg border border-stone-200 dark:border-slate-800 bg-stone-50 dark:bg-slate-900 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-stone-50 dark:bg-slate-900/60 border border-stone-200/80 dark:border-slate-800 text-xs text-stone-600 dark:text-slate-300 space-y-2.5">
                <div className="flex items-start gap-2">
                  <Info className="w-4 h-4 text-[#2A8080] shrink-0 mt-0.5" />
                  <div className="space-y-1.5">
                    <div className="text-[10px] uppercase tracking-wider font-bold text-stone-500 dark:text-slate-400">
                      About this product
                    </div>
                    {selectedProduct.bio
                      .split(/\n\n+/)
                      .map((para) => para.trim())
                      .filter(Boolean)
                      .map((para, pIdx) => (
                        <p key={pIdx} className="leading-relaxed">
                          {para}
                        </p>
                      ))}
                  </div>
                </div>

                {selectedProduct.whatYouGet && selectedProduct.whatYouGet.length > 0 && (
                  <div className="pl-6 pt-1 border-t border-stone-200/70 dark:border-slate-800 space-y-1">
                    <div className="text-[10px] uppercase tracking-wider font-bold text-stone-500 dark:text-slate-400">
                      What you get
                    </div>
                    <ul className="space-y-1">
                      {selectedProduct.whatYouGet.map((bullet, bIdx) => (
                        <li key={bIdx} className="flex items-start gap-2">
                          <span className="mt-1.5 w-1 h-1 rounded-full bg-[#2A8080] shrink-0" />
                          <span>{bullet}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Column: Live Summary */}
          <div className="lg:col-span-5 sticky top-24 space-y-4">
            <div className="order-receipt-summary shadow-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F8FAFC]">
              <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-white/10">
                <h3 className="!border-b-0 !p-0 font-display font-extrabold text-base sm:text-lg text-[#0F172A] dark:text-white">
                  Catalog Price Breakdown
                </h3>
                <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-500/30 font-bold">
                  {selectedProduct.code}
                </span>
              </div>

              <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200/80 dark:border-white/5 text-xs space-y-1">
                <div className="flex justify-between items-center font-bold">
                  <span>{selectedProduct.name}</span>
                  <span className="text-teal-600 dark:text-teal-400 font-mono">Qty: {quantity}</span>
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  Category: {selectedProduct.category}
                </div>
                {linePricing.configNote && (
                  <div className="text-[11px] font-mono text-teal-700 dark:text-teal-300 pt-1 border-t border-slate-200 dark:border-white/5">
                    {linePricing.configNote}
                  </div>
                )}
              </div>

              <div className="receipt-line text-slate-600 dark:text-slate-300">
                <span>Original Price</span>
                <span className="font-mono font-bold text-[#0F172A] dark:text-white">
                  {formatINR(summary.grossSubtotal)}
                </span>
              </div>

              <div className="receipt-line discount-highlight text-teal-600 dark:text-teal-400 font-semibold">
                <span>
                  Discount {linePricing.discountPct ? `(${linePricing.discountPct}%)` : '(None)'}
                </span>
                <span className="font-mono font-bold text-teal-600 dark:text-teal-400">
                  -{formatINR(summary.totalDiscount)}
                </span>
              </div>

              <hr className="summary-divider border-slate-200 dark:border-white/10" />

              <div className="receipt-line total-line pt-1 text-[#0F172A] dark:text-white font-extrabold">
                <span className="text-sm font-bold">Final Total Payable</span>
                <span className="font-mono text-2xl font-black text-teal-600 dark:text-teal-400">
                  {formatINR(summary.finalTotal)}
                </span>
              </div>

              <div className="pt-2 space-y-2">
                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="w-full py-3.5 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs uppercase tracking-wider transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{addedToCartFeedback ? 'Added to Cart!' : 'Add Configured Item to Cart'}</span>
                </button>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleBookEstimate}
                    className="py-2.5 px-3 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-white/10 dark:hover:bg-white/15 text-[#0F172A] dark:text-white font-bold text-[11px] uppercase tracking-wider transition-colors flex items-center justify-center gap-1.5 cursor-pointer border border-slate-200 dark:border-white/10"
                  >
                    <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    <span>Book Consultation</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyEstimate}
                    className="py-2.5 px-3 rounded-xl bg-slate-50 hover:bg-slate-100 dark:bg-white/5 dark:hover:bg-white/10 text-slate-700 hover:text-[#0F172A] dark:text-stone-300 dark:hover:text-white font-semibold text-[11px] transition-colors flex items-center justify-center gap-1.5 cursor-pointer border border-slate-200 dark:border-white/10"
                  >
                    {copiedSummary ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        <span className="text-teal-600 dark:text-teal-400 font-bold">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-slate-500 dark:text-stone-400" />
                        <span>Copy Summary</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#0D131F] border border-stone-200 dark:border-slate-800 text-xs text-stone-600 dark:text-slate-400 space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-[#1A2E30] dark:text-white">
                <ShieldCheck className="w-4 h-4 text-[#2A8080] dark:text-[#36D1DC]" />
                <span>Server-Verified Catalog Pricing</span>
              </div>
              <p className="text-[11px] leading-relaxed">
                All prices match our central database and invoice studio. Need pricing for Print &amp; Service items marked Price on request? Request a quote via consultation booking.
              </p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
