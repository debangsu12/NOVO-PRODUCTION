import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Sparkles, Clock, FastForward, CheckCircle2 } from 'lucide-react';
import datingImg from '../assets/images/dating_content_concept_1790259081141.jpg';
import photoImg from '../assets/images/photo_retouching_showcase_1790259099400.jpg';
import gamingImg from '../assets/images/gaming_video_editing_1790259115379.jpg';
import studioImg from '../assets/images/hero_studio_workspace_1790259063079.jpg';

interface WebpagePreloaderProps {
  onComplete?: () => void;
  forceShow?: boolean;
}

// Exactly 12.0 seconds total duration (matches the 10 to 15-second intro specification)
const TOTAL_DURATION_SEC = 12;
const TOTAL_DURATION_MS = TOTAL_DURATION_SEC * 1000;

export const WebpagePreloader: React.FC<WebpagePreloaderProps> = ({ 
  onComplete,
  forceShow = false 
}) => {
  // Intro Phases:
  // 'intro': 0s - 3.2s -> Dark charcoal/near-black bg, glowing red rounded-square container with bold white 'N', dark pill '( INTRO )'
  // 'kinetic': 3.2s - 6.5s -> Sliding marquee tracks: "CREATIVE — NOVO — HIGH — NOVO STUDIO — VIRAL" in alternating dark gray and bright red
  // 'cards': 6.5s - 10.2s -> 4 preview feature cards slide up with red category tags (3D Motion Design, Dating Content Concepts, Photo Frequency Retouch, 4K Gaming Edits)
  // 'outro': 10.2s - 12.0s -> Dramatic solid bright-red background block, "( OUTRO )", bold white serif "UNVEILING NOVO STUDIO", "DEBANGSU CHAKRABORTY // READY"
  // 'done': > 12.0s -> Unveil site
  const [phase, setPhase] = useState<'intro' | 'kinetic' | 'cards' | 'outro' | 'done'>('intro');
  const [isVisible, setIsVisible] = useState(true);
  const [elapsedMs, setElapsedMs] = useState(0);
  const startTimeRef = useRef<number>(Date.now());

  // Listen for Escape key for instant skip
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleSkip();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReducedMotion && !forceShow) {
      setIsVisible(false);
      setPhase('done');
      onComplete?.();
      return;
    }

    const hasPlayed = sessionStorage.getItem('novo_preloader_seen');
    if (hasPlayed && !forceShow) {
      setIsVisible(false);
      setPhase('done');
      onComplete?.();
      return;
    }

    startTimeRef.current = Date.now();

    const intervalTimer = setInterval(() => {
      const elapsed = Date.now() - startTimeRef.current;
      setElapsedMs(Math.min(elapsed, TOTAL_DURATION_MS));
    }, 40);

    // 10 to 15-second sequence choreography (12.0s total):
    // Phase 1 -> Phase 2 (Kinetic marquee) at 3.2s
    const t1 = setTimeout(() => {
      setPhase('kinetic');
    }, 3200);

    // Phase 2 -> Phase 3 (Feature cards slide up) at 6.5s
    const t2 = setTimeout(() => {
      setPhase('cards');
    }, 6500);

    // Phase 3 -> Phase 4 (Solid bright-red OUTRO) at 10.2s
    const t3 = setTimeout(() => {
      setPhase('outro');
    }, 10200);

    // Phase 4 complete & reveal website at 12.0s
    const t4 = setTimeout(() => {
      setPhase('done');
      setIsVisible(false);
      sessionStorage.setItem('novo_preloader_seen', 'true');
      onComplete?.();
    }, TOTAL_DURATION_MS + 200);

    return () => {
      clearInterval(intervalTimer);
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
      clearTimeout(t4);
    };
  }, [forceShow, onComplete]);

  const handleSkip = () => {
    setIsVisible(false);
    setPhase('done');
    sessionStorage.setItem('novo_preloader_seen', 'true');
    onComplete?.();
  };

  if (!isVisible) return null;

  const secondsRemaining = Math.max(0, Math.ceil((TOTAL_DURATION_MS - elapsedMs) / 1000));
  const progressPercent = Math.min(100, (elapsedMs / TOTAL_DURATION_MS) * 100);

  // 4 preview feature cards with red category tags
  const featureCards = [
    {
      title: '3D Motion Design',
      tag: '3D Motion Design',
      sub: 'CGI Renders & Kinetic Typography',
      image: studioImg,
    },
    {
      title: 'Dating Content Concepts',
      tag: 'Dating Content Concepts',
      sub: 'High-Retention Viral Hook Strategy',
      image: datingImg,
    },
    {
      title: 'Photo Frequency Retouch',
      tag: 'Photo Frequency Retouch',
      sub: 'Editorial & Micro-Contrast Grading',
      image: photoImg,
    },
    {
      title: '4K Gaming Edits',
      tag: '4K Gaming Edits',
      sub: 'Velocity Sync & Cinematic SFX',
      image: gamingImg,
    },
  ];

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          key="preloader-overlay"
          initial={{ opacity: 1 }}
          exit={{ 
            y: '-100%', 
            transition: { duration: 0.6, ease: [0.77, 0, 0.175, 1] } 
          }}
          className="fixed inset-0 z-[99999] overflow-hidden select-none bg-[#0D0F12] text-white flex flex-col justify-between"
          style={{ willChange: 'transform' }}
          role="status"
          aria-live="polite"
          aria-label="Loading Novo Production intro video"
        >
          {/* ========================================================================= */}
          {/* PERSISTENT HEADER BAR (During Intro): TOP LEFT & TOP RIGHT CONTROLS       */}
          {/* ========================================================================= */}
          {phase !== 'outro' && (
            <div className="w-full px-6 sm:px-10 py-5 sm:py-6 flex items-center justify-between relative z-40 bg-[#0D0F12]/80 backdrop-blur-md border-b border-white/5">
              {/* Top Left: Crisp white text for "NOVO PRODUCTION // REEL LOAD" */}
              <div className="flex items-center gap-3">
                <span className="w-2.5 h-2.5 rounded-full bg-[#FF3B30] shadow-[0_0_10px_#FF3B30] animate-pulse" />
                <span className="text-xs sm:text-sm font-mono font-bold tracking-[0.2em] text-white uppercase">
                  NOVO PRODUCTION // REEL LOAD
                </span>
              </div>

              {/* Top Right: "SKIP [ESC]" button & countdown ticker */}
              <div className="flex items-center gap-3 sm:gap-4">
                <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-neutral-900 border border-neutral-800 text-[11px] font-mono font-medium text-neutral-400">
                  <Clock className="w-3.5 h-3.5 text-[#FF3B30] animate-spin" style={{ animationDuration: '4s' }} />
                  <span>{secondsRemaining}s</span>
                </div>

                <button
                  type="button"
                  onClick={handleSkip}
                  className="px-4 py-1.5 rounded-full text-xs font-mono font-bold tracking-wider text-white bg-white/10 hover:bg-[#FF3B30] hover:text-white border border-white/20 hover:border-[#FF3B30] backdrop-blur-md transition-all duration-200 cursor-pointer flex items-center gap-2 shadow-sm active:scale-95 group"
                  title="Skip introductory video immediately"
                >
                  <span>SKIP [ESC]</span>
                  <FastForward className="w-3.5 h-3.5 text-neutral-300 group-hover:text-white transition-colors" />
                </button>
              </div>
            </div>
          )}

          {/* User notification toast in first moments */}
          {phase === 'intro' && (
            <motion.div 
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.4 }}
              className="absolute top-20 sm:top-24 left-1/2 -translate-x-1/2 z-40 w-full max-w-xl px-4 pointer-events-none"
            >
              <div className="px-4 py-2 rounded-xl bg-neutral-950/90 border border-neutral-800 text-center shadow-2xl backdrop-blur-md flex items-center justify-center gap-2 text-xs font-mono text-neutral-300">
                <Sparkles className="w-3.5 h-3.5 text-[#FF3B30] shrink-0" />
                <span>Please note: The introductory intro will play for approximately 10 to 15 seconds upon loading the website.</span>
              </div>
            </motion.div>
          )}

          {/* ========================================================================= */}
          {/* PHASE 1 (0s - 3.2s): DARK CHARCOAL BG, GLOWING RED CONTAINER, 'N', INTRO */}
          {/* ========================================================================= */}
          {phase === 'intro' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.94 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 1.06 }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0 flex flex-col items-center justify-center z-30 px-4 text-center bg-gradient-to-b from-[#0D0F12] via-[#090A0D] to-[#040507]"
            >
              {/* Glowing Red Rounded-Square Container with Bold White Letter 'N' */}
              <div className="relative mb-6">
                <motion.div 
                  initial={{ scale: 0.85, boxShadow: '0 0 0px rgba(255,59,48,0)' }}
                  animate={{ 
                    scale: 1, 
                    boxShadow: [
                      '0 0 30px rgba(255,59,48,0.5)', 
                      '0 0 70px rgba(255,59,48,0.85)', 
                      '0 0 45px rgba(255,59,48,0.6)'
                    ] 
                  }}
                  transition={{ 
                    duration: 2.2, 
                    boxShadow: { repeat: Infinity, duration: 2, ease: 'easeInOut' } 
                  }}
                  className="w-28 h-28 sm:w-36 sm:h-36 rounded-3xl bg-[#FF3B30] flex items-center justify-center border-2 border-red-400/80 relative overflow-hidden"
                >
                  {/* Bold White Letter 'N' */}
                  <span className="text-white font-black text-6xl sm:text-7xl tracking-tighter select-none drop-shadow-[0_2px_10px_rgba(0,0,0,0.4)]">
                    N
                  </span>
                  {/* Subtle glass reflection highlight */}
                  <div className="absolute inset-0 bg-gradient-to-tr from-transparent via-white/20 to-transparent pointer-events-none" />
                </motion.div>

                {/* Ambient pulse ring */}
                <div className="absolute -inset-4 border border-[#FF3B30]/40 rounded-[2rem] animate-ping opacity-20 pointer-events-none" />
              </div>

              {/* Dark Pill-Shaped Badge Below Reading '( INTRO )' */}
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.25, duration: 0.5 }}
                className="space-y-3"
              >
                <div className="inline-flex items-center justify-center px-6 py-2 rounded-full bg-[#16181D] border border-neutral-700/80 text-white font-mono text-xs sm:text-sm font-bold tracking-[0.3em] shadow-lg">
                  ( INTRO )
                </div>

                <div className="pt-2">
                  <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white/90 uppercase font-sans">
                    NOVO PRODUCTION
                  </h1>
                  <p className="text-xs font-mono text-neutral-400 tracking-widest uppercase mt-1">
                    DEBANGSU CHAKRABORTY // MULTIMEDIA SPECIALIST
                  </p>
                </div>
              </motion.div>
            </motion.div>
          )}

          {/* ========================================================================= */}
          {/* PHASE 2 & 3: FULL DARK-MODE WITH SLIDING MARQUEE TRACKS                   */}
          {/* "CREATIVE — NOVO — HIGH — NOVO STUDIO — VIRAL" (Dark Gray & Bright Red)   */}
          {/* ========================================================================= */}
          {(phase === 'kinetic' || phase === 'cards') && (
            <div className="absolute inset-0 flex flex-col justify-center overflow-hidden pointer-events-none z-10 bg-[#090A0D]">
              {/* Marquee Track 1: Alternating Dark Gray and Bright Red */}
              <motion.div
                initial={{ x: '-20%' }}
                animate={{ x: '-60%' }}
                transition={{ duration: 8, ease: 'linear', repeat: Infinity }}
                className="whitespace-nowrap flex text-5xl sm:text-7xl lg:text-8xl font-black tracking-tighter uppercase select-none leading-none py-2"
              >
                {[...Array(4)].map((_, i) => (
                  <span key={i} className="flex items-center">
                    <span className="text-neutral-700 mx-3">CREATIVE</span>
                    <span className="text-[#FF3B30] mx-3">— NOVO —</span>
                    <span className="text-neutral-700 mx-3">HIGH</span>
                    <span className="text-[#FF3B30] mx-3">— NOVO STUDIO —</span>
                    <span className="text-neutral-700 mx-3">VIRAL</span>
                    <span className="text-neutral-800 mx-3">—</span>
                  </span>
                ))}
              </motion.div>

              {/* Marquee Track 2 (Hero Scale, Opposing Direction): Alternating Bright Red & Dark Gray */}
              <motion.div
                initial={{ x: '-60%' }}
                animate={{ x: '-15%' }}
                transition={{ duration: 7, ease: 'linear', repeat: Infinity }}
                className="whitespace-nowrap flex text-6xl sm:text-8xl lg:text-9xl font-black tracking-tighter uppercase select-none leading-none py-2"
              >
                {[...Array(4)].map((_, i) => (
                  <span key={i} className="flex items-center">
                    <span className="text-[#FF3B30] drop-shadow-[0_0_35px_rgba(255,59,48,0.4)] mx-3">NOVO</span>
                    <span className="text-neutral-800 mx-3">— HIGH —</span>
                    <span className="text-[#FF3B30] drop-shadow-[0_0_35px_rgba(255,59,48,0.4)] mx-3">NOVO STUDIO</span>
                    <span className="text-neutral-800 mx-3">— VIRAL —</span>
                    <span className="text-neutral-600 mx-3">CREATIVE</span>
                    <span className="text-neutral-800 mx-3">—</span>
                  </span>
                ))}
              </motion.div>

              {/* Marquee Track 3: Alternating Dark Gray and Bright Red */}
              <motion.div
                initial={{ x: '-10%' }}
                animate={{ x: '-50%' }}
                transition={{ duration: 8.5, ease: 'linear', repeat: Infinity }}
                className="whitespace-nowrap flex text-5xl sm:text-7xl lg:text-8xl font-black tracking-tighter uppercase select-none leading-none py-2"
              >
                {[...Array(4)].map((_, i) => (
                  <span key={i} className="flex items-center">
                    <span className="text-neutral-700 mx-3">CREATIVE</span>
                    <span className="text-[#FF3B30] mx-3">— NOVO —</span>
                    <span className="text-neutral-700 mx-3">HIGH</span>
                    <span className="text-[#FF3B30] mx-3">— NOVO STUDIO —</span>
                    <span className="text-neutral-700 mx-3">VIRAL</span>
                    <span className="text-neutral-800 mx-3">—</span>
                  </span>
                ))}
              </motion.div>
            </div>
          )}

          {/* ========================================================================= */}
          {/* PHASE 3 (6.5s - 10.2s): 4 PREVIEW FEATURE CARDS SLIDE UP                  */}
          {/* With Red Category Tags: 3D Motion Design, Dating Content Concepts,       */}
          {/* Photo Frequency Retouch, 4K Gaming Edits                                 */}
          {/* ========================================================================= */}
          {phase === 'cards' && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, y: -40 }}
              transition={{ duration: 0.4 }}
              className="absolute inset-0 z-20 flex items-center justify-center px-4 pt-14 sm:pt-20 pb-20 overflow-hidden"
            >
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5 w-full max-w-6xl">
                {featureCards.map((card, idx) => (
                  <motion.div
                    key={card.tag}
                    initial={{ y: 120, opacity: 0, scale: 0.95 }}
                    animate={{ y: 0, opacity: 1, scale: 1 }}
                    transition={{ 
                      duration: 0.65, 
                      delay: idx * 0.1,
                      ease: [0.16, 1, 0.3, 1] 
                    }}
                    className="relative rounded-2xl overflow-hidden border border-neutral-800 bg-[#12141A]/95 shadow-[0_20px_50px_rgba(0,0,0,0.8)] backdrop-blur-md flex flex-col justify-between group"
                  >
                    {/* Card Preview Image */}
                    <div className="aspect-[4/3] w-full overflow-hidden relative">
                      <img 
                        src={card.image} 
                        alt={card.title}
                        className="w-full h-full object-cover brightness-90 group-hover:scale-105 transition-transform duration-500" 
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#12141A] via-transparent to-transparent" />
                      
                      {/* RED CATEGORY TAG */}
                      <div className="absolute top-3 left-3 z-10">
                        <span className="px-2.5 py-1 rounded-md text-[10px] sm:text-[11px] font-mono font-bold tracking-wider uppercase text-white bg-[#FF3B30] shadow-[0_2px_10px_rgba(255,59,48,0.5)]">
                          {card.tag}
                        </span>
                      </div>
                    </div>

                    {/* Card Info */}
                    <div className="p-3.5 sm:p-4 space-y-1.5 bg-[#12141A]">
                      <h4 className="text-white font-bold text-sm sm:text-base leading-snug">
                        {card.title}
                      </h4>
                      <p className="text-[11px] font-mono text-neutral-400 truncate">
                        {card.sub}
                      </p>
                      
                      {/* Active line indicator */}
                      <div className="w-full h-1 bg-neutral-800 rounded-full overflow-hidden mt-2">
                        <motion.div 
                          initial={{ width: 0 }}
                          animate={{ width: '100%' }}
                          transition={{ duration: 2.4, delay: 0.2 + idx * 0.1 }}
                          className="h-full bg-[#FF3B30]" 
                        />
                      </div>
                    </div>
                  </motion.div>
                ))}
              </div>
            </motion.div>
          )}

          {/* ========================================================================= */}
          {/* PHASE 4 (10.2s - 12.0s): STRIKING SOLID BRIGHT-RED OUTRO BLOCK            */}
          {/* Displays "( OUTRO )", bold white serif "UNVEILING NOVO STUDIO",           */}
          {/* and "DEBANGSU CHAKRABORTY // READY" with minimal progress line at bottom  */}
          {/* ========================================================================= */}
          {phase === 'outro' && (
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ y: '100%', transition: { duration: 0.5, ease: [0.77, 0, 0.175, 1] } }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
              className="absolute inset-0 bg-[#FF3B30] z-50 flex flex-col items-center justify-between text-center p-6 sm:p-12 text-white"
            >
              {/* Top row inside outro */}
              <div className="w-full flex items-center justify-between max-w-5xl pt-2">
                <span className="text-xs font-mono font-bold tracking-[0.25em] text-white/90 uppercase">
                  NOVO PRODUCTION // 2026
                </span>
                <span className="text-xs font-mono font-bold tracking-widest text-white/90 uppercase">
                  FINAL TRANSITION
                </span>
              </div>

              {/* Center Content: ( OUTRO ), Bold White Serif Typography "UNVEILING NOVO STUDIO", & "DEBANGSU CHAKRABORTY // READY" */}
              <div className="space-y-6 max-w-4xl px-4 py-8">
                {/* Dark Pill / Outro Badge */}
                <motion.div 
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.1 }}
                  className="inline-block"
                >
                  <span className="px-6 py-2 rounded-full bg-black/40 border border-white/30 text-white font-mono text-xs sm:text-sm font-bold tracking-[0.3em] uppercase backdrop-blur-sm shadow-xl">
                    ( OUTRO )
                  </span>
                </motion.div>

                {/* Bold White Serif Typography reading "UNVEILING NOVO STUDIO" */}
                <motion.h2 
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.2, duration: 0.6 }}
                  className="text-4xl sm:text-6xl md:text-7xl lg:text-8xl font-black text-white tracking-tight uppercase leading-none font-serif select-none"
                  style={{ fontFamily: "'Fraunces', Georgia, serif" }}
                >
                  UNVEILING NOVO STUDIO
                </motion.h2>

                {/* DEBANGSU CHAKRABORTY // READY */}
                <motion.p 
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.3, duration: 0.5 }}
                  className="text-white/95 font-mono text-xs sm:text-base md:text-lg tracking-[0.25em] uppercase font-bold"
                >
                  DEBANGSU CHAKRABORTY // READY
                </motion.p>

                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.4 }}
                  className="pt-2 flex items-center justify-center gap-2 text-xs font-mono text-white/80"
                >
                  <CheckCircle2 className="w-4 h-4 text-white" />
                  <span>Entering production studio portal...</span>
                </motion.div>
              </div>

              {/* Minimal Progress Line at the Bottom */}
              <div className="w-full max-w-md pb-6">
                <div className="w-full h-1 bg-black/30 rounded-full overflow-hidden border border-white/20">
                  <motion.div
                    initial={{ width: '0%' }}
                    animate={{ width: '100%' }}
                    transition={{ duration: 1.6, ease: 'easeInOut' }}
                    className="h-full bg-white shadow-[0_0_12px_rgba(255,255,255,0.9)]"
                  />
                </div>
                <div className="text-[10px] font-mono tracking-widest text-white/80 mt-2">
                  LAUNCHING HOMEPAGE INTERFACE
                </div>
              </div>
            </motion.div>
          )}

          {/* ========================================================================= */}
          {/* BOTTOM PROGRESS METABAR (During Phases 1-3)                               */}
          {/* ========================================================================= */}
          {phase !== 'outro' && (
            <div className="w-full relative z-40 bg-[#0D0F12]/90 backdrop-blur-md border-t border-white/10">
              {/* Minimal Progress Bar line */}
              <div className="w-full h-1 bg-neutral-900 overflow-hidden">
                <div 
                  className="h-full bg-[#FF3B30] shadow-[0_0_10px_#FF3B30] transition-all duration-75"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <div className="px-6 sm:px-10 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2.5 font-mono text-neutral-400 text-[11px]">
                  <span className="w-2 h-2 rounded-full bg-[#FF3B30] animate-pulse" />
                  <span>SEQUENCE: {phase.toUpperCase()} // 10-15s INTRO VIDEO</span>
                  <span className="hidden md:inline text-neutral-600">|</span>
                  <span className="hidden md:inline text-neutral-400">NOVO PRODUCTION</span>
                </div>

                <div className="flex items-center gap-3">
                  <span className="text-[11px] font-mono font-semibold text-neutral-300">
                    {Math.round(progressPercent)}% LOADED ({secondsRemaining}s)
                  </span>
                  <div className="w-28 sm:w-36 h-1.5 bg-neutral-900 rounded-full overflow-hidden border border-neutral-800">
                    <div 
                      className="h-full bg-[#FF3B30] transition-all duration-75"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
};
