import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  Search, 
  ArrowUpRight, 
  Video, 
  Camera, 
  Compass, 
  Layers, 
  TrendingUp, 
  HeartHandshake, 
  ShieldCheck, 
  FolderSync, 
  User, 
  HelpCircle, 
  Send, 
  Sparkles,
  CheckCircle2,
  Clock,
  Mail,
  Command,
  ShoppingBag,
  Activity,
  History,
  Calculator,
  Lock
} from 'lucide-react';
import { ThemeSwitcher } from './ThemeSwitcher';
import { CORE_FLAGSHIP_PILLARS, PRODUCT_CATALOG, formatINR } from '../data/productsData';

interface SiteDirectoryDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenBooking: (serviceName?: string) => void;
  onExploreServices: () => void;
  onOpenShortcuts?: () => void;
  onOpenInquiries?: () => void;
  onNavigateProducts?: () => void;
  onNavigatePillar?: (code: string) => void;
  onOpenAdminPortal?: () => void;
}

interface DirectoryCategory {
  title: string;
  badge: string;
  badgeColor: string;
  items: {
    title: string;
    href: string;
    description: string;
    icon: React.ElementType;
    highlight?: string;
    action?: 'scroll' | 'explore' | 'booking' | 'catalog' | 'pillar' | 'inquiries' | 'admin';
    pillarCode?: string;
  }[];
}

const RECENT_SEARCHES_STORAGE_KEY = 'novo_directory_recent_searches';

