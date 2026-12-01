import React, { useRef } from 'react';
import { motion, useScroll, useTransform } from 'framer-motion';
import { ArrowDown, Sparkles } from 'lucide-react';
import heroStudioImg from '../assets/images/hero_studio_workspace_1790259063079.jpg';
import { ClapperboardMark } from './Logo';
import { CORE_FLAGSHIP_PILLARS, PRODUCT_CATALOG, formatINR } from '../data/productsData';

interface HeroProps {
  onScrollToServices: () => void;
  onOpenBooking: () => void;
  onNavigatePillar?: (code: string) => void;
}

export const Hero: React.FC<HeroProps> = ({ onScrollToServices, onOpenBooking, onNavigatePillar }) => {
  const sectionRef = useRef<HTMLElement>(null);

  // Scroll progress linked specifically to the hero section lifecycle
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });

  // Smooth, subtle parallax transforms for multi-plane depth
  const ambientOrb1Y = useTransform(scrollYProgress, [0, 1], [0, -90]);
  const ambientOrb2Y = useTransform(scrollYProgress, [0, 1], [0, 110]);
  const bgGridY = useTransform(scrollYProgress, [0, 1], [0, 60]);
  const studioImgParallax = useTransform(scrollYProgress, [0, 1], ['-5%', '7%']);
  const floatingCardY = useTransform(scrollYProgress, [0, 1], [0, -32]);

  return (
    <section 
      id="top" 
      ref={sectionRef}
      className="relative pt-24 pb-16 md:pt-32 md:pb-24 overflow-hidden border-b border-stone-200/80 dark:border-white/10 transition-colors"
    >
      {/* Parallax Subtle Studio Precision Grid */}
      <motion.div 
        style={{ y: bgGridY }}
        className="absolute inset-0 opacity-[0.035] dark:opacity-[0.06] pointer-events-none -z-10"
        aria-hidden="true"
      >
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#0f172a_1px,transparent_1px),linear-gradient(to_bottom,#0f172a_1px,transparent_1px)] dark:bg-[linear-gradient(to_right,#f8fafc_1px,transparent_1px),linear-gradient(to_bottom,#f8fafc_1px,transparent_1px)] bg-[size:3.5rem_3.5rem]" />
      </motion.div>

      {/* Background ambient gradient glow with scroll-triggered parallax */}
      <motion.div 
        style={{ y: ambientOrb1Y }}
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.2, ease: 'easeOut' }}
        className="absolute top-0 left-1/4 w-[600px] h-[600px] rounded-full bg-teal-500/10 dark:bg-teal-400/10 blur-[120px] pointer-events-none -z-10 will-change-transform"
        aria-hidden="true"
      />
      <motion.div 
        style={{ y: ambientOrb2Y }}
        initial={{ opacity: 0, scale: 0.8 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 1.4, delay: 0.2, ease: 'easeOut' }}
        className="absolute bottom-0 right-10 w-[450px] h-[450px] rounded-full bg-orange-500/10 dark:bg-orange-400/10 blur-[90px] pointer-events-none -z-10 will-change-transform"
        aria-hidden="true"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Split Editorial Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-8 items-center">
          
          {/* Left Column: Brand & Founder Positioning */}
          <motion.div 
            initial={{ opacity: 0, y: 25 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-7 flex flex-col justify-center"
          >
            
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 }}
              className="inline-flex items-center gap-2.5 text-xs font-bold uppercase tracking-[0.16em] text-[#2A8080] mb-4 bg-white/80 dark:bg-slate-900/80 border border-[#E5DCD5] px-3 py-1.5 rounded-full w-fit shadow-2xs backdrop-blur-xs"
            >
              <ClapperboardMark size={18} />
              <span>Novo Production · Est. 2024</span>
              <span className="text-[#536060]/40">|</span>
              <span className="text-[#536060]">Official Media Agency</span>
            </motion.div>

            <motion.h1 
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.15, ease: [0.16, 1, 0.3, 1] }}
              className="font-display text-4xl sm:text-5xl lg:text-6xl font-bold tracking-tight text-[#1A2E30] leading-[1.08] mb-4 text-balance"
            >
              Debangsu Chakraborty
            </motion.h1>

            <motion.p 
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.25 }}
              className="text-sm sm:text-base font-semibold uppercase tracking-widest text-[#2A8080] mb-6"
            >
              Founder &amp; Multimedia Specialist
            </motion.p>

            <motion.p 
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.35 }}
              className="text-lg sm:text-xl text-[#536060] font-normal leading-relaxed max-w-2xl mb-8"
            >
              The standard for creators and brands who accept nothing less than extraordinary. We engineer viral dating content concepts, editorial photo retouching, and hyper-retention gaming video editing built to dominate digital feeds.
            </motion.p>

            {/* 4 Master Catalog Flagship Core Product Pillars Showcase */}
            <motion.div 
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.45 }}
              className="mb-8 pt-2"
            >
              <div className="flex items-center justify-between mb-2.5">
                <span className="text-[11px] font-bold uppercase tracking-widest text-teal-700 dark:text-teal-300 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                  <span>4 Master Catalog Flagship Pillars (50% Off)</span>
                </span>
                <span className="text-[10px] text-slate-500 font-mono hidden sm:inline">
                  Direct Storefront Access
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {CORE_FLAGSHIP_PILLARS.map((pillar) => (
                  <motion.div 
                    key={pillar.code}
                    whileHover={{ y: -3, scale: 1.01 }}
                    onClick={() => onNavigatePillar ? onNavigatePillar(pillar.code) : onScrollToServices()}
                    className="p-3 rounded-xl bg-white/80 dark:bg-slate-900/80 border border-slate-200/80 dark:border-slate-800 hover:border-teal-500 dark:hover:border-teal-400 shadow-2xs hover:shadow-md transition-all cursor-pointer group flex flex-col justify-between"
                  >
                    <div className="flex items-center justify-between gap-1 mb-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-mono text-[9px] font-bold px-1.5 py-0.5 rounded bg-teal-500/10 text-teal-700 dark:text-teal-300">
                          {pillar.code}
                        </span>
                        <span className="text-[9px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                          {pillar.category}
                        </span>
                      </div>
                      <span className="text-[9px] font-bold text-orange-600 dark:text-orange-400 bg-orange-500/10 px-1.5 py-0.5 rounded">
                        {pillar.discount_pct} OFF
                      </span>
                    </div>
                    <div className="font-bold text-xs text-[#0F172A] dark:text-white line-clamp-1 group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors">
                      {pillar.name}
                    </div>
                    <div className="flex items-baseline justify-between pt-1 mt-1 border-t border-slate-100 dark:border-slate-800 text-[11px]">
                      <span className="text-slate-400 text-[10px] line-through font-mono">
                        {formatINR(pillar.cost)}
                      </span>
                      <span className="font-mono font-bold text-emerald-600 dark:text-emerald-400">
                        {formatINR(pillar.sale)}
                      </span>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>

            {/* Action CTA Group */}
            <motion.div 
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, delay: 0.55 }}
              className="flex flex-wrap items-center gap-4"
            >
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={onScrollToServices}
                className="px-6 py-3.5 text-xs font-bold uppercase tracking-wider text-white bg-teal-600 hover:bg-teal-700 rounded-xl shadow-sm shadow-teal-600/25 hover:shadow transition-all inline-flex items-center gap-2 cursor-pointer"
              >
                <span>Explore Core Offerings</span>
                <ArrowDown className="w-4 h-4" />
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                onClick={onOpenBooking}
                className="px-6 py-3.5 text-xs font-semibold uppercase tracking-wider text-[#0F172A] dark:text-[#F8FAFC] hover:text-teal-600 dark:hover:text-teal-400 bg-white dark:bg-white/5 border border-slate-200/80 dark:border-white/10 hover:border-teal-500/40 rounded-xl transition-all cursor-pointer shadow-xs"
              >
                Start Direct Project
              </motion.button>
            </motion.div>

            {/* Credibility Stats */}
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.7, delay: 0.7 }}
              className="mt-10 pt-6 border-t border-stone-200/80 dark:border-white/10 flex items-center gap-6 sm:gap-10 text-xs text-stone-600 dark:text-[#9ca3af]"
            >
              <div>
                <span className="block font-sans text-xl sm:text-2xl font-black text-[#1A2E30] dark:text-[#f3f4f6] tabular-nums">
                  1,200+
                </span>
                <span className="tracking-wide">Assets Delivered</span>
              </div>
              <div className="w-px h-8 bg-stone-200 dark:bg-white/10" />
              <div>
                <span className="block font-sans text-xl sm:text-2xl font-black text-[#1A2E30] dark:text-[#f3f4f6] tabular-nums">
                  4.9 / 5
                </span>
                <span className="tracking-wide">Client Rating</span>
              </div>
              <div className="w-px h-8 bg-stone-200 dark:bg-white/10" />
              <div>
                <span className="block font-sans text-xl sm:text-2xl font-black text-[#1A2E30] dark:text-[#f3f4f6] tabular-nums">
                  {PRODUCT_CATALOG.length}
                </span>
                <span className="tracking-wide">Catalog Items</span>
              </div>
            </motion.div>

          </motion.div>

          {/* Right Column: Studio Showcase Asset with scroll-triggered parallax */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.92, x: 30 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            transition={{ duration: 0.85, delay: 0.25, ease: [0.16, 1, 0.3, 1] }}
            className="lg:col-span-5 relative"
          >
            <div className="relative rounded-lg overflow-hidden border border-[#E5DCD5] shadow-xl bg-slate-100 dark:bg-slate-900 group">
              {/* Inner Parallax Viewport */}
              <div className="relative aspect-4/3 overflow-hidden">
                <motion.img
                  style={{ y: studioImgParallax, scale: 1.14 }}
                  src={heroStudioImg}
                  alt="Novo Production Studio Suite equipped for 4K video editing, color grading and audio mastering"
                  className="w-full h-full object-cover block will-change-transform transition-transform duration-700 group-hover:scale-[1.18]"
                  referrerPolicy="no-referrer"
                />
              </div>

              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent flex flex-col justify-end p-6 text-white pointer-events-none">
                <div className="flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-amber-300 mb-1">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Novo Studio Rig</span>
                </div>
                <p className="font-display text-lg font-bold">
                  Color-Calibrated &amp; Acoustic Production Suite
                </p>
                <p className="text-xs text-white/80 mt-1">
                  Equipped with multi-monitor DaVinci Resolve, Premiere Pro &amp; studio-grade monitoring.
                </p>
              </div>
            </div>

            {/* Floating Quality Tag with gentle float animation and parallax offset */}
            <motion.div 
              style={{ y: floatingCardY }}
              className="absolute -bottom-4 -left-4 sm:left-4 bg-white dark:bg-[#111827] border border-[#E5DCD5] dark:border-slate-800 rounded px-4 py-2.5 shadow-md flex items-center gap-3 z-10 will-change-transform"
            >
              <span className="w-3 h-3 rounded-full bg-emerald-500 animate-pulse" />
              <div className="text-left">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#1A2E30] leading-none">
                  Currently Accepting
                </p>
                <p className="text-[10px] text-[#536060] mt-0.5">
                  Q2 Creative &amp; Post-Production Slots
                </p>
              </div>
            </motion.div>

          </motion.div>

        </div>

      </div>
    </section>
  );
};
