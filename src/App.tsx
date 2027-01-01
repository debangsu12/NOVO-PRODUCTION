/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { Marquee } from './components/Marquee';
import { ServicesSection } from './components/ServicesSection';
import { PortfolioWorksSection } from './components/PortfolioWorksSection';
import { ServiceEstimator } from './components/ServiceEstimator';
import { KeyImpactSection } from './components/KeyImpactSection';
import { WorkspaceHub } from './components/WorkspaceHub';
import { ServiceDetailModal } from './components/ServiceDetailModal';
import { AboutSection } from './components/AboutSection';
import { FeaturesSection } from './components/FeaturesSection';
import { TestimonialsSection } from './components/TestimonialsSection';
import { IndustryRecognitionSection } from './components/IndustryRecognitionSection';
import { FAQSection } from './components/FAQSection';
import { ContactSection } from './components/ContactSection';
import { Footer } from './components/Footer';
import { BackToTop } from './components/BackToTop';
import { KeyboardShortcutsModal } from './components/KeyboardShortcutsModal';
import { ProductsPage } from './components/ProductsPage';
import { CartDrawer } from './components/CartDrawer';
import { useGlobalShortcuts } from './hooks/useGlobalShortcuts';
import { useTheme } from './context/ThemeContext';
import { ServiceItem } from './types/service';
import { ALL_SERVICES } from './data/servicesData';
import { testFirestoreConnection } from './lib/googleServices';
import { Command, ShoppingBag } from 'lucide-react';
import { ToastProvider, ToastContainer } from './components/toast';
import { AuthProvider } from './context/AuthContext';
import { CartProvider, useCart } from './context/CartContext';
import { UserInquiriesModal } from './components/UserInquiriesModal';
import { TrackOrderModal } from './components/TrackOrderModal';
import { WebpagePreloader } from './components/WebpagePreloader';
import { FloatingCartBadgePortal } from './components/FloatingCartBadgePortal';
import { CustomerPortalModal } from './components/CustomerPortalModal';
import { AdminApp } from './admin/AdminApp';
import { storeApi } from './lib/storeApi';
import { Play } from 'lucide-react';

