import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  ChevronLeft, 
  ChevronRight, 
  Check, 
  Download, 
  BookOpen, 
  ShoppingBag, 
  Sparkles, 
  CheckCircle2,
  Play
} from 'lucide-react';

export const GUIDE_STORAGE_KEY = 'novo_hide_order_guide';

export interface GuideSlide {
  id: number;
  stepNumber?: number | string;
  stepLabel: string;
  title: string;
  description: string;
  highlightNote?: string;
  image: string;
}

export const GUIDE_SLIDES: GuideSlide[] = [
  {
    id: 1,
    stepLabel: 'Cover',
    title: 'How to Order? Complete Ordering Guide',
    description: 'Welcome to the Novo Production visual ordering walkthrough. Learn how to navigate our renewed INR catalogue, configure photo counts and video clip lengths, use quick-add product codes, and submit orders.',
    highlightNote: 'Official 7-Step Guide to placing service, pack, software, and print orders.',
    image: '/assets/guide/page-1.png'
  },
  {
    id: 2,
    stepLabel: 'Intro',
    title: 'How to Order? Our Products & Services',
    description: 'Our streamlined ordering process lets you review item bio, original cost, applicable discounts, and special pricing rules with transparent itemized receipts.',
    highlightNote: 'Transparent INR pricing with zero hidden fees. Follow the quick steps below.',
    image: '/assets/guide/page-2.png'
  },
  {
    id: 3,
    stepNumber: 1,
    stepLabel: 'Step 1',
    title: 'Click on Products & Services',
    description: 'In the top navigation bar, click on "Products & Services" to open our catalogue featuring 48 storefront services, packs, software items, and print products.',
    highlightNote: 'You can filter by Services, Packs & Offers, Software, or Print & Service.',
    image: '/assets/guide/page-3.png'
  },
  {
    id: 4,
    stepNumber: 2,
    stepLabel: 'Step 2',
    title: 'Click on the Cart Button',
    description: 'Click on the Cart button in the top navigation bar to access the full-viewport cart overlay, quick-add code search bar, and itemized receipt calculator.',
    highlightNote: 'The cart is accessible anywhere across the site and dynamically reflects your items.',
    image: '/assets/guide/page-4.png'
  },
  {
    id: 5,
    stepNumber: '2 (Alt)',
    stepLabel: 'Step 2 (Alt)',
    title: 'Scroll Down & Click "ADD TO CART"',
    description: 'Browse our catalogue cards, inspect original price, discount, final price, and any special pricing rule, and click "Add to Cart" on available priced items.',
    highlightNote: 'Photo Editing bills Rs 50 per up to 4 images; Videos longer than 5 minutes in total cost double before discount; Price on request items disable online Add to Cart.',
    image: '/assets/guide/page-5.png'
  },
  {
    id: 6,
    stepNumber: 3,
    stepLabel: 'Step 3',
    title: 'Enter Product Code & Adjust Configuration',
    description: 'In the cart header bar, type any valid storefront product code (e.g. SV9CP0H1, SV8CV1E2, OF9FP5P4) and press Enter to quick-add. Adjust quantities, photo image counts, or video clip lengths directly inside the cart.',
    highlightNote: 'Server-side pricing recalculates image counts and clip durations automatically at checkout.',
    image: '/assets/guide/page-6.png'
  },
  {
    id: 7,
    stepNumber: 4,
    stepLabel: 'Step 4',
    title: 'Review Receipt & Click "Confirm Inquiry / Checkout"',
    description: 'Inspect your complete receipt breakdown: Original Subtotal, Item & Coupon Discounts, and Final Payable Total in INR.',
    highlightNote: 'All totals shown in your cart match the authoritative server-computed checkout receipt.',
    image: '/assets/guide/page-7.png'
  },
  {
    id: 8,
    stepNumber: 5,
    stepLabel: 'Step 5',
    title: 'Fill in Your Contact Information',
    description: 'Provide your client details: Full Name (Mandatory), Phone/WhatsApp (Mandatory), Email Address (Mandatory), and Delivery/Booking Address.',
    highlightNote: 'Input verification ensures your order confirmation and project brief stay private and accurate.',
    image: '/assets/guide/page-8.png'
  },
  {
    id: 9,
    stepNumber: 6,
    stepLabel: 'Step 6',
    title: 'Order Placed Successfully!',
    description: 'Your order reference (e.g. NV-ORD-...) is recorded securely in our central database and our team confirms next steps directly via WhatsApp or Email.',
    highlightNote: 'Reference codes can be checked anytime via the "Track Order" modal.',
    image: '/assets/guide/page-9.png'
  },
  {
    id: 10,
    stepNumber: 7,
    stepLabel: 'Step 7',
    title: 'View Your Itemized HTML Invoice',
    description: 'Click "View HTML Invoice" to expand your printable studio invoice detailing itemized lines, applied discounts, and order reference metadata.',
    highlightNote: 'You can print or download your invoice anytime for accounting records.',
    image: '/assets/guide/page-10.png'
  }
];

interface OrderGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenCart?: () => void;
  onWatchTutorial?: () => void;
}

