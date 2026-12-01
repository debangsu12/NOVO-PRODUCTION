import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  X, 
  Play, 
  Pause, 
  RotateCcw, 
  Volume2, 
  VolumeX, 
  Maximize2, 
  Sparkles, 
  Clock, 
  Layers, 
  Film, 
  CheckCircle2, 
  ArrowRight,
  ShieldCheck,
  Video
} from 'lucide-react';

interface TutorialVideoModalProps {
  isOpen: boolean;
  onClose: () => void;
  onExploreCatalog?: () => void;
}

interface Chapter {
  id: number;
  title: string;
  timestamp: string;
  startSec: number;
  endSec: number;
  subtitle: string;
  badge: string;
  accent: string;
}

const TUTORIAL_CHAPTERS: Chapter[] = [
  {
    id: 1,
    title: '1. Explore & Select Services & Packs',
    timestamp: '00:00 - 00:15',
    startSec: 0,
    endSec: 15,
    subtitle: 'Browse 48 storefront services, bundled packs, single creative software tools, and print products with transparent INR pricing and special rule details.',
    badge: 'Discovery & Catalog',
    accent: 'from-teal-500/20 to-emerald-500/20 text-teal-600 dark:text-teal-400'
  },
  {
    id: 2,
    title: '2. 1-Click Code Quick-Add & Configuration',
    timestamp: '00:15 - 00:30',
    startSec: 15,
    endSec: 30,
    subtitle: 'Type product codes like SV9CP0H1 or OF9FP5P4 into the cart search bar and configure photo image counts or video clip lengths directly.',
    badge: 'Cart Quick-Add',
    accent: 'from-cyan-500/20 to-blue-500/20 text-cyan-600 dark:text-cyan-400'
  },
  {
    id: 3,
    title: '3. Rule-Verified Server Pricing',
    timestamp: '00:30 - 00:45',
    startSec: 30,
    endSec: 45,
    subtitle: 'Photo Editing calculates Rs 50 per up to 4 images and Videos longer than 5 minutes in total cost double before the 20% discount — verified identically by server.',
    badge: 'Studio Pricing',
    accent: 'from-purple-500/20 to-indigo-500/20 text-purple-600 dark:text-purple-400'
  },
  {
    id: 4,
    title: '4. Instant HTML Invoice & Order Tracking',
    timestamp: '00:45 - 01:00',
    startSec: 45,
    endSec: 60,
    subtitle: 'Submit verified client details to generate an itemized HTML invoice and track your order reference anytime.',
    badge: 'Delivery & Invoice',
    accent: 'from-emerald-500/20 to-teal-500/20 text-emerald-600 dark:text-emerald-400'
  }
];

const TOTAL_DURATION_SEC = 60;

