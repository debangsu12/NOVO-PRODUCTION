import React, { useState, useMemo, useEffect } from 'react';
import {
  Search,
  ShoppingBag,
  Plus,
  Minus,
  Check,
  Tag,
  ArrowLeft,
  SlidersHorizontal,
  Sparkles,
  Layers,
  Video,
  Box,
  BookOpen,
  ShieldCheck,
  X,
  Trash2,
  Sliders,
  Info,
} from 'lucide-react';
import {
  PRODUCT_CATALOG,
  findRenewedCatalogProduct,
  stripCatalogCodePrefix,
  parsePositivePrice,
  CATEGORY_FILTERS,
  CORE_PILLAR_CODES,
  calculateProductLinePricing,
  round2,
} from '../data/productsData';
import { ProductItem, ProductGroup, ProductLineConfig } from '../types/product';
import { useCart } from '../context/CartContext';
import { OrderGuideModal, GUIDE_STORAGE_KEY } from './OrderGuideModal';
import { dispatchCartAddAnimation } from './FloatingCartBadgePortal';
import { storeApi } from '../lib/storeApi';

interface ProductsPageProps {
  onBackToHome: () => void;
  onOpenBooking: (serviceName?: string) => void;
  initialGroup?: string;
  targetPillarCode?: string;
}

function mapCategorySlugToGroup(slugOrName: string): ProductGroup {
  const s = String(slugOrName || '').toLowerCase();
  if (s.includes('offer') || s.includes('pack') && !s.includes('software')) return 'offers';
  if (s.includes('service-fee') || s.includes('service fee')) return 'service_fee';
  if (s.includes('software-pack') || s.includes('software pack')) return 'packages';
  if (s.includes('software')) return 'software';
  if (s.includes('print')) return 'print_service';
  return 'services';
}