export const OrderGuideModal: React.FC<OrderGuideModalProps> = ({
  isOpen,
  onClose,
  onOpenCart,
  onWatchTutorial
}) => {
  const [currentSlideIndex, setCurrentSlideIndex] = useState(0);
  const [dontShowAgain, setDontShowAgain] = useState(false);

  // Synchronize initial checkbox state from localStorage boolean flag
  useEffect(() => {
    if (isOpen) {
      try {
        const stored = localStorage.getItem(GUIDE_STORAGE_KEY);
        setDontShowAgain(stored === 'true');
      } catch (e) {
        console.warn('Could not read guide preference from localStorage:', e);
      }
    }
  }, [isOpen]);

  // Handle keyboard navigation (ArrowLeft, ArrowRight, Escape)
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        setCurrentSlideIndex((prev) => (prev < GUIDE_SLIDES.length - 1 ? prev + 1 : prev));
      } else if (e.key === 'ArrowLeft') {
        setCurrentSlideIndex((prev) => (prev > 0 ? prev - 1 : prev));
      } else if (e.key === 'Escape') {
        handleDismiss();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, dontShowAgain]);

  const handleDismiss = () => {
    try {
      if (dontShowAgain) {
        localStorage.setItem(GUIDE_STORAGE_KEY, 'true');
      } else {
        localStorage.removeItem(GUIDE_STORAGE_KEY);
      }
    } catch (e) {
      console.warn('Could not save guide preference to localStorage:', e);
    }
    onClose();
  };

  const handleToggleDontShowAgain = (checked: boolean) => {
    setDontShowAgain(checked);
    try {
      if (checked) {
        localStorage.setItem(GUIDE_STORAGE_KEY, 'true');
      } else {
        localStorage.removeItem(GUIDE_STORAGE_KEY);
      }
    } catch (e) {
      console.warn('Could not persist preference:', e);
    }
  };

  const currentSlide = GUIDE_SLIDES[currentSlideIndex];

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div 
        className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xl overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="order-guide-title"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 15 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-4xl bg-white/90 dark:bg-[#0D151C]/90 backdrop-blur-2xl border border-white/60 dark:border-white/10 shadow-[0_20px_60px_0_rgba(31,38,135,0.14)] rounded-3xl flex flex-col overflow-hidden my-auto"
        >
          {/* Top Bar (Clean Glassmorphism) */}
          <div className="px-5 sm:px-7 py-4 border-b border-slate-200/60 dark:border-slate-800/80 flex items-center justify-between gap-4 bg-white/50 dark:bg-slate-900/40">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-teal-500/10 dark:bg-teal-400/10 border border-teal-500/20 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0 shadow-2xs">
                <BookOpen className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400 bg-teal-500/10 px-2 py-0.5 rounded-full">
                    Official Guide
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono hidden sm:inline">
                    7 Steps
                  </span>
                </div>
                <h2 
                  id="order-guide-title" 
                  className="font-sans font-bold text-base sm:text-lg text-[#1A1D20] dark:text-white truncate mt-0.5"
                >
                  How to Order? Products &amp; Services
                </h2>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Close Button */}
              <button
                type="button"
                onClick={handleDismiss}
                className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center transition-all cursor-pointer shadow-xs hover:scale-105 active:scale-95"
                aria-label="Close guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Step Pill Navigation (Quick Jump) */}
          <div className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-200/60 dark:border-slate-800/80 px-4 sm:px-6 py-2.5 flex items-center gap-1.5 overflow-x-auto scrollbar-none">
            {GUIDE_SLIDES.map((slide, idx) => {
              const isActive = idx === currentSlideIndex;
              return (
                <button
                  key={slide.id}
                  type="button"
                  onClick={() => setCurrentSlideIndex(idx)}
                  className={`px-3 py-1 rounded-full text-xs font-medium whitespace-nowrap transition-all cursor-pointer ${
                    isActive 
                      ? 'bg-teal-600 text-white shadow-sm shadow-teal-500/20' 
                      : 'bg-white/80 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60'
                  }`}
                >
                  <span>{slide.stepLabel}</span>
                </button>
              );
            })}
          </div>

          {/* Main Slide Viewer Content Area */}
          <div className="p-4 sm:p-7 flex flex-col gap-4">
            
            {/* Slide Header: Step Badge & Headline */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200/60 dark:border-slate-800/80 pb-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-[11px] font-semibold uppercase px-2.5 py-0.5 rounded-full bg-teal-500/10 text-teal-700 dark:text-teal-300 border border-teal-500/20">
                    Slide {currentSlideIndex + 1} of {GUIDE_SLIDES.length}
                  </span>
                  {currentSlide.stepNumber && (
                    <span className="font-mono text-[11px] font-semibold uppercase px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      Step {currentSlide.stepNumber}
                    </span>
                  )}
                </div>
                <h3 className="font-sans font-bold text-lg sm:text-xl text-[#1A1D20] dark:text-white tracking-tight">
                  {currentSlide.title}
                </h3>
              </div>

              {/* Progress Dots */}
              <div className="hidden md:flex items-center gap-1.5 shrink-0">
                {GUIDE_SLIDES.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setCurrentSlideIndex(i)}
                    className={`w-2 h-2 rounded-full transition-all ${
                      i === currentSlideIndex 
                        ? 'bg-teal-600 w-4' 
                        : 'bg-slate-200 dark:bg-slate-700'
                    }`}
                    aria-label={`Jump to slide ${i + 1}`}
                  />
                ))}
              </div>
            </div>

            {/* Visual Screenshot Graphic with Frosted Glass Border */}
            <div className="relative rounded-2xl overflow-hidden bg-slate-950 border border-slate-200/80 dark:border-white/10 shadow-[0_8px_32px_0_rgba(0,0,0,0.15)] aspect-[16/9] flex items-center justify-center group">
              <img
                src={currentSlide.image}
                alt={currentSlide.title}
                className="w-full h-full object-contain bg-black transition-transform duration-300 group-hover:scale-[1.01]"
                loading="eager"
              />

              {/* Navigation overlays on image sides */}
              <button
                type="button"
                onClick={() => setCurrentSlideIndex(prev => Math.max(0, prev - 1))}
                disabled={currentSlideIndex === 0}
                className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/80 dark:bg-black/70 hover:bg-white dark:hover:bg-black text-slate-700 dark:text-white flex items-center justify-center disabled:opacity-0 transition-all cursor-pointer shadow-md backdrop-blur-md"
                aria-label="Previous step"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>

              <button
                type="button"
                onClick={() => setCurrentSlideIndex(prev => Math.min(GUIDE_SLIDES.length - 1, prev + 1))}
                disabled={currentSlideIndex === GUIDE_SLIDES.length - 1}
                className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white/80 dark:bg-black/70 hover:bg-white dark:hover:bg-black text-slate-700 dark:text-white flex items-center justify-center disabled:opacity-0 transition-all cursor-pointer shadow-md backdrop-blur-md"
                aria-label="Next step"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>

            {/* Step Description & Pro Tip */}
            <div className="bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/80 rounded-2xl p-4 space-y-2">
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 font-medium leading-relaxed">
                {currentSlide.description}
              </p>
              {currentSlide.highlightNote && (
                <div className="flex items-center gap-2 text-xs font-semibold text-teal-800 dark:text-teal-300 bg-teal-50/80 dark:bg-teal-950/40 px-3 py-1.5 rounded-xl border border-teal-200 dark:border-teal-800/40">
                  <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span>{currentSlide.highlightNote}</span>
                </div>
              )}
            </div>

          </div>

          {/* Bottom Action Footer with "Don't show this again" Toggle & Stepper Buttons */}
          <div className="px-5 sm:px-7 py-4 border-t border-slate-200/60 dark:border-slate-800/80 bg-white/50 dark:bg-slate-900/40 flex flex-col sm:flex-row items-center justify-between gap-4">
            
            {/* The "Don't show this again" Checkbox (User Directive) */}
            <label 
              htmlFor="dont-show-guide-again"
              className="inline-flex items-center gap-2.5 cursor-pointer select-none group"
            >
              <div className="relative flex items-center justify-center">
                <input
                  id="dont-show-guide-again"
                  type="checkbox"
                  checked={dontShowAgain}
                  onChange={(e) => handleToggleDontShowAgain(e.target.checked)}
                  className="w-4.5 h-4.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 checked:bg-teal-600 checked:border-teal-600 focus:ring-0 cursor-pointer transition-colors"
                />
                {dontShowAgain && (
                  <Check className="w-3 h-3 text-white absolute pointer-events-none stroke-[3]" />
                )}
              </div>
              <span className="text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 group-hover:text-teal-600 transition-colors">
                Don't show this again
              </span>
            </label>

            {/* Stepper Buttons (Prev / Next / Finish) */}
            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={() => setCurrentSlideIndex(prev => Math.max(0, prev - 1))}
                disabled={currentSlideIndex === 0}
                className="px-4 py-2 text-xs font-semibold rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border border-slate-200/80 dark:border-slate-700 disabled:opacity-40 disabled:cursor-not-allowed hover:bg-slate-200 dark:hover:bg-slate-700 transition-all cursor-pointer shadow-xs"
              >
                Previous
              </button>

              {currentSlideIndex < GUIDE_SLIDES.length - 1 ? (
                <button
                  type="button"
                  onClick={() => setCurrentSlideIndex(prev => prev + 1)}
                  className="px-5 py-2 text-xs font-semibold rounded-full bg-teal-600 hover:bg-teal-700 text-white transition-all cursor-pointer shadow-md shadow-teal-500/20 hover:-translate-y-0.5 active:translate-y-0 flex items-center gap-1.5"
                >
                  <span>Next Step</span>
                  <ChevronRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleDismiss}
                  className="px-5 py-2 text-xs font-semibold rounded-full bg-teal-600 hover:bg-teal-700 text-white transition-all cursor-pointer shadow-md shadow-teal-500/20 hover:-translate-y-0.5 active:translate-y-0 flex items-center gap-1.5"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Got It, Start Shopping</span>
                </button>
              )}
            </div>

          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