export const TutorialVideoModal: React.FC<TutorialVideoModalProps> = ({
  isOpen,
  onClose,
  onExploreCatalog
}) => {
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [currentTime, setCurrentTime] = useState<number>(0);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1);
  const [activeChapterIndex, setActiveChapterIndex] = useState<number>(0);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Playback timer loop
  useEffect(() => {
    if (!isOpen) {
      setIsPlaying(false);
      setCurrentTime(0);
      return;
    }

    if (isPlaying) {
      timerRef.current = setInterval(() => {
        setCurrentTime((prev) => {
          if (prev >= TOTAL_DURATION_SEC) {
            setIsPlaying(false);
            return TOTAL_DURATION_SEC;
          }
          return Math.min(TOTAL_DURATION_SEC, prev + 0.25 * playbackSpeed);
        });
      }, 250);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
    }

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isPlaying, isOpen, playbackSpeed]);

  // Sync active chapter based on current time
  useEffect(() => {
    const chapterIdx = TUTORIAL_CHAPTERS.findIndex(
      (c) => currentTime >= c.startSec && currentTime < c.endSec
    );
    if (chapterIdx !== -1 && chapterIdx !== activeChapterIndex) {
      setActiveChapterIndex(chapterIdx);
    }
  }, [currentTime, activeChapterIndex]);

  // Keyboard controls
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === ' ' || e.key === 'k') {
        e.preventDefault();
        setIsPlaying((prev) => !prev);
      } else if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowRight') {
        setCurrentTime((prev) => Math.min(TOTAL_DURATION_SEC, prev + 5));
      } else if (e.key === 'ArrowLeft') {
        setCurrentTime((prev) => Math.max(0, prev - 5));
      } else if (e.key === 'm') {
        setIsMuted((prev) => !prev);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const clickX = e.clientX - rect.left;
    const ratio = Math.max(0, Math.min(1, clickX / rect.width));
    const newTime = ratio * TOTAL_DURATION_SEC;
    setCurrentTime(newTime);
  };

  const jumpToChapter = (startSec: number) => {
    setCurrentTime(startSec);
    setIsPlaying(true);
  };

  const handleRestart = () => {
    setCurrentTime(0);
    setIsPlaying(true);
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const currentChapter = TUTORIAL_CHAPTERS[activeChapterIndex] || TUTORIAL_CHAPTERS[0];
  const progressPercent = (currentTime / TOTAL_DURATION_SEC) * 100;

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div 
        className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-6 bg-black/60 backdrop-blur-xl overflow-y-auto"
        role="dialog"
        aria-modal="true"
        aria-labelledby="tutorial-modal-title"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 15 }}
          transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
          className="relative w-full max-w-4xl bg-white/90 dark:bg-[#0D151C]/90 backdrop-blur-2xl border border-white/60 dark:border-white/10 shadow-[0_20px_60px_0_rgba(31,38,135,0.15)] rounded-3xl flex flex-col overflow-hidden my-auto"
        >
          {/* Top Bar (Glassmorphic) */}
          <div className="px-5 sm:px-7 py-4 border-b border-slate-200/60 dark:border-slate-800/80 flex items-center justify-between gap-4 bg-white/50 dark:bg-slate-900/40">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-2xl bg-teal-500/10 dark:bg-teal-400/10 border border-teal-500/20 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0 shadow-2xs">
                <Video className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-teal-600 dark:text-teal-400 bg-teal-500/10 px-2 py-0.5 rounded-full">
                    AI-Generated Tutorial
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono hidden sm:inline">
                    1:00 Process Walkthrough
                  </span>
                </div>
                <h2 
                  id="tutorial-modal-title"
                  className="font-sans font-bold text-base sm:text-lg text-[#1A1D20] dark:text-white truncate mt-0.5"
                >
                  Novo Production | Service Process Guide
                </h2>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center transition-all cursor-pointer shadow-xs hover:scale-105 active:scale-95"
              aria-label="Close tutorial video"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Main Video Presentation Display */}
          <div className="p-4 sm:p-7 space-y-4">
            
            {/* The Video Canvas Container */}
            <div className="relative aspect-[16/9] w-full rounded-2xl overflow-hidden bg-slate-950 border border-white/20 dark:border-white/10 shadow-[0_8px_32px_0_rgba(0,0,0,0.36)] flex flex-col justify-between group select-none">
              
              {/* Dynamic Simulated AI Visual Stage Background */}
              <div className="absolute inset-0 bg-gradient-to-br from-slate-950 via-slate-900 to-[#0A181C] overflow-hidden">
                {/* Background Ambient Glows */}
                <div 
                  className={`absolute -top-20 -left-20 w-72 h-72 rounded-full blur-3xl opacity-30 transition-all duration-1000 ${
                    activeChapterIndex === 0 ? 'bg-teal-500' :
                    activeChapterIndex === 1 ? 'bg-cyan-500' :
                    activeChapterIndex === 2 ? 'bg-purple-500' : 'bg-emerald-500'
                  }`} 
                />
                <div className="absolute -bottom-20 -right-20 w-80 h-80 rounded-full blur-3xl opacity-25 bg-blue-600 transition-all duration-1000" />
                
                {/* Subtle Cinematic Grid */}
                <div 
                  className="absolute inset-0 opacity-[0.07] bg-[linear-gradient(to_right,#ffffff_1px,transparent_1px),linear-gradient(to_bottom,#ffffff_1px,transparent_1px)] bg-[size:32px_32px]" 
                />

                {/* Animated Motion Graphics Overlay Representative of Process Stage */}
                <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center z-10">
                  <motion.div
                    key={activeChapterIndex}
                    initial={{ opacity: 0, scale: 0.92, y: 10 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                    className="max-w-lg space-y-3"
                  >
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-xs font-semibold text-white shadow-sm">
                      <Sparkles className="w-3.5 h-3.5 text-teal-400" />
                      <span>{currentChapter.badge}</span>
                    </div>

                    <h3 className="text-xl sm:text-2xl md:text-3xl font-extrabold text-white tracking-tight drop-shadow-md">
                      {currentChapter.title}
                    </h3>

                    {/* Stage Simulation Visual Widget */}
                    <div className="py-2 flex items-center justify-center gap-3">
                      {activeChapterIndex === 0 && (
                        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 text-xs text-white">
                          <Film className="w-4 h-4 text-teal-400" />
                          <span>48 Storefront Services, Packs, Software &amp; Print Items</span>
                        </div>
                      )}
                      {activeChapterIndex === 1 && (
                        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 text-xs text-white font-mono">
                          <span className="text-teal-400 font-bold">OF9FP5P4 · SV9CP0H1</span>
                          <span>• Quick-Add &amp; Rule Config</span>
                        </div>
                      )}
                      {activeChapterIndex === 2 && (
                        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 text-xs text-white">
                          <Layers className="w-4 h-4 text-purple-400" />
                          <span>4K 60FPS • LUT Grading • Dynamic Foley</span>
                        </div>
                      )}
                      {activeChapterIndex === 3 && (
                        <div className="flex items-center gap-2 p-2.5 rounded-xl bg-white/10 backdrop-blur-md border border-white/15 text-xs text-white font-mono">
                          <ShieldCheck className="w-4 h-4 text-emerald-400" />
                          <span>Verified HTML Invoice &amp; Live Tracking</span>
                        </div>
                      )}
                    </div>

                    {/* Audio Waveform Simulation */}
                    {isPlaying && (
                      <div className="flex items-center justify-center gap-1 h-6 pt-1">
                        {[40, 80, 55, 95, 30, 75, 90, 60, 85, 45, 70, 90, 35, 65].map((height, i) => (
                          <motion.span
                            key={i}
                            animate={{ height: [`${height * 0.3}%`, `${height}%`, `${height * 0.4}%`] }}
                            transition={{ duration: 0.8, repeat: Infinity, delay: i * 0.06 }}
                            className="w-1 bg-teal-400/80 rounded-full"
                          />
                        ))}
                      </div>
                    )}
                  </motion.div>
                </div>
              </div>

              {/* Top Watermark & Live Time Indicator */}
              <div className="relative z-20 p-4 flex items-center justify-between text-white/80 text-xs">
                <div className="flex items-center gap-2 bg-black/40 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  <span className="font-mono text-[11px] font-medium tracking-wider">AI PRODUCTION PREVIEW</span>
                </div>
                <div className="bg-black/40 backdrop-blur-md px-2.5 py-1 rounded-full border border-white/10 font-mono text-[11px]">
                  {formatTime(currentTime)} / {formatTime(TOTAL_DURATION_SEC)}
                </div>
              </div>

              {/* Bottom Video Controls & Closed Caption Bar */}
              <div className="relative z-20 p-3 sm:p-4 bg-gradient-to-t from-black/85 via-black/50 to-transparent flex flex-col gap-2.5">
                
                {/* Closed Captions / Voiceover Subtitle Text */}
                <div className="bg-black/60 backdrop-blur-md px-3.5 py-1.5 rounded-xl border border-white/10 text-center max-w-2xl mx-auto shadow-sm">
                  <p className="text-xs sm:text-sm text-slate-100 font-medium leading-relaxed">
                    "{currentChapter.subtitle}"
                  </p>
                </div>

                {/* Scrubber Progress Bar */}
                <div 
                  onClick={handleSeek}
                  className="relative w-full h-2 bg-white/20 hover:h-2.5 rounded-full cursor-pointer transition-all overflow-hidden group/bar"
                  title="Click or drag to scrub timeline"
                >
                  <div 
                    className="h-full bg-gradient-to-r from-teal-400 to-cyan-400 rounded-full transition-[width] duration-100 relative"
                    style={{ width: `${progressPercent}%` }}
                  >
                    <div className="absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full bg-white shadow-xs opacity-0 group-hover/bar:opacity-100 transition-opacity" />
                  </div>
                </div>

                {/* Player Action Buttons Row */}
                <div className="flex items-center justify-between gap-3 text-white">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setIsPlaying(!isPlaying)}
                      className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-all cursor-pointer hover:scale-105 active:scale-95"
                      aria-label={isPlaying ? 'Pause' : 'Play'}
                    >
                      {isPlaying ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white ml-0.5" />}
                    </button>

                    <button
                      type="button"
                      onClick={handleRestart}
                      className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-all cursor-pointer"
                      title="Replay from start"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsMuted(!isMuted)}
                      className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center transition-all cursor-pointer"
                      title={isMuted ? 'Unmute' : 'Mute'}
                    >
                      {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                    </button>

                    <span className="text-[11px] font-mono text-slate-300 ml-1">
                      {formatTime(currentTime)}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* Speed Selector */}
                    <button
                      type="button"
                      onClick={() => {
                        const speeds = [1, 1.25, 1.5];
                        const nextIdx = (speeds.indexOf(playbackSpeed) + 1) % speeds.length;
                        setPlaybackSpeed(speeds[nextIdx]);
                      }}
                      className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-mono font-medium transition-colors cursor-pointer"
                      title="Playback Speed"
                    >
                      {playbackSpeed}x
                    </button>
                  </div>
                </div>

              </div>
            </div>

            {/* Chapter Jump Selector Tabs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              {TUTORIAL_CHAPTERS.map((chap, idx) => {
                const isSelected = idx === activeChapterIndex;
                return (
                  <button
                    key={chap.id}
                    type="button"
                    onClick={() => jumpToChapter(chap.startSec)}
                    className={`p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-teal-500/10 dark:bg-teal-400/10 border-teal-500/30 text-teal-700 dark:text-teal-300 shadow-xs'
                        : 'bg-white/60 dark:bg-slate-800/40 border-slate-200/60 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-mono font-semibold">
                      <span>{chap.timestamp}</span>
                      {isSelected && <span className="w-1.5 h-1.5 rounded-full bg-teal-500" />}
                    </div>
                    <p className="text-xs font-bold truncate mt-1">
                      {chap.title}
                    </p>
                  </button>
                );
              })}
            </div>

          </div>

          {/* Action Footer (Glassmorphic) */}
          <div className="px-5 sm:px-7 py-3.5 border-t border-slate-200/60 dark:border-slate-800/80 bg-white/50 dark:bg-slate-900/40 flex flex-col sm:flex-row items-center justify-between gap-3">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Need step-by-step screenshots? You can also explore the 7-Step Written Guide anytime.
            </p>

            <div className="flex items-center gap-2.5 w-full sm:w-auto justify-end">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full text-xs font-semibold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 transition-all cursor-pointer shadow-xs"
              >
                Close Video
              </button>

              <button
                type="button"
                onClick={() => {
                  onClose();
                  if (onExploreCatalog) onExploreCatalog();
                }}
                className="px-5 py-2 rounded-full text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white transition-all cursor-pointer shadow-md shadow-teal-500/20 hover:-translate-y-0.5 active:translate-y-0 flex items-center gap-1.5"
              >
                <span>Browse Products &amp; Services</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

        </motion.div>
      </div>
    </AnimatePresence>
  );
};
