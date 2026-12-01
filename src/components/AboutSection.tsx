import React, { useState, useEffect, useRef } from 'react';
import { Award, Film, CheckCircle2 } from 'lucide-react';
import { motion } from 'framer-motion';
import founderPortraitImg from '../assets/images/debangsu_chakraborty_founder.png';
import { ClapperboardMark } from './Logo';

interface AboutSectionProps {
  onOpenBooking: () => void;
}

export const AboutSection: React.FC<AboutSectionProps> = ({ onOpenBooking }) => {
  const [isCardModalOpen, setIsCardModalOpen] = useState(false);
  const [isCardFlipped, setIsCardFlipped] = useState(false);

  // Swipe-to-flip gesture references
  const touchStartXRef = useRef<number | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const touchStartTimeRef = useRef<number>(0);
  const isSwipingRef = useRef<boolean>(false);

  const handleTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      touchStartXRef.current = e.touches[0].clientX;
      touchStartYRef.current = e.touches[0].clientY;
      touchStartTimeRef.current = Date.now();
      isSwipingRef.current = false;
    }
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const currentX = e.touches[0].clientX;
    const currentY = e.touches[0].clientY;
    const deltaX = currentX - touchStartXRef.current;
    const deltaY = currentY - touchStartYRef.current;

    // Detect if this is a deliberate horizontal swipe movement
    if (Math.abs(deltaX) > 15 && Math.abs(deltaX) > Math.abs(deltaY)) {
      isSwipingRef.current = true;
    }
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null || touchStartYRef.current === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const touchEndY = e.changedTouches[0].clientY;
    const deltaX = touchEndX - touchStartXRef.current;
    const deltaY = touchEndY - touchStartYRef.current;
    const duration = Date.now() - touchStartTimeRef.current;

    // Trigger flip if horizontal swipe distance > 35px or quick flick (< 350ms)
    const isHorizontalSwipe = Math.abs(deltaX) > 35 && Math.abs(deltaX) > Math.abs(deltaY) * 1.1;
    const isQuickFlick = duration < 350 && Math.abs(deltaX) > 25 && Math.abs(deltaX) > Math.abs(deltaY);

    if (isHorizontalSwipe || isQuickFlick) {
      setIsCardFlipped(prev => !prev);
      isSwipingRef.current = true;
    }

    touchStartXRef.current = null;
    touchStartYRef.current = null;
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isCardModalOpen) {
        setIsCardModalOpen(false);
        setIsCardFlipped(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isCardModalOpen]);

  return (
    <section id="about" className="py-20 bg-slate-100/70 dark:bg-[#0F172A] border-y border-slate-200 dark:border-slate-800 transition-colors relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          
          {/* Founder Environmental Portrait Card */}
          <div className="lg:col-span-5 relative">
            <div className="founder-card relative rounded-lg overflow-hidden border border-[#E5DCD5] dark:border-slate-700 shadow-xl bg-white dark:bg-slate-900 w-full max-w-md mx-auto lg:max-w-none">
              
              {/* Founder Action Button (Top-Right) */}
              <div className="founder-links-container">
                <button 
                  type="button" 
                  className="founder-link-btn" 
                  id="openCardBtn"
                  onClick={() => setIsCardModalOpen(true)}
                  aria-label="View Visiting Card"
                >
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"></path>
                    <circle cx="12" cy="12" r="3"></circle>
                  </svg>
                  <span>View Visiting Card</span>
                </button>
              </div>

              {/* Founder Image with Zero-CLS aspect ratio and authentic facial preservation */}
              <div className="relative aspect-3/4 w-full overflow-hidden bg-stone-100 dark:bg-slate-800">
                <img
                  src={founderPortraitImg}
                  alt="Debangsu Chakraborty, Founder & Multimedia Specialist at Novo Production"
                  className="w-full h-full object-cover object-top block transition-opacity duration-300"
                  loading="lazy"
                  decoding="async"
                  width={600}
                  height={800}
                  referrerPolicy="no-referrer"
                />
              </div>

              <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent flex flex-col justify-end p-4 sm:p-6 text-white pointer-events-none">
                <div className="flex items-center gap-2 mb-2">
                  <ClapperboardMark size={22} />
                  <span className="text-[10px] sm:text-xs font-bold uppercase tracking-widest text-[#2A8080] bg-white/95 px-2 py-0.5 rounded">
                    Founder &amp; Creative Director
                  </span>
                </div>
                <p className="font-display text-xl sm:text-2xl font-bold">Debangsu Chakraborty</p>
                <p className="text-xs text-white/80 mt-0.5">
                  Novo Production
                </p>
              </div>
            </div>

            {/* Experience & Specialist Badge - Compact & Non-Overlapping */}
            <div className="mt-3 flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-lg bg-white dark:bg-slate-800/90 border border-[#E5DCD5] dark:border-slate-700 shadow-xs max-w-md mx-auto lg:max-w-none">
              <div className="flex items-center gap-2">
                <span className="font-display text-base sm:text-lg font-bold text-[#2A8080] dark:text-[#2DD4BF] tabular-nums leading-none whitespace-nowrap">
                  2+ Years
                </span>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#536060] dark:text-slate-300">
                  Experience
                </span>
              </div>
              <motion.span
                initial={{ opacity: 0, scale: 0.8 }}
                animate={{ opacity: 1, scale: 1 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-widest bg-[#2A8080]/10 text-[#2A8080] dark:bg-[#2A8080]/20 dark:text-[#2DD4BF] border border-[#2A8080]/30 shadow-2xs"
              >
                <Award className="w-3 h-3 text-[#2A8080] dark:text-[#2DD4BF]" />
                <span>Expertise</span>
              </motion.span>
            </div>
          </div>

          {/* Editorial Content / Founder Card Text Container */}
          <div className="lg:col-span-7 founder-card-text mt-6 lg:mt-0">
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-[#2A8080] mb-2">
              Founder &amp; Creative Leadership
            </p>
            
            <h2 className="font-display text-2xl sm:text-4xl lg:text-5xl font-bold text-[#1A2E30] dark:text-white tracking-tight leading-tight mb-2">
              Debangsu Chakraborty
            </h2>

            <p className="text-xs sm:text-sm font-semibold uppercase tracking-wider text-[#C04020] mb-6">
              Founder · Multimedia Specialist · Video Editor · Graphic Designer · 3D Artist · YouTube Growth Strategist
            </p>

            {/* Verbatim Official Biography Paragraph */}
            <div className="prose prose-slate dark:prose-invert max-w-none mb-8">
              <p className="text-sm sm:text-base lg:text-lg text-[#1A2E30] dark:text-slate-100 leading-relaxed font-normal bg-white dark:bg-slate-800/80 p-4 sm:p-6 rounded-lg border border-[#E5DCD5] dark:border-slate-700 shadow-xs">
                Debangsu Chakraborty is a Multimedia Specialist, Video Editor, Graphic Designer, 3D Artist, and YouTube Growth Strategist with proven expertise in driving creator success. Having partnered with independent creators to grow YouTube channels past 1 to 2 million subscribers, Debangsu specializes in high-retention video editing, advanced photo retouching, channel branding, and 3D modeling in Blender. Balancing technical precision with creative strategy, he leads Novo Production to deliver high-impact digital experiences.
              </p>
            </div>

            {/* Quantitative Proof Row - Fluid Anti-Overlap Columns */}
            <div className="grid grid-cols-3 gap-2 sm:gap-6 py-4 sm:py-6 border-y border-[#E5DCD5] dark:border-slate-800 mb-8">
              <div>
                <span className="font-display text-2xl sm:text-4xl font-bold text-[#2A8080] block tabular-nums">
                  1M–2M+
                </span>
                <span className="text-[11px] sm:text-xs text-[#536060] dark:text-slate-400 mt-1 block">
                  Audience Scale
                </span>
              </div>
              <div>
                <span className="font-display text-2xl sm:text-4xl font-bold text-[#2A8080] block tabular-nums">
                  1,200+
                </span>
                <span className="text-[11px] sm:text-xs text-[#536060] dark:text-slate-400 mt-1 block">
                  Assets Delivered
                </span>
              </div>
              <div>
                <span className="font-display text-2xl sm:text-4xl font-bold text-[#2A8080] block tabular-nums">
                  4.9★
                </span>
                <span className="text-[11px] sm:text-xs text-[#536060] dark:text-slate-400 mt-1 block">
                  Client Rating
                </span>
              </div>
            </div>

            {/* Guarantees List */}
            <div className="space-y-2 mb-8 text-xs sm:text-sm text-[#1A2E30] dark:text-slate-200">
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#2A8080] shrink-0" />
                <span>Direct attention from Debangsu Chakraborty on every primary master cut</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#2A8080] shrink-0" />
                <span>High-retention editorial pacing calibrated for YouTube algorithms</span>
              </div>
              <div className="flex items-center gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-[#2A8080] shrink-0" />
                <span>Blender 3D modeling, commercial photo retouching &amp; broadcast grade delivery</span>
              </div>
            </div>

            {/* Action Triggers: Primary Consultation CTA */}
            <div className="flex flex-wrap items-center gap-3.5">
              <button
                type="button"
                onClick={onOpenBooking}
                className="px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-white bg-[#C04020] hover:bg-[#9e3217] rounded shadow-xs hover:shadow transition-all inline-flex items-center gap-2 cursor-pointer"
              >
                <span>Work Directly With Debangsu</span>
                <Film className="w-4 h-4" />
              </button>
            </div>

          </div>

        </div>

      </div>

      {/* 3D Interactive Modal Backdrop */}
      <div 
        id="cardModal" 
        className={`card-modal-overlay ${isCardModalOpen ? 'active' : ''}`}
        aria-hidden={!isCardModalOpen}
        onClick={(e) => {
          if (e.target === e.currentTarget) {
            setIsCardModalOpen(false);
            setIsCardFlipped(false);
          }
        }}
      >
        <div className="card-modal-content">
          <button 
            type="button" 
            className="close-card-btn" 
            id="closeCardBtn" 
            aria-label="Close visiting card modal (Esc)"
            onClick={() => {
              setIsCardModalOpen(false);
              setIsCardFlipped(false);
            }}
          >
            &times;
          </button>
          <p className="flip-hint" aria-live="polite">
            <span className="flip-hint-icon">↺</span>
            <span>Click or swipe card to flip 3D view</span>
          </p>
          
          {/* 3D Flipping Card Container with Touch Swipe Gesture Support */}
          <div 
            className={`card-3d-wrapper ${isCardFlipped ? 'flipped' : ''}`} 
            id="visitingCard3D"
            onClick={() => {
              if (isSwipingRef.current) {
                isSwipingRef.current = false;
                return;
              }
              setIsCardFlipped(!isCardFlipped);
            }}
            onTouchStart={handleTouchStart}
            onTouchMove={handleTouchMove}
            onTouchEnd={handleTouchEnd}
            role="button"
            tabIndex={0}
            aria-label="3D Visiting Card, click or swipe to flip between front and back"
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                setIsCardFlipped(!isCardFlipped);
              }
            }}
          >
            <div className="card-3d-inner">
              {/* Front Side */}
              <div className="card-face card-front">
                <img 
                  src="/Screenshot 2026-10-02 221521.png" 
                  alt="Debangsu Chakraborty Visiting Card Front" 
                  className="card-img" 
                  onError={(e) => {
                    const target = e.currentTarget;
                    if (!target.src.endsWith('.jpg')) {
                      target.src = '/Screenshot 2026-10-02 221521.jpg';
                    }
                  }}
                />
              </div>
              {/* Back Side */}
              <div className="card-face card-back">
                <img 
                  src="/Screenshot 2026-10-02 221544.png" 
                  alt="Novo Production Visiting Card Back" 
                  className="card-img" 
                  onError={(e) => {
                    const target = e.currentTarget;
                    if (!target.src.endsWith('.jpg')) {
                      target.src = '/Screenshot 2026-10-02 221544.jpg';
                    }
                  }}
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};



