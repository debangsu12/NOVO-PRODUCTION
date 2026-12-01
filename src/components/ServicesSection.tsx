import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  ArrowRight, 
  CheckCircle2, 
  ShoppingBag, 
  Sparkles, 
  Layers, 
  ChevronRight, 
  ChevronDown,
  ChevronUp,
  Video, 
  Camera, 
  Heart, 
  Filter, 
  Check, 
  Clock, 
  Search, 
  Tag, 
  ShieldCheck, 
  SlidersHorizontal,
  Flame,
  ArrowUpRight,
  Eye,
  Plus
} from 'lucide-react';
import { ServiceItem } from '../types/service';
import { ALL_SERVICES, CORE_PILLARS } from '../data/servicesData';
import {
  CATEGORY_FILTERS,
  PRODUCT_CATALOG,
  findRenewedCatalogProduct,
  stripCatalogCodePrefix,
  parsePositivePrice,
  formatINR,
  round2,
} from '../data/productsData';
import { ProductItem } from '../types/product';
import { useCart } from '../context/CartContext';
import datingConceptImg from '../assets/images/dating_content_concept_1790259081141.jpg';
import photoRetouchImg from '../assets/images/photo_retouching_showcase_1790259099400.jpg';
import gamingVideoImg from '../assets/images/gaming_video_editing_1790259115379.jpg';
import { KineticPillarsReel } from './KineticPillarsReel';
import { dispatchCartAddAnimation } from './FloatingCartBadgePortal';
import { storeApi } from '../lib/storeApi';

export interface ServicesSectionProps {
  onNavigateProducts: () => void;
  onNavigatePillar?: (code: string) => void;
  onQuickBook?: (service: ServiceItem) => void;
  onExploreDetails?: (service: ServiceItem) => void;
  isLoading?: boolean;
  selectedServiceId?: string;
}

// Helper to convert any ProductItem into a ServiceItem for the Detail Modal
function productToServiceItem(p: ProductItem): ServiceItem & { code?: string } {
  const discountPctNum = p.discountPct ?? (parseFloat(p.discount_pct.replace('%', '')) || 0);
  const isPhoto = p.category.toLowerCase().includes('photo') || p.category.toLowerCase().includes('design');
  const isStrategy = p.category.toLowerCase().includes('content') || p.category.toLowerCase().includes('suggestion');

  return {
    id: p.code.toLowerCase(),
    code: p.code,
    title: p.name,
    category: isPhoto ? 'photo' : isStrategy ? 'strategy' : 'video',
    categoryLabel: p.category,
    tagline: `Item Code: ${p.code} (SL #${p.sl}) - ${p.category}`,
    description: p.bio || p.description,
    discountPercentage: discountPctNum,
    originalPriceINR: p.cost,
    salePriceINR: p.sale,
    isPillar: false,
    turnaround: 'Confirmed per brief',
    deliverables: p.whatYouGet || [p.name],
    software: p.group === 'software' ? [p.name] : [],
    idealFor: p.category,
    highlightFeature: '',
  };
}