function AppContent() {
  const { toggleTheme } = useTheme();
  const { totalCount, openCart } = useCart();
  const [isPreloaderActive, setIsPreloaderActive] = useState<boolean>(true);
  const [forcePreloaderKey, setForcePreloaderKey] = useState<number>(0);

  // Validate Firestore connectivity on initialization
  useEffect(() => {
    testFirestoreConnection();
  }, []);

  // Allow custom replay event
  useEffect(() => {
    const handleReplay = () => {
      setIsPreloaderActive(true);
      setForcePreloaderKey((prev) => prev + 1);
    };
    window.addEventListener('novo-replay-preloader', handleReplay);
    return () => window.removeEventListener('novo-replay-preloader', handleReplay);
  }, []);

  const [currentView, setCurrentView] = useState<'home' | 'catalog'>('home');
  const [catalogInitialGroup, setCatalogInitialGroup] = useState<string>('all');
  const [targetPillarCode, setTargetPillarCode] = useState<string | null>(null);
  const [activeDetailService, setActiveDetailService] = useState<ServiceItem | null>(null);
  const [selectedServiceForBooking, setSelectedServiceForBooking] = useState<ServiceItem | null>(null);
  const [isDirectoryOpen, setIsDirectoryOpen] = useState(false);
  const [isShortcutsOpen, setIsShortcutsOpen] = useState(false);
  const [isInquiriesModalOpen, setIsInquiriesModalOpen] = useState(false);
  const [isTrackOrderModalOpen, setIsTrackOrderModalOpen] = useState(false);
  const [isCustomerPortalOpen, setIsCustomerPortalOpen] = useState(false);
  const [selectedCoreServiceId, setSelectedCoreServiceId] = useState<string>('content-suggestion');

  useEffect(() => {
    const skey = sessionStorage.getItem('novo_public_session') || `pub_${Date.now()}`;
    sessionStorage.setItem('novo_public_session', skey);
    storeApi.pingSession(skey).catch(() => undefined);
  }, []);

  const handleNavigateCoreService = (serviceKey: 'content-suggestion' | 'photo-editing' | 'gaming-video') => {
    const targetId = serviceKey === 'gaming-video' ? 'gaming-video-editing' : serviceKey;
    setSelectedCoreServiceId(targetId);
    if (currentView !== 'home') {
      setCurrentView('home');
    }
    setTimeout(() => {
      const el = document.getElementById(serviceKey) || 
                 document.getElementById(targetId) || 
                 document.getElementById('services');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }, 120);
  };

  // Sync hash routing if user opens with #products-services, #products, or #catalog
  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.toLowerCase();
      if (hash === '#products-services' || hash === '#products' || hash === '#catalog') {
        setCurrentView('catalog');
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else if (hash === '#works') {
        setCurrentView('home');
        setTimeout(() => {
          const el = document.getElementById('works');
          if (el) el.scrollIntoView({ behavior: 'smooth' });
        }, 120);
      }
    };
    handleHashChange();
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  // Scroll helpers
  const handleScrollToServices = () => {
    if (currentView !== 'home') {
      setCurrentView('home');
      setTimeout(() => {
        const el = document.getElementById('services');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } else {
      const el = document.getElementById('services');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleScrollToContact = () => {
    if (currentView !== 'home') {
      setCurrentView('home');
      setTimeout(() => {
        const el = document.getElementById('contact');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } else {
      const el = document.getElementById('contact');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleScrollToWorkspace = () => {
    if (currentView !== 'home') {
      setCurrentView('home');
      setTimeout(() => {
        const el = document.getElementById('workspace');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } else {
      const el = document.getElementById('workspace');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleScrollToImpact = () => {
    if (currentView !== 'home') {
      setCurrentView('home');
      setTimeout(() => {
        const el = document.getElementById('impact');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } else {
      const el = document.getElementById('impact');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleScrollToEstimator = () => {
    if (currentView !== 'home') {
      setCurrentView('home');
      setTimeout(() => {
        const el = document.getElementById('estimator');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } else {
      const el = document.getElementById('estimator');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleScrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateHome = () => {
    setCurrentView('home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateProducts = (group: string = 'all') => {
    setCatalogInitialGroup(group);
    setTargetPillarCode(null);
    setCurrentView('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigatePillar = (code: string) => {
    setTargetPillarCode(code);
    setCatalogInitialGroup('all');
    setCurrentView('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigatePortfolio = () => {
    if (currentView !== 'home') {
      setCurrentView('home');
      setTimeout(() => {
        const el = document.getElementById('works') || document.getElementById('impact');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } else {
      const el = document.getElementById('works') || document.getElementById('impact');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleNavigateBundles = () => {
    setCatalogInitialGroup('offers');
    setCurrentView('catalog');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleNavigateConsultation = () => {
    if (currentView !== 'home') {
      setCurrentView('home');
      setTimeout(() => {
        const el = document.getElementById('consultations') || document.getElementById('contact');
        if (el) el.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    } else {
      const el = document.getElementById('consultations') || document.getElementById('contact');
      if (el) el.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const handleNavigateContact = () => {
    handleScrollToContact();
  };

  // Close all open dialogs / drawers on Escape
  const handleCloseAllModals = () => {
    setActiveDetailService(null);
    setIsDirectoryOpen(false);
    setIsShortcutsOpen(false);
  };

  // Open search / directory palette
  const handleOpenSearch = () => {
    setActiveDetailService(null);
    setIsShortcutsOpen(false);
    setIsDirectoryOpen(true);
  };

  // Register Global Keyboard Shortcuts for power users
  useGlobalShortcuts({
    onOpenSearch: handleOpenSearch,
    onCloseAllModals: handleCloseAllModals,
    onToggleShortcutsModal: () => setIsShortcutsOpen((prev) => !prev),
    onToggleTheme: toggleTheme,
    onScrollToServices: handleScrollToServices,
    onScrollToContact: handleScrollToContact,
    onScrollToWorkspace: handleScrollToWorkspace,
    onScrollToImpact: handleScrollToImpact,
    onScrollToTop: handleScrollToTop,
  });

  // When a user clicks "Select Package" on any card
  const handleSelectService = (service: ServiceItem) => {
    setSelectedServiceForBooking(service);
    handleScrollToContact();
  };

  // When a user clicks "Explore Details"
  const handleExploreDetails = (service: ServiceItem) => {
    setActiveDetailService(service);
  };

  // Direct package booking from inside modal
  const handleBookFromModal = (service: ServiceItem) => {
    setActiveDetailService(null);
    setSelectedServiceForBooking(service);
    handleScrollToContact();
  };

  // Header quick booking button
  const handleOpenGeneralBooking = (serviceName?: string) => {
    if (serviceName) {
      const match = ALL_SERVICES.find(s => s.title.toLowerCase().includes(serviceName.toLowerCase()));
      if (match) setSelectedServiceForBooking(match);
    }
    handleScrollToContact();
  };

  // Footer quick jump
  const handleFooterSelectService = (serviceId: string) => {
    const match = ALL_SERVICES.find(s => s.id === serviceId);
    if (match) {
      setActiveDetailService(match);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F8FAFC] transition-colors duration-200">
      {/* Motion Graphics Webpage Preloader Sequence (Intro Burst, Kinetic Sweep, Card Cascade, Outro Wipe) */}
      <WebpagePreloader 
        key={forcePreloaderKey}
        onComplete={() => setIsPreloaderActive(false)}
        forceShow={forcePreloaderKey > 0}
      />

      {/* Floating Badge Counter Portal (+1 Animation into Header Cart) */}
      <FloatingCartBadgePortal />

      {/* Top Navigation */}
      <Navbar
        onOpenBooking={handleOpenGeneralBooking}
        onExploreServices={handleScrollToServices}
        onNavigateHome={handleNavigateHome}
        onNavigateProducts={handleNavigateProducts}
        onNavigatePillar={handleNavigatePillar}
        onNavigatePortfolio={handleNavigatePortfolio}
        onNavigateConsultation={handleNavigateConsultation}
        onNavigateContact={handleNavigateContact}
        onNavigateEstimator={handleScrollToEstimator}
        onOpenTrackOrder={() => setIsTrackOrderModalOpen(true)}
        onNavigateCoreService={handleNavigateCoreService}
        currentView={currentView}
        isDirectoryOpen={isDirectoryOpen}
        onOpenDirectory={() => setIsDirectoryOpen(true)}
        onCloseDirectory={() => setIsDirectoryOpen(false)}
        onOpenShortcuts={() => setIsShortcutsOpen(true)}
        onOpenInquiries={() => setIsInquiriesModalOpen(true)}
        onOpenAdminPortal={() => {
          window.history.pushState({}, '', '/admin');
          window.dispatchEvent(new PopStateEvent('popstate'));
        }}
      />

      {/* Slide-Out E-Commerce Shopping Cart Drawer */}
      <CartDrawer
        onNavigateToCatalog={() => handleNavigateProducts('all')}
        onOpenBooking={(scope) => {
          handleOpenGeneralBooking(scope);
        }}
      />

      {/* Main Dynamic View: Home vs Dedicated Products & Services Catalog */}
      {currentView === 'catalog' ? (
        <ProductsPage
          onBackToHome={handleNavigateHome}
          onOpenBooking={handleOpenGeneralBooking}
          initialGroup={catalogInitialGroup}
          targetPillarCode={targetPillarCode || undefined}
        />
      ) : (
        <>
          {/* Main Content */}
          <main id="home" className="flex-1">
            {/* Hero Section with Founder & Studio positioning */}
            <Hero
              onScrollToServices={handleScrollToServices}
              onOpenBooking={handleScrollToContact}
              onNavigatePillar={handleNavigatePillar}
            />

            {/* Agency Capability Highlights Ticker */}
            <Marquee />

            {/* High-Impact Media Production Section with 3 Core Cards & Dynamic View More */}
            <ServicesSection
              onNavigateProducts={() => handleNavigateProducts('all')}
              onNavigatePillar={handleNavigatePillar}
              onQuickBook={handleSelectService}
              onExploreDetails={handleExploreDetails}
              selectedServiceId={selectedCoreServiceId}
            />

            {/* Real Selected Works, Working Examples & Creative Workflow */}
            <PortfolioWorksSection
              onOpenBooking={handleOpenGeneralBooking}
            />

            {/* Standalone Interactive Service Estimator & Calculator Widget */}
            <ServiceEstimator
              onOpenBooking={handleOpenGeneralBooking}
              onNavigateContact={handleScrollToContact}
            />

            {/* Key Impact Section: D3-powered growth metrics, retention curves & hours saved counters */}
            <KeyImpactSection
              onOpenBooking={handleScrollToContact}
            />

            {/* About Section featuring Founder Debangsu Chakraborty */}
            <AboutSection
              onOpenBooking={handleScrollToContact}
            />

            {/* Agency Commitments & Quality Standards */}
            <FeaturesSection />

            {/* Client Testimonials Section: Multi-Platform Quotes & Social Proof Carousel */}
            <TestimonialsSection
              onOpenBooking={handleScrollToContact}
            />

            {/* Industry Recognition Section: Featured Media Platforms & Distribution Footprint */}
            <IndustryRecognitionSection
              onOpenBooking={handleScrollToContact}
              onExploreCatalog={() => handleNavigateProducts('all')}
            />

            {/* Client FAQ Section: Accordion Addressing Workflows, Pricing & Timelines */}
            <FAQSection
              onOpenBooking={handleScrollToContact}
            />

            {/* Google Workspace Studio Hub (Drive, Picker, Gmail, Calendar, Docs & Firestore Sync) */}
            <WorkspaceHub />

            {/* Inquiries & Interactive Consultation Form */}
            <ContactSection
              selectedService={selectedServiceForBooking}
              onClearSelectedService={() => setSelectedServiceForBooking(null)}
            />
          </main>
        </>
      )}

      {/* Footer */}
      <Footer
        onSelectServiceLink={handleFooterSelectService}
        onOpenCustomerPortal={() => setIsCustomerPortalOpen(true)}
        onOpenAdminPortal={() => {
          window.history.pushState({}, '', '/admin');
          window.dispatchEvent(new PopStateEvent('popstate'));
        }}
      />

      {/* Customer Account, Orders, Addresses & Support Portal (Strictly isolated from Admin Panel) */}
      <CustomerPortalModal
        isOpen={isCustomerPortalOpen}
        onClose={() => setIsCustomerPortalOpen(false)}
      />

      {/* Dedicated Service Exploration Modal (Triggered by 'Explore Details') */}
      <ServiceDetailModal
        service={activeDetailService}
        onClose={() => setActiveDetailService(null)}
        onBookPackage={handleBookFromModal}
      />

      {/* Global Keyboard Shortcuts Cheatsheet Modal */}
      <KeyboardShortcutsModal
        isOpen={isShortcutsOpen}
        onClose={() => setIsShortcutsOpen(false)}
      />

      {/* User Inquiries Modal (Firestore Persisted) & Order Tracking */}
      <UserInquiriesModal
        isOpen={isInquiriesModalOpen}
        onClose={() => setIsInquiriesModalOpen(false)}
        onOpenBooking={handleScrollToContact}
        onNavigateProducts={() => handleNavigateProducts('all')}
        onNavigatePillar={handleNavigatePillar}
      />

      {/* Real-Time Track Order Modal (Live Firestore Job Pipeline Tracker) */}
      <TrackOrderModal
        isOpen={isTrackOrderModalOpen}
        onClose={() => setIsTrackOrderModalOpen(false)}
        onOpenBooking={handleScrollToContact}
        onNavigateProducts={() => handleNavigateProducts('all')}
      />

      {/* Floating Action Controls (Bottom Left): Shortcuts + Motion Graphics Preloader Replay */}
      <div className="fixed bottom-6 left-6 z-40 hidden md:flex items-center gap-2">
        <button
          type="button"
          onClick={() => setIsShortcutsOpen(true)}
          className="group inline-flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-stone-600 dark:text-[#94A7B0] hover:text-[#1A2E30] dark:hover:text-[#F0F6F6] bg-white/90 dark:bg-[#121D24]/90 backdrop-blur-md border border-[#E5DCD5] dark:border-[#223544] rounded-full shadow-md hover:shadow-lg transition-all cursor-pointer"
          title="Press ? or click to view keyboard shortcuts"
          aria-label="View keyboard shortcuts"
        >
          <Command className="w-3.5 h-3.5 text-[#2A8080] dark:text-[#36D1DC]" />
          <span>Press</span>
          <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-stone-100 dark:bg-[#1E303D] rounded border border-stone-300 dark:border-stone-700">
            ?
          </kbd>
          <span>for shortcuts</span>
        </button>

        <button
          type="button"
          onClick={() => {
            setIsPreloaderActive(true);
            setForcePreloaderKey((k) => k + 1);
          }}
          className="group inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 rounded-full shadow-md hover:shadow-teal-600/30 transition-all cursor-pointer"
          title="Replay Motion Graphics Intro Sequence"
          aria-label="Replay Motion Graphics Intro Sequence"
        >
          <Play className="w-3 h-3 fill-current" />
          <span>Replay Intro</span>
        </button>
      </div>

      {/* Floating Cart Button (Bottom Right, next to Back-to-Top) */}
      <div className="fixed bottom-6 right-20 z-40">
        <button
          type="button"
          onClick={openCart}
          className="group inline-flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-[#0F172A] dark:text-white bg-white/90 dark:bg-[#1E293B]/90 backdrop-blur-[14px] border border-stone-200 dark:border-white/10 rounded-full shadow-lg hover:shadow-xl transition-all cursor-pointer hover:-translate-y-0.5 active:translate-y-0"
          title="Open Shopping Cart"
          aria-label="Open Shopping Cart"
        >
          <ShoppingBag className="w-4 h-4 text-teal-600 dark:text-teal-400 group-hover:scale-110 transition-transform" />
          <span>Cart</span>
          <span className="w-5 h-5 rounded-full bg-teal-600 text-white font-mono text-[10px] font-bold flex items-center justify-center">
            {totalCount}
          </span>
        </button>
      </div>

      {/* Floating Back-to-Top Action Button */}
      <BackToTop />
    </div>
  );
}

export default function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);

  useEffect(() => {
    const onPop = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  // Completely Separate Administrative Panel System at /admin
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    return (
      <AdminApp
        onExitToStore={() => {
          window.history.pushState({}, '', '/');
          setPathname('/');
        }}
      />
    );
  }

  return (
    <AuthProvider>
      <ToastProvider>
        <CartProvider>
          <AppContent />
          <ToastContainer />
        </CartProvider>
      </ToastProvider>
    </AuthProvider>
  );
}