export const ProductsPage: React.FC<ProductsPageProps> = ({
  onBackToHome,
  onOpenBooking,
  initialGroup = 'all',
  targetPillarCode,
}) => {
  const { cart, addToCart, openCart, totalCount } = useCart();
  const [liveProducts, setLiveProducts] = useState<ProductItem[]>(PRODUCT_CATALOG);
  const [selectedGroup, setSelectedGroup] = useState<string>(initialGroup);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'featured' | 'price-asc' | 'price-desc' | 'discount'>('featured');
  const [highlightedCode, setHighlightedCode] = useState<string | null>(targetPillarCode || null);
  const [justAddedCode, setJustAddedCode] = useState<string | null>(null);
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);

  // Interactive Product Detail Box state
  const [detailProduct, setDetailProduct] = useState<ProductItem | null>(null);
  const [detailQty, setDetailQty] = useState<number>(1);
  const [imageCountInput, setImageCountInput] = useState<string>('4');
  const [clipInputs, setClipInputs] = useState<string[]>(['60']);

  // Fetch live storefront products from backend SQLite so admin price/status edits appear immediately
  useEffect(() => {
    let active = true;
    storeApi
      .getProducts()
      .then((res) => {
        if (!active || !Array.isArray(res.products) || res.products.length === 0) return;
        const normalized: ProductItem[] = [];
        for (const p of res.products) {
          const code = stripCatalogCodePrefix(p.product_code || p.code || p.sku);
          if (!code) continue;
          const ref = findRenewedCatalogProduct(code);
          if (ref && !ref.storefrontVisible) continue;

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

          const discountText = priceNotSet
            ? 'Not set'
            : discountPct && discountPct > 0
              ? `${discountPct}%`
              : '0%';
          const cardLine = String(p.cardLine || p.short_description || ref?.cardLine || '').trim();
          const about = String(p.about || p.detailed_description || ref?.bio || '').trim();
          const whatYouGet =
            Array.isArray(p.whatYouGet) && p.whatYouGet.length > 0
              ? (p.whatYouGet as string[])
              : ref?.whatYouGet || [];
          const categoryName = String(p.category_name || ref?.category || 'Services');
          const group = ref?.group || mapCategorySlugToGroup(p.category_slug || categoryName);

          normalized.push({
            sl: Number(p.sortOrder ?? ref?.sl ?? normalized.length + 1),
            code,
            name: String(p.name || ref?.name || code),
            cost,
            discountPct,
            discount_pct: discountText,
            sale,
            category: categoryName,
            categoryId: String(p.category_id || ref?.categoryId || 'cat_services'),
            group,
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
            isService: Boolean(p.is_service ?? ref?.isService ?? (group === 'services' || group === 'offers')),
            tags: ref?.tags || [categoryName, code],
            discount: discountText,
            originalPrice: cost,
            salePrice: sale,
            originalPriceINR: cost,
            salePriceINR: sale,
          });
        }
        if (normalized.length > 0) {
          normalized.sort((a, b) => a.sl - b.sl);
          setLiveProducts(normalized);
        }
      })
      .catch(() => {
        // Fallback to static renewed catalog cleanly
      });
    return () => {
      active = false;
    };
  }, []);

  // Automatically show the ordering guide when entering Products & Services unless dismissed
  useEffect(() => {
    try {
      const isGuideDismissed = localStorage.getItem(GUIDE_STORAGE_KEY) === 'true';
      if (!isGuideDismissed) {
        const timer = setTimeout(() => setIsGuideOpen(true), 300);
        return () => clearTimeout(timer);
      }
    } catch {
      // ignore storage access issues
    }
  }, []);

  useEffect(() => {
    if (initialGroup) setSelectedGroup(initialGroup);
    if (targetPillarCode) {
      setSelectedGroup('all');
      setSearchQuery('');
      setHighlightedCode(targetPillarCode);
      const timer = setTimeout(() => {
        const el = document.getElementById(`product-${targetPillarCode}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }, 150);
      const clearTimer = setTimeout(() => setHighlightedCode(null), 4500);
      return () => {
        clearTimeout(timer);
        clearTimeout(clearTimer);
      };
    }
  }, [initialGroup, targetPillarCode]);

  const openDetailBox = (product: ProductItem) => {
    setDetailProduct(product);
    setDetailQty(1);
    const existing = cart.find((i) => i.product.code === product.code);
    if (product.pricingRule === 'photo_per_4') {
      setImageCountInput(String(existing?.config?.imageCount || 4));
    } else if (product.pricingRule === 'video_over_300s') {
      const clips = existing?.config?.clipLengths;
      setClipInputs(clips && clips.length > 0 ? clips.map(String) : ['60']);
    }
  };

  // Dynamic category counts derived from active storefront products
  const dynamicFilters = useMemo(() => {
    return CATEGORY_FILTERS.map((f) => ({
      ...f,
      count:
        f.id === 'all'
          ? liveProducts.length
          : liveProducts.filter((p) => p.group === f.id).length,
    }));
  }, [liveProducts]);

  // Filter & Sort Products
  const filteredProducts = useMemo(() => {
    let result = liveProducts.filter((item) => item.storefrontVisible !== false);

    if (selectedGroup === 'pillars') {
      result = result.filter((item) => CORE_PILLAR_CODES.includes(item.code));
    } else if (selectedGroup !== 'all') {
      result = result.filter((item) => item.group === selectedGroup);
    }

    if (searchQuery.trim()) {
      const tokens = searchQuery.toLowerCase().trim().split(/\s+/);
      result = result.filter((item) => {
        const itemText = `${item.name} ${item.code} npb-${item.code} ${item.category} ${item.cardLine || ''} ${item.bio} ${(item.whatYouGet || []).join(' ')} ${(item.tags || []).join(' ')} ${item.group}`.toLowerCase();
        return tokens.every((token) => itemText.includes(token));
      });
    }

    return [...result].sort((a, b) => {
      if (sortBy === 'price-asc') {
        if (a.priceNotSet !== b.priceNotSet) return a.priceNotSet ? 1 : -1;
        return a.sale - b.sale;
      }
      if (sortBy === 'price-desc') {
        if (a.priceNotSet !== b.priceNotSet) return a.priceNotSet ? 1 : -1;
        return b.sale - a.sale;
      }
      if (sortBy === 'discount') {
        return (b.discountPct || 0) - (a.discountPct || 0);
      }
      return a.sl - b.sl;
    });
  }, [liveProducts, selectedGroup, searchQuery, sortBy]);

  const getItemCartQty = (code: string) => {
    const item = cart.find((i) => i.product.code === code);
    return item ? item.quantity : 0;
  };

  const getGroupIcon = (group: ProductGroup) => {
    switch (group) {
      case 'services':
        return <Video className="w-3.5 h-3.5" />;
      case 'offers':
        return <Sparkles className="w-3.5 h-3.5" />;
      case 'software':
        return <Layers className="w-3.5 h-3.5" />;
      case 'print_service':
        return <Box className="w-3.5 h-3.5" />;
      default:
        return <Tag className="w-3.5 h-3.5" />;
    }
  };

  // Live pricing preview inside Detail Box Modal
  const parsedImageCount = Number(imageCountInput);
  const isImageCountValid =
    Number.isInteger(parsedImageCount) && parsedImageCount >= 1 && parsedImageCount <= 10000;

  const parsedClips = clipInputs.map((v) => Number(v));
  const areClipsValid =
    parsedClips.length > 0 && parsedClips.every((n) => Number.isFinite(n) && n > 0 && n <= 86400);

  const detailPricing = useMemo(() => {
    if (!detailProduct) return null;
    if (detailProduct.pricingRule === 'photo_per_4') {
      const safeCount = isImageCountValid ? parsedImageCount : 1;
      return calculateProductLinePricing(detailProduct, { imageCount: safeCount }, detailQty);
    }
    if (detailProduct.pricingRule === 'video_over_300s') {
      const safeClips = areClipsValid ? parsedClips : [60];
      return calculateProductLinePricing(detailProduct, { clipLengths: safeClips }, detailQty);
    }
    return calculateProductLinePricing(detailProduct, undefined, detailQty);
  }, [detailProduct, detailQty, isImageCountValid, parsedImageCount, areClipsValid, parsedClips]);

  const handleDetailAddToCart = (e: React.MouseEvent<HTMLButtonElement>) => {
    if (!detailProduct || detailProduct.priceNotSet || detailProduct.cost <= 0 || detailProduct.sale <= 0) return;
    let config: ProductLineConfig | undefined;
    if (detailProduct.pricingRule === 'photo_per_4') {
      if (!isImageCountValid) return;
      config = { imageCount: parsedImageCount };
    } else if (detailProduct.pricingRule === 'video_over_300s') {
      if (!areClipsValid) return;
      config = { clipLengths: parsedClips.map((n) => round2(n)) };
    }

    addToCart(detailProduct, detailQty, false, config);
    setJustAddedCode(detailProduct.code);
    dispatchCartAddAnimation(e, `+${detailQty}`, detailProduct.code);
    setTimeout(() => setJustAddedCode(null), 1800);
    setDetailProduct(null);
  };

  return (
    <div
      id="products-services"
      className="min-h-screen bg-stone-50 dark:bg-[#090D14] text-[#1A2E30] dark:text-[#F0F6F6] pt-20 pb-28 transition-colors scroll-mt-20"
    >
      {/* Top Banner & Header Breadcrumb */}
      <div className="border-b border-[#E5DCD5] dark:border-slate-800 bg-white/80 dark:bg-[#0F172A]/80 backdrop-blur-md sticky top-16 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToHome}
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#1A2E30] dark:text-slate-300 hover:text-[#2A8080] dark:hover:text-[#36D1DC] transition-colors cursor-pointer group"
          >
            <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
            <span>Back to Homepage</span>
          </button>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setIsGuideOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white/80 dark:bg-white/10 backdrop-blur-[14px] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-white dark:hover:bg-white/20 text-xs font-semibold transition-all shadow-xs cursor-pointer"
              title="Open the How to Order visual guide"
            >
              <BookOpen className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span>How to Order?</span>
            </button>

            <button
              type="button"
              onClick={openCart}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition-all shadow-sm cursor-pointer"
              title="Open Shopping Cart"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Cart</span>
              <span className="w-4.5 h-4.5 rounded-full bg-white text-teal-800 font-mono text-[10px] font-bold flex items-center justify-center">
                {totalCount}
              </span>
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 space-y-8">
        {/* Page Hero Header */}
        <div className="space-y-3">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 border border-teal-500/25 text-xs font-semibold tracking-wide shadow-xs">
            <Sparkles className="w-3.5 h-3.5 text-teal-500" />
            <span>Novo Productions Storefront Catalogue</span>
          </div>

          <h1 className="font-sans font-extrabold text-3xl sm:text-4xl lg:text-5xl text-[#0F172A] dark:text-[#F8FAFC] tracking-tight">
            Products &amp; Services Catalogue
          </h1>

          <p className="text-slate-600 dark:text-slate-300 text-sm sm:text-base max-w-3xl leading-relaxed">
            Browse services, bundled production packs, software entries, and print merchandise. Click any item to view full details, rules, and live pricing calculations.
          </p>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400 bg-white/80 dark:bg-slate-800/60 px-3.5 py-1.5 rounded-full border border-slate-200/80 dark:border-slate-700/60 font-mono shadow-xs">
              <ShieldCheck className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Product Codes Verified • Dynamic Photo &amp; Video Pricing Recalculated Live</span>
            </div>
          </div>
        </div>

        {/* Filter Tabs & Search Controls */}
        <div className="space-y-4 bg-white dark:bg-[#0F172A] p-4 sm:p-5 rounded-2xl border border-[#E5DCD5] dark:border-slate-800 shadow-sm">
          <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
            {dynamicFilters.map((filter) => {
              const isActive = selectedGroup === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => setSelectedGroup(filter.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                    isActive
                      ? 'bg-teal-600 text-white shadow-sm'
                      : 'bg-stone-100 dark:bg-slate-800/80 text-stone-600 dark:text-slate-300 hover:bg-stone-200/80 dark:hover:bg-slate-700'
                  }`}
                >
                  <span>{filter.label}</span>
                  <span
                    className={`text-[10px] font-mono px-1.5 py-0.5 rounded-full ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-stone-200 dark:bg-slate-700 text-stone-700 dark:text-slate-300'
                    }`}
                  >
                    {filter.count}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setSelectedGroup('pillars')}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all cursor-pointer ${
                selectedGroup === 'pillars'
                  ? 'bg-gradient-to-r from-amber-600 to-orange-600 text-white shadow-md'
                  : 'bg-amber-500/10 dark:bg-amber-400/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-amber-500" />
              <span>Flagship Packs</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-amber-500 text-white font-bold">
                {CORE_PILLAR_CODES.length}
              </span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pt-2 border-t border-stone-100 dark:border-slate-800">
            <div className="sm:col-span-8 relative">
              <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by product name, code (e.g. SV9CP0H1), or category..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-10 pr-4 py-2.5 text-xs sm:text-sm rounded-xl bg-stone-50 dark:bg-[#121D24] border border-stone-200 dark:border-slate-700 text-[#1A2E30] dark:text-white placeholder:text-stone-400 focus:outline-[#2A8080]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-600 text-xs font-bold"
                >
                  Clear
                </button>
              )}
            </div>

            <div className="sm:col-span-4 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-stone-400 shrink-0" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="w-full px-3 py-2.5 text-xs rounded-xl bg-stone-50 dark:bg-[#121D24] border border-stone-200 dark:border-slate-700 text-[#1A2E30] dark:text-white focus:outline-[#2A8080] cursor-pointer"
              >
                <option value="featured">Sort: Catalogue Order</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
                <option value="discount">Biggest Discount (%)</option>
              </select>
            </div>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap pt-1">
            <span className="text-[11px] font-semibold text-stone-500 dark:text-slate-400 mr-1 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5 text-[#2A8080] dark:text-[#36D1DC]" />
              <span>Quick Keywords:</span>
            </span>
            {['Video', 'Photo', 'Audio', '3D', 'Gaming', 'Software', 'Merch', 'Print', 'Pack'].map((keyword) => {
              const isMatch = searchQuery.toLowerCase() === keyword.toLowerCase();
              return (
                <button
                  key={keyword}
                  type="button"
                  onClick={() => {
                    if (isMatch) {
                      setSearchQuery('');
                    } else {
                      setSearchQuery(keyword);
                      if (selectedGroup !== 'all') setSelectedGroup('all');
                    }
                  }}
                  className={`text-[11px] px-2.5 py-1 rounded-full font-medium transition-all cursor-pointer ${
                    isMatch
                      ? 'bg-[#2A8080] text-white shadow-xs font-bold'
                      : 'bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-300 hover:bg-stone-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {keyword}
                </button>
              );
            })}
          </div>
        </div>

        {/* Results Counter */}
        <div className="flex items-center justify-between text-xs text-stone-500 dark:text-slate-400 px-1">
          <span>
            Showing <strong className="text-[#1A2E30] dark:text-white font-mono">{filteredProducts.length}</strong> items
            {searchQuery && ` matching "${searchQuery}"`}
          </span>
          <span>Prices in INR (₹)</span>
        </div>

        {/* Product Cards Grid */}
        {filteredProducts.length === 0 ? (
          <div className="py-20 text-center space-y-4 bg-white dark:bg-[#0F172A] rounded-2xl border border-dashed border-stone-300 dark:border-slate-800 p-8">
            <div className="w-12 h-12 rounded-full bg-stone-100 dark:bg-slate-800 flex items-center justify-center mx-auto text-stone-400">
              <Search className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h3 className="font-bold text-base text-[#1A2E30] dark:text-white">No matching products found</h3>
              <p className="text-xs text-stone-500 dark:text-slate-400 max-w-sm mx-auto">
                No items match your query &quot;{searchQuery}&quot;. Try another keyword or reset category filters.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedGroup('all');
              }}
              className="px-4 py-2 rounded-lg bg-[#2A8080] text-white text-xs font-bold uppercase tracking-wider hover:bg-[#206363] transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5">
            {filteredProducts.map((product) => {
              const inCartQty = getItemCartQty(product.code);
              const isPriceMissing = !product.priceNotSet && (product.cost <= 0 || product.sale <= 0);
              const isCartBlocked = product.priceNotSet || isPriceMissing;
              const hasDiscount =
                !isCartBlocked && product.discountPct !== null && Number(product.discountPct) > 0;
              const isCorePillar = CORE_PILLAR_CODES.includes(product.code);
              const isTargetHighlighted = highlightedCode === product.code;
              const needsConfig =
                product.pricingRule === 'photo_per_4' || product.pricingRule === 'video_over_300s';

              return (
                <div
                  key={product.code}
                  id={`product-${product.code}`}
                  className={`product-card flex flex-col justify-between group scroll-mt-28 transition-all ${
                    justAddedCode === product.code ? 'card-pulse-red' : ''
                  } ${
                    isTargetHighlighted
                      ? 'ring-4 ring-amber-500 ring-offset-2 dark:ring-offset-[#090D14] shadow-2xl border-amber-500'
                      : isCorePillar
                        ? 'ring-2 ring-amber-400/60 dark:ring-amber-500/50 shadow-lg border-amber-400/40'
                        : ''
                  }`}
                >
                  {isCorePillar && (
                    <div className="mx-3.5 sm:mx-4 mt-3.5 p-2 rounded-xl bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-teal-500/20 border border-amber-500/30 flex items-center justify-between text-[11px] font-bold text-amber-800 dark:text-amber-300">
                      <span className="flex items-center gap-1.5 uppercase tracking-wider font-extrabold text-[10px]">
                        <Sparkles className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                        <span>Flagship Pack</span>
                      </span>
                      {hasDiscount && (
                        <span className="font-mono text-[9px] font-extrabold bg-amber-500 text-white px-2 py-0.5 rounded-full uppercase">
                          {product.discountPct}% OFF
                        </span>
                      )}
                    </div>
                  )}

                  {/* Clickable Card Body -> Opens Full Product Detail Box */}
                  <div
                    onClick={() => openDetailBox(product)}
                    className="p-4 sm:p-5 space-y-3 cursor-pointer flex-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-teal-500/10 text-teal-700 dark:text-teal-300">
                        {product.code}
                      </span>

                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-800/50 px-2 py-0.5 rounded-full shrink-0">
                        {getGroupIcon(product.group)}
                        <span>{product.category}</span>
                      </span>
                    </div>

                    <h3 className="font-bold text-sm sm:text-base text-[#0F172A] dark:text-[#F8FAFC] group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                      {product.name}
                    </h3>

                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                      {product.cardLine || product.bio}
                    </p>
                  </div>

                  {/* Card Footer */}
                  <div className="p-4 sm:p-5 pt-3 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-[#1E293B]/50 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      {product.priceNotSet ? (
                        <div>
                          <span className="font-mono font-bold text-sm text-amber-700 dark:text-amber-300">
                            Price on request
                          </span>
                        </div>
                      ) : isPriceMissing ? (
                        <div>
                          <span className="font-mono font-bold text-sm text-rose-600 dark:text-rose-400">
                            Price unavailable
                          </span>
                        </div>
                      ) : product.pricingRule === 'photo_per_4' ? (
                        <div className="space-y-0.5">
                          <span className="font-mono font-bold text-sm text-[#0F172A] dark:text-[#F8FAFC]">
                            Rs {Math.round(product.sale)} per up to 4 images
                          </span>
                        </div>
                      ) : (
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-mono font-bold text-base sm:text-lg text-[#0F172A] dark:text-[#F8FAFC]">
                              Rs {product.sale.toFixed(2)}
                            </span>
                            {hasDiscount && (
                              <span className="text-[10px] font-mono font-extrabold px-1.5 py-0.5 rounded bg-orange-500 text-white shadow-xs">
                                {product.discountPct}% OFF
                              </span>
                            )}
                          </div>
                          {hasDiscount && (
                            <div className="text-[11px] text-slate-400 line-through font-mono">
                              Rs {product.cost.toFixed(2)}
                            </div>
                          )}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => openDetailBox(product)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer shrink-0"
                      >
                        <Info className="w-3.5 h-3.5" />
                        <span>Details</span>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={isCartBlocked}
                      onClick={(e) => {
                        if (isCartBlocked) return;
                        if (needsConfig) {
                          openDetailBox(product);
                          return;
                        }
                        addToCart(product, 1, false);
                        setJustAddedCode(product.code);
                        dispatchCartAddAnimation(e, '+1', product.code);
                        setTimeout(() => setJustAddedCode(null), 1800);
                      }}
                      className={`w-full inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold uppercase tracking-wider transition-all shadow-xs ${
                        isCartBlocked
                          ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed'
                          : inCartQty > 0
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer'
                            : 'bg-teal-600 hover:bg-teal-700 text-white shadow-teal-600/25 active:scale-95 cursor-pointer'
                      }`}
                    >
                      {product.priceNotSet ? (
                        <span>Price on request</span>
                      ) : isPriceMissing ? (
                        <span>Price unavailable</span>
                      ) : needsConfig ? (
                        <>
                          <Sliders className="w-3.5 h-3.5" />
                          <span>{inCartQty > 0 ? `Configure (${inCartQty} in Cart)` : 'Configure & Add'}</span>
                        </>
                      ) : inCartQty > 0 ? (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Added ({inCartQty})</span>
                        </>
                      ) : (
                        <>
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add to Cart</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Bottom Inquiry Callout */}
        <div className="mt-12 p-6 sm:p-8 rounded-2xl bg-gradient-to-r from-[#1A2E30] to-[#2A8080] text-white flex flex-col md:flex-row items-center justify-between gap-6 shadow-xl">
          <div className="space-y-1 text-center md:text-left">
            <h3 className="font-display font-bold text-xl sm:text-2xl">
              Need Pricing for a Print &amp; Service Item?
            </h3>
            <p className="text-xs sm:text-sm text-stone-200 max-w-xl">
              Reach out to Debangsu Chakraborty to request a quote for items marked Price on request or discuss project requirements.
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0 flex-wrap justify-center">
            <button
              type="button"
              onClick={openCart}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#1A2E30] font-bold text-xs uppercase tracking-wider hover:bg-stone-100 transition-all cursor-pointer shadow"
            >
              <ShoppingBag className="w-4 h-4 text-[#2A8080]" />
              <span>Review Cart ({totalCount})</span>
            </button>
            <button
              type="button"
              onClick={() => onOpenBooking('Print & Service Price Request')}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#C04020] hover:bg-[#a03417] text-white font-bold text-xs uppercase tracking-wider transition-all cursor-pointer shadow"
            >
              <span>Request Quote</span>
            </button>
          </div>
        </div>
      </div>

      {/* Product Detail Box Modal */}
      {detailProduct && (
        <div
          className="fixed inset-0 z-[9999] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={`Product details for ${detailProduct.name}`}
          onClick={() => setDetailProduct(null)}
        >
          <div
            className="w-full max-w-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 rounded-2xl p-6 shadow-2xl space-y-5 my-auto relative"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setDetailProduct(null)}
              className="absolute top-4 right-4 p-2 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              aria-label="Close product detail box"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Identifiers, Name & Category */}
            <div className="space-y-2 pr-8">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-mono text-xs font-bold px-2.5 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300">
                  {detailProduct.code}
                </span>
                <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                  {detailProduct.category}
                </span>
              </div>
              <h2 className="font-bold text-xl sm:text-2xl text-[#0F172A] dark:text-white">
                {detailProduct.name}
              </h2>
            </div>

            {/* About this product */}
            <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
              <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">
                About this product
              </div>
              <div className="space-y-2.5">
                {detailProduct.bio
                  .split(/\n\n+/)
                  .map((para) => para.trim())
                  .filter(Boolean)
                  .map((para, idx) => (
                    <p key={idx} className="text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                      {para}
                    </p>
                  ))}
              </div>
            </div>

            {/* What you get */}
            {(Boolean(detailProduct.whatYouGet?.length) ||
              detailProduct.pricingRule === 'photo_per_4' ||
              detailProduct.pricingRule === 'video_over_300s') && (
              <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/80 dark:border-slate-800 space-y-2">
                <div className="text-[11px] uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">
                  What you get
                </div>
                {detailProduct.whatYouGet && detailProduct.whatYouGet.length > 0 && (
                  <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-200">
                    {detailProduct.whatYouGet.map((bullet, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-teal-600 dark:bg-teal-400 shrink-0" />
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {detailProduct.pricingRule === 'photo_per_4' && (
                  <p className="text-xs font-medium text-teal-800 dark:text-teal-300 pt-1">
                    Each unit covers up to 4 images.
                  </p>
                )}
                {detailProduct.pricingRule === 'video_over_300s' && (
                  <p className="text-xs font-medium text-teal-800 dark:text-teal-300 pt-1">
                    Videos longer than 5 minutes in total cost double.
                  </p>
                )}
              </div>
            )}

            {/* Dynamic Calculator: Photo Editing (SV9CP0H1) */}
            {detailProduct.pricingRule === 'photo_per_4' && detailPricing && (
              <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-500/30 space-y-3">
                <label className="block text-xs font-bold text-teal-900 dark:text-teal-200">
                  Number of Images (Positive whole number)
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={1}
                    step={1}
                    value={imageCountInput}
                    onChange={(e) => setImageCountInput(e.target.value)}
                    className="w-32 px-3 py-2 rounded-lg bg-white dark:bg-slate-900 border border-teal-500/40 font-mono text-sm font-bold text-[#0F172A] dark:text-white"
                  />
                  <div className="text-xs text-slate-700 dark:text-slate-300 space-y-0.5">
                    <div>
                      Images: <strong className="font-mono">{detailPricing.imageCount}</strong> | Units:{' '}
                      <strong className="font-mono">{detailPricing.units}</strong>
                    </div>
                    <div className="font-mono text-teal-700 dark:text-teal-300 font-bold">
                      {detailPricing.units} × Rs {detailProduct.cost.toFixed(2)} = Rs {detailPricing.unitSale.toFixed(2)} (Rs 50 per up to 4 images)
                    </div>
                  </div>
                </div>
                {!isImageCountValid && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                    Please enter a positive whole number of images (1 or greater).
                  </p>
                )}
              </div>
            )}

            {/* Dynamic Calculator: Video Editing > 300s (Items 2-8) */}
            {detailProduct.pricingRule === 'video_over_300s' && detailPricing && (
              <div className="p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/30 border border-teal-500/30 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-teal-900 dark:text-teal-200">
                    Clip Lengths (seconds)
                  </span>
                  <button
                    type="button"
                    onClick={() => setClipInputs((prev) => [...prev, '60'])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-bold cursor-pointer"
                  >
                    <Plus className="w-3 h-3" />
                    <span>Add Clip</span>
                  </button>
                </div>

                <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {clipInputs.map((clipVal, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="text-xs font-mono text-slate-500 w-14">Clip #{idx + 1}</span>
                      <input
                        type="number"
                        min={1}
                        step="any"
                        value={clipVal}
                        onChange={(e) => {
                          const next = [...clipInputs];
                          next[idx] = e.target.value;
                          setClipInputs(next);
                        }}
                        className="flex-1 px-3 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-teal-500/30 font-mono text-xs text-[#0F172A] dark:text-white"
                        placeholder="Seconds"
                      />
                      <span className="text-xs text-slate-500">sec</span>
                      {clipInputs.length > 1 && (
                        <button
                          type="button"
                          onClick={() => setClipInputs((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 rounded text-slate-400 hover:text-rose-500 cursor-pointer"
                          aria-label={`Remove clip ${idx + 1}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {!areClipsValid && (
                  <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                    Each clip length must be greater than 0 seconds.
                  </p>
                )}

                <div className="p-2.5 rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-xs flex flex-wrap items-center justify-between gap-2">
                  <div>
                    Total Length:{' '}
                    <strong className="font-mono">{detailPricing.totalSeconds}s</strong>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded font-mono text-[11px] font-bold ${
                      detailPricing.isDoubled
                        ? 'bg-orange-500/20 text-orange-700 dark:text-orange-300'
                        : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                    }`}
                  >
                    {detailPricing.isDoubled
                      ? 'Videos longer than 5 minutes in total cost double.'
                      : 'Up to 5 minutes: Normal base price'}
                  </span>
                </div>
              </div>
            )}

            {/* Price Breakdown Grid (Original, Discount, Final) */}
            <div className="grid grid-cols-3 gap-3">
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/70">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Original</div>
                <div className="font-mono font-bold text-sm text-[#0F172A] dark:text-white mt-0.5">
                  {detailProduct.priceNotSet
                    ? 'Price on request'
                    : detailProduct.cost <= 0
                      ? 'Unavailable'
                      : `Rs ${(detailPricing ? detailPricing.lineCost : detailProduct.cost).toFixed(2)}`}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-slate-100 dark:bg-slate-800/70">
                <div className="text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400">Discount</div>
                <div className="font-mono font-bold text-sm text-orange-600 dark:text-orange-400 mt-0.5">
                  {detailProduct.priceNotSet
                    ? 'Not set'
                    : detailPricing?.discountPct && detailPricing.discountPct > 0
                      ? `${detailPricing.discountPct}% OFF`
                      : '0%'}
                </div>
              </div>

              <div className="p-3 rounded-xl bg-teal-50 dark:bg-teal-950/40 border border-teal-500/30">
                <div className="text-[10px] uppercase tracking-wider text-teal-700 dark:text-teal-300">Final Price</div>
                <div className="font-mono font-extrabold text-base text-teal-800 dark:text-teal-200 mt-0.5">
                  {detailProduct.priceNotSet
                    ? 'Price on request'
                    : detailProduct.sale <= 0
                      ? 'Unavailable'
                      : `Rs ${(detailPricing ? detailPricing.lineSale : detailProduct.sale).toFixed(2)}`}
                </div>
              </div>
            </div>

            {/* Footer Controls */}
            {detailProduct.priceNotSet || detailProduct.cost <= 0 || detailProduct.sale <= 0 ? (
              <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                <button
                  type="button"
                  disabled
                  className="flex-1 py-3 px-4 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-xs font-bold uppercase tracking-wider cursor-not-allowed"
                >
                  {detailProduct.priceNotSet ? 'Add to Cart Disabled (Price on request)' : 'Add to Cart Disabled (Price unavailable)'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const name = `${detailProduct.name} (${detailProduct.code})`;
                    setDetailProduct(null);
                    onOpenBooking(name);
                  }}
                  className="py-3 px-5 rounded-xl bg-[#C04020] hover:bg-[#a03417] text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                  Request Price Quote
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3 pt-1">
                <div className="flex items-center border border-slate-300 dark:border-slate-700 rounded-xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                    className="p-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="px-3.5 font-mono text-sm font-bold">{detailQty}</span>
                  <button
                    type="button"
                    onClick={() => setDetailQty((q) => Math.min(99, q + 1))}
                    className="p-2.5 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>

                <button
                  type="button"
                  disabled={
                    (detailProduct.pricingRule === 'photo_per_4' && !isImageCountValid) ||
                    (detailProduct.pricingRule === 'video_over_300s' && !areClipsValid)
                  }
                  onClick={handleDetailAddToCart}
                  className="flex-1 py-3 px-5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-2 shadow-md cursor-pointer"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>Add to Cart • Rs {(detailPricing?.lineSale ?? detailProduct.sale).toFixed(2)}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <OrderGuideModal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        onOpenCart={openCart}
      />
    </div>
  );
};