export const ServicesSection: React.FC<ServicesSectionProps> = ({
  onNavigateProducts,
  onNavigatePillar,
  onQuickBook,
  onExploreDetails,
  isLoading = false,
  selectedServiceId,
}) => {
  const { addToCart } = useCart();
  const expandedCatalogRef = useRef<HTMLDivElement>(null);

  // State: Collapsed by default (shows ONLY the 3 core high-level services)
  const [liveCatalog, setLiveCatalog] = useState<ProductItem[]>(PRODUCT_CATALOG);
  const [isCatalogExpanded, setIsCatalogExpanded] = useState<boolean>(false);
  const [selectedExpandedCategory, setSelectedExpandedCategory] = useState<string>('all');
  const [catalogSearchQuery, setCatalogSearchQuery] = useState<string>('');
  const [addedItemCode, setAddedItemCode] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    storeApi
      .getProducts()
      .then((res) => {
        if (!active || !Array.isArray(res.products) || res.products.length === 0) return;
        const mapped: ProductItem[] = [];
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
            tags: ref?.tags,
          });
        }
        if (mapped.length > 0) {
          mapped.sort((a, b) => a.sl - b.sl);
          setLiveCatalog(mapped);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Three Featured Catalog Services synced with live prices
  const threeCoreServices = useMemo(() => {
    const syncService = (fallback: ServiceItem, code: string): ServiceItem & { cardLine?: string } => {
      const liveProd = liveCatalog.find((p) => p.code === code);
      if (!liveProd) return fallback;
      return {
        ...fallback,
        title: liveProd.name,
        cardLine: liveProd.cardLine || fallback.description,
        description: liveProd.bio || fallback.description,
        deliverables: liveProd.whatYouGet || fallback.deliverables,
        originalPriceINR: liveProd.cost,
        salePriceINR: liveProd.sale,
        discountPercentage: liveProd.discountPct ?? 0,
      };
    };

    const contentSuggestion = syncService(
      ALL_SERVICES.find(s => s.id === 'content-suggestion') || CORE_PILLARS[0],
      'SV2CC4S6'
    );
    const photo = syncService(
      ALL_SERVICES.find(s => s.id === 'photo-editing') || CORE_PILLARS[1],
      'SV9CP0H1'
    );
    const gaming = syncService(
      ALL_SERVICES.find(s => s.id === 'gaming-video-editing') || CORE_PILLARS[2],
      'SV5CV4E5'
    );

    return [
      {
        service: contentSuggestion,
        key: 'content-suggestion',
        code: 'SV2CC4S6',
        badge: 'Services · SV2CC4S6',
        title: contentSuggestion.title,
        subtitle: 'Category: Services',
        description: contentSuggestion.cardLine || contentSuggestion.description,
        image: datingConceptImg,
        filterGroup: 'services',
        accentClass: 'border-teal-500/30 hover:border-teal-500',
        badgeClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30'
      },
      {
        service: photo,
        key: 'photo-editing',
        code: 'SV9CP0H1',
        badge: 'Services · SV9CP0H1',
        title: photo.title,
        subtitle: 'Category: Services',
        description: photo.cardLine || photo.description,
        image: photoRetouchImg,
        filterGroup: 'services',
        accentClass: 'border-amber-500/30 hover:border-amber-500',
        badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-400 border-amber-500/30'
      },
      {
        service: gaming,
        key: 'gaming-video-editing',
        code: 'SV5CV4E5',
        badge: 'Services · SV5CV4E5',
        title: gaming.title,
        subtitle: 'Category: Services',
        description: gaming.cardLine || gaming.description,
        image: gamingVideoImg,
        filterGroup: 'services',
        accentClass: 'border-teal-500/30 hover:border-teal-500',
        badgeClass: 'bg-teal-500/15 text-teal-700 dark:text-teal-300 border-teal-500/30'
      }
    ];
  }, [liveCatalog]);

  // Filter extended catalog items
  const filteredCatalogItems = useMemo(() => {
    return liveCatalog.filter((item) => {
      const matchesCategory =
        selectedExpandedCategory === 'all' ||
        item.group === selectedExpandedCategory;

      const q = catalogSearchQuery.trim().toLowerCase();
      const matchesSearch =
        q === '' ||
        item.name.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        `npb-${item.code.toLowerCase()}`.includes(q) ||
        item.category.toLowerCase().includes(q) ||
        (item.cardLine || '').toLowerCase().includes(q) ||
        item.bio.toLowerCase().includes(q);

      return matchesCategory && matchesSearch;
    });
  }, [liveCatalog, selectedExpandedCategory, catalogSearchQuery]);

  // Handle "View More" click on a specific core card
  const handleViewMoreCategory = (categoryKey: string) => {
    setSelectedExpandedCategory(categoryKey);
    setIsCatalogExpanded(true);
    setTimeout(() => {
      expandedCatalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 150);
  };

  // Handle Add to Cart with visual feedback & flying +1 badge animation
  const handleAddToCart = (product: ProductItem, e: React.MouseEvent) => {
    e.stopPropagation();
    if (product.priceNotSet || !product.storefrontVisible || product.cost <= 0 || product.sale <= 0) return;
    addToCart(product, 1);
    setAddedItemCode(product.code);
    dispatchCartAddAnimation(e, '+1', product.code);
    setTimeout(() => {
      setAddedItemCode(null);
    }, 2000);
  };

  // Quick Add to Cart for the 3 Core Flagship Cards
  const handleAddToCartCore = (code: string, key: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const match = liveCatalog.find((p) => p.code === code);
    if (!match || match.priceNotSet || match.cost <= 0 || match.sale <= 0) return;

    addToCart(match, 1);
    setAddedItemCode(key);
    dispatchCartAddAnimation(e, '+1', match.code);
    setTimeout(() => {
      setAddedItemCode(null);
    }, 2000);
  };

  // Handle Item Click: opens Product Details Modal
  const handleItemClick = (product: ProductItem) => {
    if (onExploreDetails) {
      onExploreDetails(productToServiceItem(product));
    }
  };

  return (
    <section 
      id="services" 
      className="py-20 bg-slate-50 dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F8FAFC] transition-colors relative scroll-mt-20 border-b border-slate-200/80 dark:border-white/10"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12 sm:mb-16">
          <div className="max-w-3xl space-y-3">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/10 dark:bg-teal-500/15 border border-teal-500/30 text-teal-700 dark:text-teal-300 text-xs font-bold tracking-widest uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Core Flagship Media Services</span>
            </div>

            <h2 className="font-sans font-black text-3xl sm:text-4xl lg:text-5xl text-[#0F172A] dark:text-[#F8FAFC] tracking-tight leading-tight">
              High-Impact Production Services
            </h2>

            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-300 leading-relaxed">
              Explore our featured services and expand the catalog below to browse all 48 storefront items across Services, Packs &amp; Offers, Software, and Print &amp; Service.
            </p>
          </div>

          {/* Quick Toggle / Catalog Shortcut Button */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                setIsCatalogExpanded(!isCatalogExpanded);
                if (!isCatalogExpanded) {
                  setSelectedExpandedCategory('all');
                  setTimeout(() => {
                    expandedCatalogRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                  }, 150);
                }
              }}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F172A] text-white dark:bg-white dark:text-[#0F172A] text-xs font-bold uppercase tracking-wider hover:bg-slate-800 dark:hover:bg-slate-100 transition-all cursor-pointer shadow-sm hover:shadow active:scale-95"
            >
              <span>{isCatalogExpanded ? 'Collapse Extended Catalog' : `View Full Catalog (${liveCatalog.length} Items)`}</span>
              {isCatalogExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {/* Interactive Motion Graphics Kinetic Typography Reel with 3D Canvas Globe Matrix & Teal Tracking Lines */}
        <KineticPillarsReel
          onSelectPillar={onNavigatePillar}
          onExploreDetails={(id) => {
            const s = ALL_SERVICES.find(srv => srv.id === id);
            if (s && onExploreDetails) onExploreDetails(s);
          }}
        />

        {/* 
          INITIAL VIEW (COLLAPSED STATE) - REQUIREMENT 2:
          Prominently render ONLY the three core high-level service cards side-by-side:
          1. Content Suggestion (Dating Focus)
          2. Photo Editing
          3. Gaming Video Editing
        */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 sm:gap-8 items-stretch mb-12">
          {threeCoreServices.map(({ service, key, code, badge, title, subtitle, description, image, filterGroup, accentClass, badgeClass }) => {
            const isJustAdded = addedItemCode === key;
            return (
              <div
                key={key}
                id={key}
                className={`rounded-3xl bg-white dark:bg-[#1E293B] border border-slate-200/80 dark:border-white/10 shadow-lg hover:shadow-2xl transition-all duration-300 flex flex-col justify-between overflow-hidden relative group glitch-glass-hover ${accentClass} ${
                  isJustAdded ? 'card-pulse-teal' : ''
                }`}
              >
                <div className="h-1 w-full bg-gradient-to-r from-teal-500 via-emerald-400 to-teal-500" />

                <div>
                  <div className="relative aspect-16/10 w-full overflow-hidden bg-slate-100 dark:bg-slate-900">
                    <img
                      src={image}
                      alt={title}
                      className="w-full h-full object-cover transition-transform duration-700 ease-out group-hover:scale-108"
                      loading="lazy"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />

                    <div className="absolute top-3 left-3 flex items-center gap-2 z-10">
                      <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border backdrop-blur-md ${badgeClass}`}>
                        {badge}
                      </span>
                    </div>

                    {service.discountPercentage > 0 && (
                      <div className="absolute top-3 right-3 z-10">
                        <span className="bg-orange-500 text-white font-mono font-bold text-[10px] px-2.5 py-0.5 rounded-full shadow-xs">
                          {service.discountPercentage}% OFF
                        </span>
                      </div>
                    )}

                    <div className="absolute bottom-3 left-4 right-4 flex items-end justify-between text-white z-10">
                      <div>
                        <span className="text-[10px] text-slate-300 uppercase tracking-widest block font-medium">
                          Catalog Price
                        </span>
                        <div className="flex items-baseline gap-2">
                          <span className="font-sans font-black text-xl sm:text-2xl tracking-tight text-white">
                            {code === 'SV9CP0H1' ? 'Rs 50 per up to 4 images' : formatINR(service.salePriceINR)}
                          </span>
                          {service.discountPercentage > 0 && (
                            <span className="font-mono text-xs text-slate-300 line-through">
                              {formatINR(service.originalPriceINR)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="p-5 sm:p-6 space-y-3">
                    <div>
                      <h3 className="font-sans font-black text-xl sm:text-2xl text-[#0F172A] dark:text-[#F8FAFC] group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                        {title}
                      </h3>
                      <p className="text-xs font-semibold text-teal-700 dark:text-teal-300 mt-0.5">
                        {subtitle}
                      </p>
                    </div>

                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                      {description}
                    </p>
                  </div>
                </div>

                <div className="p-5 sm:p-6 pt-0 space-y-3">
                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => onQuickBook && onQuickBook(service)}
                      className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs transition-all cursor-pointer shadow-sm shadow-teal-600/20 active:scale-95"
                    >
                      <span>Book</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>

                    <button
                      type="button"
                      onClick={(e) => handleAddToCartCore(code, key, e)}
                      className={`flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer shadow-xs active:scale-95 ${
                        isJustAdded
                          ? 'bg-emerald-600 text-white'
                          : 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-500/30'
                      }`}
                    >
                      {isJustAdded ? <Check className="w-3 h-3" /> : <Plus className="w-3 h-3" />}
                      <span>{isJustAdded ? 'Added' : 'Add'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onExploreDetails && onExploreDetails(service)}
                      className="flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-slate-800 dark:text-[#F8FAFC] font-bold text-xs transition-all cursor-pointer border border-slate-200/80 dark:border-white/10 active:scale-95"
                    >
                      <Eye className="w-3 h-3 text-slate-500 dark:text-slate-400" />
                      <span>Details</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleViewMoreCategory(filterGroup)}
                    className="w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-slate-50 dark:bg-white/5 hover:bg-teal-500/10 dark:hover:bg-teal-500/15 border border-slate-200/80 dark:border-white/10 hover:border-teal-500/40 text-xs font-bold text-slate-700 dark:text-slate-300 hover:text-teal-700 dark:hover:text-teal-300 transition-all cursor-pointer group/btn"
                  >
                    <span className="flex items-center gap-1.5">
                      <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />
                      <span>View More {title} &amp; Full Catalog</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover/btn:translate-x-1 group-hover/btn:text-teal-600 dark:group-hover/btn:text-teal-400 transition-all" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* 
          EXPANDABLE COMPREHENSIVE PRODUCT CATALOG (REQUIREMENT 2):
          Dynamically revealed when "View More" is clicked or when user toggles the catalog.
          Every item is fully clickable to view Product Details or Add to Cart.
        */}
        <AnimatePresence>
          {isCatalogExpanded && (
            <motion.div
              ref={expandedCatalogRef}
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="overflow-hidden pt-8 border-t border-stone-200/80 dark:border-white/10"
            >
              {/* Expanded Catalog Controls Header */}
              <div className="bg-white dark:bg-[#1E293B] p-6 sm:p-8 rounded-3xl border border-slate-200/80 dark:border-white/10 shadow-xl mb-8 space-y-6">
                
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div>
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-teal-500/10 text-teal-700 dark:text-teal-300 text-xs font-bold uppercase tracking-wider mb-2">
                      <Layers className="w-3.5 h-3.5" />
                      <span>Complete Agency Catalog</span>
                    </div>
                    <h3 className="font-sans font-black text-2xl sm:text-3xl text-[#0F172A] dark:text-[#F8FAFC]">
                      All Agency Sub-Services &amp; Offerings
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 mt-1">
                      Click any item to inspect its code, category, bio, pricing rule, or configure dynamic Photo/Video pricing in the catalog view.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setIsCatalogExpanded(false)}
                    className="self-start md:self-auto inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-white/10 text-xs font-bold text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-white/20 transition-all cursor-pointer"
                  >
                    <ChevronUp className="w-4 h-4" />
                    <span>Collapse Catalog</span>
                  </button>
                </div>

                {/* Filter Tabs & Search Bar */}
                <div className="flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-4 pt-2">
                  {/* Category Tabs */}
                  <div className="flex flex-wrap items-center gap-1.5">
                    {CATEGORY_FILTERS.map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setSelectedExpandedCategory(tab.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          selectedExpandedCategory === tab.id
                            ? 'bg-teal-600 text-white shadow-xs'
                            : 'bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-[#9ca3af] hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-200 dark:hover:bg-white/10'
                        }`}
                      >
                        {tab.label} ({tab.count})
                      </button>
                    ))}
                  </div>

                  {/* Search Input */}
                  <div className="relative min-w-[240px] sm:min-w-[280px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      placeholder="Search by code, name, or bio..."
                      value={catalogSearchQuery}
                      onChange={(e) => setCatalogSearchQuery(e.target.value)}
                      className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 sm:gap-5 mb-12">
                {filteredCatalogItems.map((item, idx) => {
                  const isJustAdded = addedItemCode === item.code;
                  const isPriceMissing = !item.priceNotSet && (item.cost <= 0 || item.sale <= 0);
                  const isCartBlocked = item.priceNotSet || isPriceMissing;
                  const discountPctNum = !isCartBlocked ? (item.discountPct ?? 0) : 0;

                  return (
                    <motion.div
                      key={item.code}
                      initial={{ opacity: 0, y: 18 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{
                        duration: 0.35,
                        delay: Math.min(idx * 0.04, 0.5),
                        ease: [0.16, 1, 0.3, 1],
                      }}
                      onClick={() => handleItemClick(item)}
                      className={`rounded-2xl bg-white dark:bg-[#1E293B] border border-slate-200/80 dark:border-white/10 p-5 flex flex-col justify-between hover:border-teal-500/50 hover:shadow-lg transition-all duration-200 cursor-pointer group relative glitch-glass-hover ${
                        isJustAdded ? 'card-pulse-teal' : ''
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-2">
                          <span className="font-mono text-[10px] font-bold text-teal-700 dark:text-teal-300 bg-teal-500/10 px-2 py-0.5 rounded">
                            {item.code}
                          </span>
                          <span className="text-[10px] font-medium text-slate-500 dark:text-[#9ca3af] bg-slate-100 dark:bg-white/5 px-2 py-0.5 rounded-full truncate max-w-[130px]">
                            {item.category}
                          </span>
                        </div>

                        <h4 className="font-sans font-bold text-sm text-[#0F172A] dark:text-[#F8FAFC] group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors line-clamp-2">
                          {item.name}
                        </h4>

                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-2 line-clamp-2 leading-relaxed">
                          {item.cardLine || item.bio}
                        </p>
                      </div>

                      <div className="pt-4 mt-4 border-t border-slate-100 dark:border-white/5 space-y-3">
                        {item.priceNotSet ? (
                          <div>
                            <span className="text-[10px] text-slate-400 uppercase tracking-widest block font-medium">
                              Pricing
                            </span>
                            <span className="font-sans font-bold text-base text-amber-600 dark:text-amber-400">
                              Price on request
                            </span>
                          </div>
                        ) : isPriceMissing ? (
                          <div>
                            <span className="text-[10px] text-slate-400 uppercase tracking-widest block font-medium">
                              Pricing
                            </span>
                            <span className="font-sans font-bold text-base text-rose-600 dark:text-rose-400">
                              Price unavailable
                            </span>
                          </div>
                        ) : item.pricingRule === 'photo_per_4' ? (
                          <div>
                            <span className="font-sans font-bold text-sm text-[#0F172A] dark:text-[#F8FAFC]">
                              Rs {Math.round(item.sale)} per up to 4 images
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-baseline justify-between">
                            <div>
                              <span className="text-[10px] text-slate-400 uppercase tracking-widest block font-medium">
                                Price
                              </span>
                              <div className="flex items-baseline gap-1.5">
                                <span className="font-sans font-black text-lg text-[#0F172A] dark:text-[#F8FAFC]">
                                  {formatINR(item.sale)}
                                </span>
                                {discountPctNum > 0 && (
                                  <span className="font-mono text-[11px] text-slate-400 line-through">
                                    {formatINR(item.cost)}
                                  </span>
                                )}
                              </div>
                            </div>

                            {discountPctNum > 0 && (
                              <span className="text-[10px] font-mono font-bold bg-orange-500/15 text-orange-600 dark:text-orange-400 border border-orange-500/20 px-1.5 py-0.5 rounded">
                                {discountPctNum}% OFF
                              </span>
                            )}
                          </div>
                        )}

                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleItemClick(item);
                            }}
                            className="flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 text-[11px] font-bold text-slate-700 dark:text-slate-300 transition-all cursor-pointer"
                          >
                            <Eye className="w-3 h-3 text-slate-400" />
                            <span>Details</span>
                          </button>

                          <button
                            type="button"
                            disabled={isCartBlocked}
                            onClick={(e) => handleAddToCart(item, e)}
                            className={`flex items-center justify-center gap-1 py-1.5 px-2.5 rounded-lg text-[11px] font-bold transition-all shadow-2xs ${
                              isCartBlocked
                                ? 'bg-slate-200 dark:bg-slate-800 text-slate-400 cursor-not-allowed'
                                : isJustAdded
                                  ? 'bg-emerald-600 text-white cursor-pointer'
                                  : 'bg-teal-600 hover:bg-teal-700 text-white active:scale-95 cursor-pointer'
                            }`}
                          >
                            {item.priceNotSet ? (
                              <span>Price on request</span>
                            ) : isPriceMissing ? (
                              <span>Price unavailable</span>
                            ) : isJustAdded ? (
                              <>
                                <Check className="w-3 h-3" />
                                <span>Added!</span>
                              </>
                            ) : (
                              <>
                                <Plus className="w-3 h-3" />
                                <span>Add to Cart</span>
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </div>

              {/* Bottom Collapse Button */}
              <div className="text-center pb-6">
                <button
                  type="button"
                  onClick={() => {
                    setIsCatalogExpanded(false);
                    const el = document.getElementById('services');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-200 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 text-xs font-bold text-slate-800 dark:text-white transition-all cursor-pointer"
                >
                  <ChevronUp className="w-4 h-4" />
                  <span>Collapse Section &amp; Return to 3 Core Services</span>
                </button>
              </div>

            </motion.div>
          )}
        </AnimatePresence>

      </div>
    </section>
  );
};
