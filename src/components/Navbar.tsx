import React, { useState, useEffect } from 'react';
import { 
  ShoppingBag, 
  Search, 
  Menu, 
  X 
} from 'lucide-react';
import { ThemeSwitcher } from './ThemeSwitcher';
import { SiteDirectoryDrawer } from './SiteDirectoryDrawer';
import { useCart } from '../context/CartContext';

interface NavbarProps {
  onOpenBooking: (serviceName?: string) => void;
  onExploreServices: () => void;
  onNavigateHome: () => void;
  onNavigateProducts: (group?: string) => void;
  onNavigatePillar?: (code: string) => void;
  onNavigatePortfolio: () => void;
  onNavigateConsultation: () => void;
  onNavigateContact: () => void;
  onNavigateEstimator?: () => void;
  onOpenTrackOrder?: () => void;
  onNavigateCoreService?: (serviceKey: 'content-suggestion' | 'photo-editing' | 'gaming-video') => void;
  currentView?: 'home' | 'catalog';
  isDirectoryOpen?: boolean;
  onOpenDirectory?: () => void;
  onCloseDirectory?: () => void;
  onOpenShortcuts?: () => void;
  onOpenInquiries?: () => void;
  onOpenAdminPortal?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ 
  onOpenBooking, 
  onExploreServices,
  onNavigateHome,
  onNavigateProducts,
  onNavigatePillar,
  onNavigatePortfolio,
  onNavigateConsultation,
  onNavigateContact,
  onNavigateEstimator,
  onOpenTrackOrder,
  onNavigateCoreService,
  currentView = 'home',
  isDirectoryOpen: controlledIsDirectoryOpen,
  onOpenDirectory,
  onCloseDirectory,
  onOpenShortcuts,
  onOpenInquiries,
  onOpenAdminPortal,
}) => {
  const { totalCount, openCart } = useCart();
  const [internalIsDirectoryOpen, setInternalIsDirectoryOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  const isDirectoryOpen = controlledIsDirectoryOpen !== undefined ? controlledIsDirectoryOpen : internalIsDirectoryOpen;
  const handleOpenDirectory = onOpenDirectory || (() => setInternalIsDirectoryOpen(true));
  const handleCloseDirectory = onCloseDirectory || (() => setInternalIsDirectoryOpen(false));

  const [scrollProgress, setScrollProgress] = useState(0);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 15);
      const totalScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (totalScroll > 0) {
        const currentProgress = (window.scrollY / totalScroll) * 100;
        setScrollProgress(Math.min(100, Math.max(0, currentProgress)));
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  // Close mobile menu on resize to desktop
  useEffect(() => {
    const handleResize = () => {
      if (window.innerWidth >= 1024) {
        setIsMobileMenuOpen(false);
      }
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return (
    <>
      <header 
        className={`fixed top-0 left-0 w-full z-40 transition-all duration-300 ${
          isScrolled 
            ? 'bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-md shadow-md border-b border-slate-200 dark:border-white/10' 
            : 'bg-white/90 dark:bg-[#0F172A]/90 backdrop-blur-sm border-b border-slate-200/80 dark:border-white/5'
        }`}
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-16 sm:h-20">
            
            {/* Left: Brand Logo SVG (with stroke-dashoffset draw-in animation) & Title */}
            <div className="flex items-center gap-3">
              <button 
                type="button"
                onClick={onNavigateHome}
                className="flex items-center gap-2.5 sm:gap-3 text-left group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 rounded-xl p-1.5 -m-1.5 transition-all duration-300 ease-out cursor-pointer hover:scale-[1.02]"
                aria-label="Novo Production | Media Specialist - Return to home"
              >
                {/* SVG Emblem with subtle stroke-dashoffset draw-in animation on page load */}
                <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-[#0F172A] to-[#1E293B] border border-slate-200/80 dark:border-white/10 flex items-center justify-center shadow-xs group-hover:scale-105 group-hover:shadow-[0_0_20px_rgba(13,148,136,0.55)] dark:group-hover:shadow-[0_0_24px_rgba(20,184,166,0.65)] group-hover:border-teal-500/60 transition-all duration-300 ease-out relative overflow-hidden shrink-0">
                  <svg 
                    width="40" 
                    height="40" 
                    viewBox="0 0 40 40" 
                    fill="none" 
                    xmlns="http://www.w3.org/2000/svg"
                    className="w-full h-full p-1"
                    aria-hidden="true"
                  >
                    <defs>
                      <linearGradient id="navLogoGrad" x1="12" y1="12" x2="28" y2="28" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#2DD4BF" />
                        <stop offset="50%" stopColor="#14B8A6" />
                        <stop offset="100%" stopColor="#0D9488" />
                      </linearGradient>
                      <linearGradient id="navLogoBorderGrad" x1="2" y1="2" x2="38" y2="38" gradientUnits="userSpaceOnUse">
                        <stop offset="0%" stopColor="#14B8A6" stopOpacity="0.8" />
                        <stop offset="50%" stopColor="#0D9488" stopOpacity="0.4" />
                        <stop offset="100%" stopColor="#0F766E" stopOpacity="0.1" />
                      </linearGradient>
                    </defs>

                    {/* Outer frame stroke-dashoffset draw-in */}
                    <rect 
                      x="3" 
                      y="3" 
                      width="34" 
                      height="34" 
                      rx="9" 
                      className="logo-frame-draw" 
                      stroke="url(#navLogoBorderGrad)" 
                      strokeWidth="1.5" 
                      fill="none" 
                    />

                    {/* Monogram 'N' vector stroke-dashoffset draw-in path */}
                    <path 
                      d="M 13 27 L 13 13 L 27 27 L 27 13" 
                      className="logo-stroke-draw" 
                      stroke="url(#navLogoGrad)" 
                      strokeWidth="3.2" 
                      strokeLinecap="round" 
                      strokeLinejoin="round" 
                      fill="none" 
                    />

                    {/* Subtle glowing anchor bead */}
                    <circle cx="27" cy="13" r="1.6" fill="#5EEAD4" className="animate-pulse" />
                  </svg>

                  <div className="absolute inset-0 bg-teal-500/10 opacity-0 group-hover:opacity-100 transition-opacity duration-300 pointer-events-none" />
                  <div className="absolute bottom-0 left-0 w-full h-[2.5px] bg-gradient-to-r from-teal-500 via-emerald-400 to-teal-500 shadow-[0_0_8px_rgba(20,184,166,0.9)]" />
                </div>

                {/* LOGO: "Novo Production | Media Specialist" */}
                <div className="flex flex-col sm:flex-row sm:items-center sm:gap-2">
                  <div className="font-sans font-extrabold text-base sm:text-lg tracking-tight leading-tight flex items-center gap-1.5">
                    <span className="text-teal-600 dark:text-teal-400 group-hover:text-teal-500 dark:group-hover:text-teal-300 transition-colors uppercase tracking-wider">
                      NOVO PRODUCTION
                    </span>
                    <span className="hidden sm:inline-block text-slate-300 dark:text-slate-600 font-light">|</span>
                  </div>

                  <div className="text-[10px] sm:text-[11px] font-bold text-amber-600 dark:text-amber-400 group-hover:text-amber-500 dark:group-hover:text-amber-300 tracking-[0.14em] uppercase transition-colors">
                    MEDIA SPECIALIST
                  </div>
                </div>
              </button>
            </div>

            {/* RULE 3: THE NAVIGATION BAR (EXACTLY 3 LINKS) */}
            <nav className="hidden lg:flex items-center gap-1.5 xl:gap-2" aria-label="Main Navigation">
              {/* LINK 1: "Home" */}
              <button 
                type="button"
                onClick={onNavigateHome}
                className={`px-4 py-2 rounded-xl text-xs xl:text-sm font-semibold transition-all cursor-pointer ${
                  currentView === 'home' 
                    ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold shadow-xs' 
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                Home
              </button>

              {/* LINK 2: "Products & Services" */}
              <button 
                type="button"
                onClick={() => onNavigateProducts('all')}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs xl:text-sm font-semibold transition-all cursor-pointer ${
                  currentView === 'catalog' 
                    ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold shadow-xs' 
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
              >
                <span>Products &amp; Services</span>
              </button>

              {/* LINK 3: "All Items" (Complete Directory & Instant Search) */}
              <button 
                type="button"
                onClick={handleOpenDirectory}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs xl:text-sm font-semibold transition-all cursor-pointer ${
                  isDirectoryOpen 
                    ? 'text-teal-700 dark:text-teal-300 bg-teal-500/10 dark:bg-teal-500/15 font-bold shadow-xs' 
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-100 dark:hover:bg-white/5'
                }`}
                title="All Items Directory & Instant Search - Find Everything You Need in One Place"
                aria-label="All Items Directory and Search"
              >
                <Search className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>All Items</span>
                <kbd className="hidden xl:inline-block text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-200/70 dark:bg-white/10 text-slate-500 dark:text-slate-400">
                  ⌘K
                </kbd>
              </button>
            </nav>

            {/* Right: PERSISTENT CART ICON & Theme Toggle & Mobile Toggle */}
            <div className="flex items-center gap-2 sm:gap-3">
              {/* Theme Switcher */}
              <div className="hidden sm:block">
                <ThemeSwitcher variant="compact" />
              </div>

              {/* PERSISTENT TOP-RIGHT CART ICON & REAL-TIME BADGE */}
              <button
                type="button"
                onClick={openCart}
                className="cart-icon-target relative p-2.5 rounded-xl text-slate-800 dark:text-[#F8FAFC] bg-slate-100 dark:bg-white/5 hover:bg-slate-200 dark:hover:bg-white/10 border border-slate-200 dark:border-white/10 transition-all cursor-pointer active:scale-95 shadow-xs"
                aria-label={`Shopping cart containing ${totalCount} selected items. Click to open cart and checkout summary.`}
                title="View Shopping Cart & Checkout Summary"
              >
                <ShoppingBag className="w-4 h-4 sm:w-4.5 sm:h-4.5" />
                {totalCount > 0 && (
                  <span 
                    className="absolute -top-1.5 -right-1.5 bg-teal-600 text-white text-[10px] font-black min-w-5 h-5 px-1 rounded-full flex items-center justify-center shadow-md shadow-teal-500/30 animate-pulse border-2 border-white dark:border-[#0F172A]"
                    aria-live="polite"
                  >
                    {totalCount > 99 ? '99+' : totalCount}
                  </span>
                )}
              </button>

              {/* Mobile Hamburger Toggle Button */}
              <button
                type="button"
                onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
                className="lg:hidden p-2.5 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5 border border-slate-200 dark:border-white/10 transition-all cursor-pointer"
                aria-label={isMobileMenuOpen ? 'Close Navigation Menu' : 'Open Navigation Menu'}
                aria-expanded={isMobileMenuOpen}
              >
                {isMobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
            </div>

          </div>
        </div>

        {/* Sleek 3px Scroll Progress Loading Bar directly under Sticky Header */}
        <div className="scroll-progress-container absolute bottom-0 left-0 w-full h-[3px] bg-slate-200/50 dark:bg-white/5 overflow-hidden">
          <div 
            className="scroll-progress-bar h-full bg-gradient-to-r from-teal-500 via-emerald-400 to-teal-500 shadow-[0_0_10px_rgba(13,148,136,0.9)] transition-all duration-75"
            style={{ width: `${scrollProgress}%` }}
          />
        </div>

        {/* Mobile Dropdown Menu (EXACTLY 3 LINKS) */}
        {isMobileMenuOpen && (
          <div className="lg:hidden bg-white/98 dark:bg-[#0d0f12]/98 backdrop-blur-lg border-b border-stone-200/80 dark:border-white/10 px-4 pt-3 pb-6 space-y-3 shadow-2xl">
            <div className="flex flex-col gap-2">
              {/* LINK 1: Home */}
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onNavigateHome();
                }}
                className={`p-3 rounded-xl text-left text-xs font-bold transition-all cursor-pointer ${
                  currentView === 'home'
                    ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/30'
                    : 'bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-200'
                }`}
              >
                Home
              </button>

              {/* LINK 2: Products & Services */}
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  onNavigateProducts('all');
                }}
                className={`p-3 rounded-xl text-left text-xs font-bold transition-all cursor-pointer ${
                  currentView === 'catalog'
                    ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/30'
                    : 'bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-200'
                }`}
              >
                Products &amp; Services
              </button>

              {/* LINK 3: All Items (Complete Directory & Instant Search) */}
              <button
                type="button"
                onClick={() => {
                  setIsMobileMenuOpen(false);
                  handleOpenDirectory();
                }}
                className={`p-3 rounded-xl text-left text-xs font-bold transition-all cursor-pointer flex items-center justify-between ${
                  isDirectoryOpen
                    ? 'bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/30'
                    : 'bg-slate-50 dark:bg-white/5 text-slate-700 dark:text-slate-200'
                }`}
              >
                <div className="flex items-center gap-2">
                  <Search className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>All Items</span>
                </div>
                <span className="text-[10px] font-mono text-slate-400">Directory &amp; Search</span>
              </button>
            </div>

            <div className="pt-2 border-t border-stone-200/80 dark:border-white/10 flex items-center justify-between gap-3">
              <span className="text-xs text-slate-500 dark:text-slate-400">Theme</span>
              <ThemeSwitcher variant="compact" />
            </div>
          </div>
        )}
      </header>

      {/* Comprehensive Site Directory Drawer */}
      <SiteDirectoryDrawer
        isOpen={isDirectoryOpen}
        onClose={handleCloseDirectory}
        onOpenBooking={onOpenBooking}
        onExploreServices={onExploreServices}
        onOpenShortcuts={onOpenShortcuts}
        onOpenInquiries={onOpenInquiries}
        onNavigateProducts={() => {
          handleCloseDirectory();
          onNavigateProducts('all');
        }}
        onNavigatePillar={(code) => {
          handleCloseDirectory();
          if (onNavigatePillar) {
            onNavigatePillar(code);
          } else {
            onNavigateProducts('all');
          }
        }}
        onOpenAdminPortal={onOpenAdminPortal}
      />
    </>
  );
};