export const SiteDirectoryDrawer: React.FC<SiteDirectoryDrawerProps> = ({
  isOpen,
  onClose,
  onOpenBooking,
  onExploreServices,
  onOpenShortcuts,
  onOpenInquiries,
  onNavigateProducts,
  onNavigatePillar,
  onOpenAdminPortal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef<HTMLInputElement>(null);

  // LocalStorage-backed Recent Searches
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(RECENT_SEARCHES_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          return parsed.slice(0, 8);
        }
      }
    } catch (err) {
      console.warn('Could not read recent searches from localStorage:', err);
    }
    return ['Gaming Video Editing', 'OF9FP5P4', 'Photo Editing', 'Infinite Suite'];
  });

  const saveRecentSearch = (term: string) => {
    const clean = term.trim();
    if (!clean || clean.length < 2) return;
    setRecentSearches((prev) => {
      const filtered = prev.filter((item) => item.toLowerCase() !== clean.toLowerCase());
      const updated = [clean, ...filtered].slice(0, 8);
      try {
        localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(updated));
      } catch (e) {
        console.warn('Could not save recent search to localStorage:', e);
      }
      return updated;
    });
  };

  const removeRecentSearch = (term: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setRecentSearches((prev) => {
      const updated = prev.filter((item) => item.toLowerCase() !== term.toLowerCase());
      try {
        localStorage.setItem(RECENT_SEARCHES_STORAGE_KEY, JSON.stringify(updated));
      } catch (e) {
        console.warn('Could not update recent searches in localStorage:', e);
      }
      return updated;
    });
  };

  const clearAllRecentSearches = () => {
    setRecentSearches([]);
    try {
      localStorage.removeItem(RECENT_SEARCHES_STORAGE_KEY);
    } catch (e) {
      console.warn('Could not clear recent searches in localStorage:', e);
    }
  };

  // Close on Escape key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    if (isOpen) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
      setTimeout(() => {
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      }, 50);
    }
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  const categories: DirectoryCategory[] = [
    {
      title: 'Packs & Offers Flagship Pillars',
      badge: '50% Off Packs',
      badgeColor: 'bg-amber-500/10 text-amber-600 dark:text-amber-400',
      items: CORE_FLAGSHIP_PILLARS.map((p) => ({
        title: `${p.code} · ${p.name}`,
        href: `#product-${p.code}`,
        description: `${p.category} — ${p.cardLine || p.bio} (${formatINR(p.cost)} → ${formatINR(p.sale)})`,
        icon: Sparkles,
        highlight: `${p.discount_pct} Off`,
        action: 'pillar' as const,
        pillarCode: p.code,
      })),
    },
    {
      title: 'Production & Creative Services',
      badge: `${PRODUCT_CATALOG.length} Storefront Items`,
      badgeColor: 'bg-[#2A8080]/10 text-[#2A8080]',
      items: [
        {
          title: 'Products & Services Catalog (E-Commerce)',
          href: '#products',
          description: `Dedicated catalog with ${PRODUCT_CATALOG.length} storefront items, dynamic Photo/Video calculators, and direct Add-to-Cart.`,
          icon: ShoppingBag,
          highlight: 'Storefront',
          action: 'catalog',
        },
        {
          title: 'Interactive Service Estimator & Calculator',
          href: '#estimator',
          description: 'Real-time pricing calculator: configure Photo Editing image counts, Video Editing clip lengths (videos longer than 5 minutes in total cost double), and fixed items.',
          icon: Calculator,
          highlight: 'Live Estimator',
          action: 'scroll',
        },
        {
          title: 'Featured Agency Offerings',
          href: '#services',
          description: 'Content Suggestion, Photo Editing, and Gaming Video Editing.',
          icon: Compass,
          highlight: 'Services',
          action: 'scroll',
        },
        {
          title: `Full ${PRODUCT_CATALOG.length}-Item Storefront Catalog`,
          href: '#catalog',
          description: 'Complete list across Services, Packs & Offers, Software, and Print & Service.',
          icon: Layers,
          highlight: 'Expandable',
          action: 'explore',
        },
        {
          title: 'Video Editing Services',
          href: '#services',
          description: 'Technical, Bhakti & Religion, Vlogging, Gaming, Wedding, Theme, and Photo to Video editing.',
          icon: Video,
          highlight: '5-Min Rule',
          action: 'scroll',
        },
        {
          title: 'Photo Editing (SV9CP0H1)',
          href: '#services',
          description: 'Retouching and colour, lighting, background and blemish fixes — Rs 50 per group of up to 4 images.',
          icon: Camera,
          highlight: 'Per 4 Images',
          action: 'scroll',
        },
      ],
    },
    {
      title: 'Performance, Proof & Standards',
      badge: 'Audited Results',
      badgeColor: 'bg-[#C04020]/10 text-[#C04020]',
      items: [
        {
          title: 'Key Impact Metrics & Curves',
          href: '#impact',
          description: 'Interactive D3 audience retention curves, view count growth graphs, and saved hours calculator.',
          icon: TrendingUp,
          highlight: '+142% Retention',
          action: 'scroll',
        },
        {
          title: 'Client Testimonials & Stories',
          href: '#testimonials',
          description: 'Carousel of verified quotes from creators, streamers (420K+ subs), TikTokers, and brands.',
          icon: HeartHandshake,
          highlight: '5.0 Score',
          action: 'scroll',
        },
        {
          title: 'Agency Quality Commitments',
          href: '#standards',
          description: 'Structured review workflow and direct studio oversight across every order.',
          icon: ShieldCheck,
          highlight: 'Studio Standards',
          action: 'scroll',
        },
      ],
    },
    {
      title: 'Studio & Client Operations',
      badge: 'Live Tools',
      badgeColor: 'bg-[#D97706]/10 text-[#D97706]',
      items: [
        {
          title: 'Google Workspace Studio Hub',
          href: '#workspace',
          description: 'Transfer raw footage via Google Picker, connect Drive folders, send Gmail notifications, and sync Docs.',
          icon: FolderSync,
          highlight: 'Google Cloud Connected',
          action: 'scroll',
        },
        {
          title: 'Founder Debangsu Chakraborty',
          href: '#about',
          description: 'Read the story, production philosophy, and gear suite behind Novo Production.',
          icon: User,
          highlight: 'Lead Specialist',
          action: 'scroll',
        },
        {
          title: 'Frequently Asked Questions (FAQ)',
          href: '#faq',
          description: 'Interactive accordion answering questions on pricing retainers, footage ingestion, revisions, and rights.',
          icon: HelpCircle,
          highlight: 'Clear Answers',
          action: 'scroll',
        },
        {
          title: 'Staff & Admin Portal (/admin)',
          href: '/admin',
          description: 'Separate Administrative Workspace for employees — Employee Code login, catalog, orders, HR & RBAC governance.',
          icon: Lock,
          highlight: 'Staff Only (/admin)',
          action: 'admin',
        },
      ],
    },
    {
      title: 'Direct Inquiries & Booking',
      badge: 'Open Now',
      badgeColor: 'bg-emerald-100 text-emerald-800',
      items: [
        {
          title: 'My Order History & Project Statuses',
          href: '#history',
          description: 'View real-time post-production stages (Received → Editing → Review → Delivered) for projects linked to your email.',
          icon: History,
          highlight: 'Live Pipeline',
          action: 'inquiries',
        },
        {
          title: 'Book a Consultation / Start Project',
          href: '#contact',
          description: 'Fill out our interactive inquiry form with your platform, budget, and project requirements.',
          icon: Send,
          highlight: 'Direct Inquiry',
          action: 'booking',
        },
      ],
    },
  ];

  // Filter items by search query
  const filteredCategories = categories.map((cat) => ({
    ...cat,
    items: cat.items.filter(
      (item) =>
        item.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        item.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
        cat.title.toLowerCase().includes(searchQuery.toLowerCase())
    ),
  })).filter((cat) => cat.items.length > 0);

  const handleItemClick = (item: DirectoryCategory['items'][0]) => {
    // Record lookup in recent searches for fast subsequent re-access
    saveRecentSearch(item.title);
    onClose();
    if (item.action === 'admin') {
      if (onOpenAdminPortal) {
        onOpenAdminPortal();
      } else {
        window.history.pushState({}, '', '/admin');
        window.dispatchEvent(new PopStateEvent('popstate'));
      }
    } else if (item.action === 'pillar' && item.pillarCode) {
      onNavigatePillar?.(item.pillarCode);
    } else if (item.action === 'inquiries') {
      onOpenInquiries?.();
    } else if (item.action === 'catalog') {
      onNavigateProducts?.();
    } else if (item.action === 'explore') {
      onExploreServices();
      const el = document.querySelector(item.href);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    } else if (item.action === 'booking') {
      onOpenBooking();
    } else {
      const el = document.querySelector(item.href);
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 overflow-y-auto">
          {/* Backdrop blur overlay */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#1A2E30]/70 backdrop-blur-md"
            aria-hidden="true"
          />

          {/* Directory Modal Window */}
          <div className="min-h-full flex items-center justify-center p-3 sm:p-6 lg:p-8">
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-full max-w-5xl bg-white rounded-2xl shadow-2xl border border-[#E5DCD5] overflow-hidden my-6 z-10 flex flex-col max-h-[92vh]"
              role="dialog"
              aria-modal="true"
              aria-label="Website Directory & Navigation Menu"
            >
              {/* Header Bar */}
              <div className="p-5 sm:p-6 border-b border-[#E5DCD5] bg-[#FFF5F0] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 shrink-0">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-display font-bold text-xl text-[#1A2E30]">
                      NOVO PRODUCTION
                    </span>
                    <span className="text-xs px-2 py-0.5 rounded-full bg-[#FFE8DC] text-[#C04020] font-bold uppercase tracking-wider">
                      Complete Site Directory
                    </span>
                  </div>
                  <p className="text-xs text-[#536060] mt-1">
                    Every section, service package, performance metric, and tool available on this website.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                  {/* Theme Switcher in Directory Header */}
                  <ThemeSwitcher variant="segmented" />

                  {/* Search Bar with Enter key listener */}
                  <div className="relative flex-1 sm:w-60">
                    <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && searchQuery.trim()) {
                          saveRecentSearch(searchQuery.trim());
                        }
                      }}
                      placeholder="Search website items... (/)"
                      className="w-full pl-9 pr-3 py-1.5 text-xs bg-white dark:bg-[#182631] rounded-lg border border-[#E5DCD5] dark:border-[#243847] text-[#1A2E30] dark:text-[#F0F6F6] focus:outline-[#2A8080] focus:ring-1 focus:ring-[#2A8080] transition-colors"
                      autoFocus
                    />
                  </div>

                  {/* Close button with Esc prompt */}
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-stone-500 hover:text-[#1A2E30] dark:hover:text-white hover:bg-stone-200/60 dark:hover:bg-[#1E303D] transition-colors cursor-pointer shrink-0"
                    aria-label="Close directory menu (Esc)"
                    title="Close (Esc)"
                  >
                    <kbd className="hidden sm:inline-block text-[10px] font-mono px-1.5 py-0.5 rounded bg-stone-200/80 dark:bg-[#1E303D] text-stone-600 dark:text-stone-300 font-bold border border-stone-300 dark:border-stone-700">
                      Esc
                    </kbd>
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* LocalStorage Recent Searches Toolbar Bar */}
              {recentSearches.length > 0 && (
                <div className="px-5 sm:px-6 py-2.5 bg-stone-100/80 dark:bg-[#121D24] border-b border-[#E5DCD5] dark:border-slate-800 flex items-center justify-between gap-3 text-xs shrink-0">
                  <div className="flex items-center gap-2 shrink-0">
                    <History className="w-3.5 h-3.5 text-[#2A8080] dark:text-[#36D1DC]" />
                    <span className="text-[10px] sm:text-[11px] font-bold uppercase tracking-wider text-[#536060] dark:text-slate-400">
                      Recent Searches:
                    </span>
                  </div>

                  {/* Horizontal Scrollable Chips */}
                  <div className="flex items-center gap-1.5 flex-1 overflow-x-auto scrollbar-none py-0.5">
                    {recentSearches.map((term, index) => (
                      <div
                        key={index}
                        onClick={() => {
                          setSearchQuery(term);
                          saveRecentSearch(term);
                        }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all shadow-2xs group cursor-pointer shrink-0 border ${
                          searchQuery.toLowerCase() === term.toLowerCase()
                            ? 'bg-[#2A8080] text-white border-[#2A8080]'
                            : 'bg-white dark:bg-[#1B2936] text-[#1A2E30] dark:text-slate-200 border-stone-200 dark:border-slate-700 hover:border-[#2A8080] dark:hover:border-[#36D1DC]'
                        }`}
                        title={`Filter by "${term}"`}
                      >
                        <span className="truncate max-w-[150px]">{term}</span>
                        <button
                          type="button"
                          onClick={(e) => removeRecentSearch(term, e)}
                          className={`p-0.5 rounded-full transition-colors ${
                            searchQuery.toLowerCase() === term.toLowerCase()
                              ? 'text-white/80 hover:text-white hover:bg-white/20'
                              : 'text-stone-400 hover:text-rose-500 hover:bg-stone-100 dark:hover:bg-slate-700'
                          }`}
                          title={`Remove "${term}" from recent searches`}
                          aria-label={`Remove "${term}"`}
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={clearAllRecentSearches}
                    className="text-[10px] font-bold text-stone-400 hover:text-rose-500 uppercase tracking-wider shrink-0 transition-colors cursor-pointer hover:underline"
                    title="Clear all recent searches from localStorage"
                  >
                    Clear All
                  </button>
                </div>
              )}

              {/* Scrollable Content Body */}
              <div className="p-5 sm:p-6 lg:p-8 overflow-y-auto space-y-8 flex-1">
                {filteredCategories.length === 0 ? (
                  <div className="text-center py-16">
                    <Search className="w-8 h-8 text-stone-300 mx-auto mb-2" />
                    <p className="font-display text-base font-bold text-[#1A2E30]">No website items found</p>
                    <p className="text-xs text-[#536060] mt-1">Try a different keyword like "pricing", "gaming", "drive", or "photo".</p>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="mt-3 px-3 py-1.5 text-xs font-bold uppercase text-[#2A8080] bg-[#E6F4F1] rounded cursor-pointer"
                    >
                      Clear Search
                    </button>
                  </div>
                ) : (
                  filteredCategories.map((category, catIdx) => (
                    <div key={catIdx} className="space-y-3">
                      {/* Category Header */}
                      <div className="flex items-center justify-between border-b border-[#E5DCD5] pb-2">
                        <div className="flex items-center gap-2">
                          <h3 className="font-display text-base font-bold text-[#1A2E30]">
                            {category.title}
                          </h3>
                          <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${category.badgeColor}`}>
                            {category.badge}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono font-medium text-stone-400">
                          {category.items.length} items
                        </span>
                      </div>

                      {/* Category Grid Items */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {category.items.map((item, itemIdx) => {
                          const Icon = item.icon;
                          return (
                            <button
                              key={itemIdx}
                              type="button"
                              onClick={() => handleItemClick(item)}
                              className="group text-left p-3.5 rounded-xl border border-[#E5DCD5] hover:border-[#2A8080] hover:bg-[#FFF5F0]/60 transition-all flex items-start gap-3.5 cursor-pointer bg-white"
                            >
                              <div className="w-10 h-10 rounded-lg bg-[#E6F4F1] group-hover:bg-[#2A8080] text-[#2A8080] group-hover:text-white flex items-center justify-center shrink-0 transition-colors">
                                <Icon className="w-5 h-5" />
                              </div>

                              <div className="flex-1 min-w-0">
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <h4 className="font-display text-sm font-bold text-[#1A2E30] group-hover:text-[#2A8080] transition-colors truncate">
                                    {item.title}
                                  </h4>
                                  {item.highlight && (
                                    <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 shrink-0">
                                      {item.highlight}
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-[#536060] line-clamp-2 leading-relaxed">
                                  {item.description}
                                </p>
                              </div>

                              <ArrowUpRight className="w-4 h-4 text-stone-400 group-hover:text-[#2A8080] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0 mt-0.5" />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Footer Quick Action Bar */}
              <div className="p-4 sm:p-5 bg-stone-50 border-t border-[#E5DCD5] flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0">
                <div className="flex flex-wrap items-center gap-3 text-xs text-[#536060]">
                  <span className="flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Always updated with full catalog</span>
                  </span>
                  <span className="hidden sm:inline text-stone-300">•</span>
                  <span className="hidden sm:flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 text-[#2A8080]" />
                    <span>Direct Studio Support</span>
                  </span>
                  {onOpenShortcuts && (
                    <>
                      <span className="hidden md:inline text-stone-300">•</span>
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenShortcuts();
                        }}
                        className="inline-flex items-center gap-1.5 text-xs text-[#536060] dark:text-[#94A7B0] hover:text-[#2A8080] dark:hover:text-[#36D1DC] transition-colors cursor-pointer"
                        title="View all keyboard shortcuts (?)"
                      >
                        <kbd className="px-1.5 py-0.5 text-[10px] font-mono bg-stone-200/80 dark:bg-[#1E303D] rounded border border-stone-300 dark:border-stone-700 font-bold">?</kbd>
                        <span>Shortcuts</span>
                      </button>
                    </>
                  )}
                </div>

                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onExploreServices();
                      const catalogEl = document.getElementById('catalog');
                      if (catalogEl) catalogEl.scrollIntoView({ behavior: 'smooth' });
                    }}
                    className="flex-1 sm:flex-none px-4 py-2 text-xs font-semibold text-[#1A2E30] bg-white border border-[#E5DCD5] hover:border-stone-400 rounded-lg transition-colors cursor-pointer"
                  >
                    Explore {PRODUCT_CATALOG.length} Catalog Items
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenBooking();
                    }}
                    className="flex-1 sm:flex-none px-5 py-2 text-xs font-bold uppercase tracking-wider text-white bg-[#C04020] hover:bg-[#9e3217] rounded-lg shadow-sm transition-all inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>Book Consultation</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

            </motion.div>
          </div>
        </div>
      )}
    </AnimatePresence>
  );
};
