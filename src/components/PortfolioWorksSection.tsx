import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  ArrowRight,
  ArrowUpRight,
  Box,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Layers,
  Play,
  SlidersHorizontal,
  Sparkles,
  X,
  Youtube,
} from 'lucide-react';
import {
  FEATURED_3D_VIDEO,
  PORTFOLIO_3D_RENDERS,
  PORTFOLIO_DESIGNS,
  PORTFOLIO_DISCIPLINES,
  PORTFOLIO_RETOUCH_PAIRS,
  PORTFOLIO_SOURCE_URL,
  PORTFOLIO_VIDEOS,
  PORTFOLIO_WORKFLOW,
  PORTFOLIO_YOUTUBE_STRATEGY,
  PortfolioImageItem,
  PortfolioRetouchItem,
  PortfolioVideoItem,
  WORK_DISCIPLINE_TABS,
  WorkDiscipline,
} from '../data/portfolioWorksData';

interface PortfolioWorksSectionProps {
  onOpenBooking: (serviceName?: string) => void;
}

type ModalState =
  | { kind: 'none' }
  | { kind: 'videos'; heading: string; eyebrow: string; items: PortfolioVideoItem[]; initialIndex?: number }
  | { kind: 'gallery'; heading: string; eyebrow: string; items: PortfolioImageItem[]; initialIndex?: number; featuredVideo?: PortfolioVideoItem }
  | { kind: 'retouch'; initialIndex?: number };

function BeforeAfterSlider({
  item,
  compact = false,
}: {
  item: PortfolioRetouchItem;
  compact?: boolean;
}) {
  const [split, setSplit] = useState(50);
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const updateFromClientX = (clientX: number) => {
    const el = trackRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const pct = ((clientX - rect.left) / Math.max(1, rect.width)) * 100;
    setSplit(Math.max(4, Math.min(96, pct)));
  };

  return (
    <div
      ref={trackRef}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        updateFromClientX(e.clientX);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        try {
          e.currentTarget.releasePointerCapture(e.pointerId);
        } catch {
          // ignore
        }
      }}
      className={`relative w-full select-none overflow-hidden bg-slate-900 touch-none cursor-ew-resize ${
        compact ? 'aspect-[16/10]' : 'max-h-[68vh] mx-auto'
      }`}
      style={compact ? undefined : { aspectRatio: String(item.aspectRatio || 1) }}
      role="slider"
      aria-label={`Before and after comparison for ${item.title}`}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(split)}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft') setSplit((v) => Math.max(4, v - 5));
        if (e.key === 'ArrowRight') setSplit((v) => Math.min(96, v + 5));
      }}
    >
      {/* After (full base layer) */}
      <img
        src={compact ? item.afterThumbSrc : item.afterSrc}
        alt={`${item.title} — after retouch`}
        className="w-full h-full object-cover pointer-events-none"
        style={{ objectPosition: item.cardObjectPosition }}
        loading="lazy"
        referrerPolicy="no-referrer"
        draggable={false}
      />

      {/* Before (clipped overlay) */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }}
      >
        <img
          src={compact ? item.beforeThumbSrc : item.beforeSrc}
          alt={`${item.title} — before retouch`}
          className="w-full h-full object-cover"
          style={{ objectPosition: item.cardObjectPosition }}
          loading="lazy"
          referrerPolicy="no-referrer"
          draggable={false}
        />
      </div>

      {/* Labels */}
      <span className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono uppercase tracking-wider text-white pointer-events-none">
        Before
      </span>
      <span className="absolute top-2.5 right-2.5 px-2 py-0.5 rounded bg-teal-600/90 text-[10px] font-mono uppercase tracking-wider text-white pointer-events-none">
        After
      </span>

      {/* Divider handle */}
      <div
        className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_10px_rgba(0,0,0,0.65)] pointer-events-none"
        style={{ left: `${split}%` }}
      >
        <div className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-7 h-7 rounded-full bg-white text-slate-900 shadow-lg flex items-center justify-center border border-slate-200">
          <ChevronLeft className="w-3 h-3 -mr-0.5" />
          <ChevronRight className="w-3 h-3 -ml-0.5" />
        </div>
      </div>
    </div>
  );
}

export const PortfolioWorksSection: React.FC<PortfolioWorksSectionProps> = ({ onOpenBooking }) => {
  const [activeTab, setActiveTab] = useState<WorkDiscipline>('All');
  const [activeDiscIdx, setActiveDiscIdx] = useState(0);
  const [modal, setModal] = useState<ModalState>({ kind: 'none' });

  // Active indices inside modals
  const [videoIdx, setVideoIdx] = useState(0);
  const [videoPlatformFilter, setVideoPlatformFilter] = useState<'All' | 'YouTube' | 'YouTube Short' | 'Instagram Reel'>('All');
  const [galleryIdx, setGalleryIdx] = useState(0);
  const [showing3dVideo, setShowing3dVideo] = useState(false);
  const [retouchIdx, setRetouchIdx] = useState(0);

  const openVideosModal = (
    heading: string,
    eyebrow: string,
    items: PortfolioVideoItem[],
    initialIndex = 0
  ) => {
    setVideoPlatformFilter('All');
    setVideoIdx(initialIndex);
    setModal({ kind: 'videos', heading, eyebrow, items, initialIndex });
  };

  const openGalleryModal = (
    heading: string,
    eyebrow: string,
    items: PortfolioImageItem[],
    initialIndex = 0,
    featuredVideo?: PortfolioVideoItem
  ) => {
    setGalleryIdx(initialIndex);
    setShowing3dVideo(false);
    setModal({ kind: 'gallery', heading, eyebrow, items, initialIndex, featuredVideo });
  };

  const openRetouchModal = (initialIndex = 0) => {
    setRetouchIdx(initialIndex);
    setModal({ kind: 'retouch', initialIndex });
  };

  // Sync active discipline preview when user picks a category tab
  const handleTabChange = (tab: WorkDiscipline) => {
    setActiveTab(tab);
    if (tab !== 'All') {
      const idx = PORTFOLIO_DISCIPLINES.findIndex((d) => d.category === tab);
      if (idx !== -1) setActiveDiscIdx(idx);
    }
  };

  // Lock body scroll & handle Escape / arrow keys while modal is open
  useEffect(() => {
    if (modal.kind === 'none') return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setModal({ kind: 'none' });
      } else if (modal.kind === 'gallery' && !showing3dVideo) {
        if (e.key === 'ArrowRight') {
          setGalleryIdx((i) => (i + 1) % modal.items.length);
        } else if (e.key === 'ArrowLeft') {
          setGalleryIdx((i) => (i - 1 + modal.items.length) % modal.items.length);
        }
      }
    };

    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKey);
    };
  }, [modal, showing3dVideo]);

  const showcaseCards = useMemo(
    () => [
      {
        id: 'card-video',
        category: 'Video Editing' as Exclude<WorkDiscipline, 'All'>,
        title: 'Video Edits & Reels',
        subtitle: '2 YouTube videos, 14 Shorts, and 8 Instagram Reels in one interactive player.',
        countLabel: `${PORTFOLIO_VIDEOS.length} Videos`,
        badge: 'Video Editing',
        icon: Film,
        accent: 'bg-rose-600/90',
        open: () => openVideosModal('Video Edits & Reels', 'Video Editing Collection', PORTFOLIO_VIDEOS),
      },
      {
        id: 'card-design',
        category: 'Graphic Design' as Exclude<WorkDiscipline, 'All'>,
        title: 'Thumbnails & Graphic Design',
        subtitle: 'Gaming thumbnails, live stream banners, posters, and channel visual concepts.',
        countLabel: `${PORTFOLIO_DESIGNS.length} Designs`,
        badge: 'Graphic Design',
        icon: ImageIcon,
        accent: 'bg-indigo-600/90',
        open: () => openGalleryModal('Thumbnails & Design Work', 'Graphic Design Gallery', PORTFOLIO_DESIGNS),
      },
      {
        id: 'card-photo',
        category: 'Photo Retouching' as Exclude<WorkDiscipline, 'All'>,
        title: 'Before / After Photo Retouch',
        subtitle: 'Drag the live slider to compare original shots with our finished colour grades.',
        countLabel: `${PORTFOLIO_RETOUCH_PAIRS.length} Comparisons`,
        badge: 'Photo Retouching',
        icon: SlidersHorizontal,
        accent: 'bg-amber-600/90',
        open: () => openRetouchModal(0),
      },
      {
        id: 'card-3d',
        category: '3D Modelling' as Exclude<WorkDiscipline, 'All'>,
        title: '3D Renders & Showcase',
        subtitle: '28 Blender renders across environments, characters, and lighting studies plus a 3D video.',
        countLabel: `${PORTFOLIO_3D_RENDERS.length} Renders + Video`,
        badge: '3D Modelling',
        icon: Box,
        accent: 'bg-teal-600/90',
        open: () =>
          openGalleryModal('3D Renders Gallery', 'Blender 3D Collection', PORTFOLIO_3D_RENDERS, 0, FEATURED_3D_VIDEO),
      },
      {
        id: 'card-youtube',
        category: 'YouTube Strategy' as Exclude<WorkDiscipline, 'All'>,
        title: 'YouTube Strategy & Videos',
        subtitle: 'Channel presentation, title/thumbnail thinking, and 3 playable YouTube examples.',
        countLabel: `${PORTFOLIO_YOUTUBE_STRATEGY.length} Videos`,
        badge: 'YouTube Strategy',
        icon: Youtube,
        accent: 'bg-pink-600/90',
        open: () =>
          openVideosModal(
            'YouTube Strategy & Videos',
            'YouTube Strategy Collection',
            PORTFOLIO_YOUTUBE_STRATEGY
          ),
      },
    ],
    []
  );

  const visibleCards =
    activeTab === 'All' ? showcaseCards : showcaseCards.filter((c) => c.category === activeTab);

  const activeDiscipline = PORTFOLIO_DISCIPLINES[activeDiscIdx] || PORTFOLIO_DISCIPLINES[0];

  const modalVideosFiltered = useMemo(() => {
    if (modal.kind !== 'videos') return [];
    if (videoPlatformFilter === 'All') return modal.items;
    return modal.items.filter((v) => v.platform === videoPlatformFilter);
  }, [modal, videoPlatformFilter]);

  const activeModalVideo = modalVideosFiltered[videoIdx] || modalVideosFiltered[0] || null;
  const activeGalleryItem =
    modal.kind === 'gallery' ? modal.items[galleryIdx] || modal.items[0] : null;
  const activeRetouchItem =
    PORTFOLIO_RETOUCH_PAIRS[retouchIdx] || PORTFOLIO_RETOUCH_PAIRS[0];

  return (
    <section
      id="works"
      className="scroll-mt-20 py-20 bg-slate-50 dark:bg-[#0B1220] border-y border-slate-200 dark:border-slate-800 transition-colors"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-8">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-teal-700 dark:text-teal-300 bg-teal-500/10 border border-teal-500/20 px-3 py-1 rounded-full mb-3">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Selected Works &amp; Working Examples</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#0F172A] dark:text-white tracking-tight leading-tight">
              What We Do &amp; Real Work
            </h2>
            <p className="text-sm sm:text-base text-slate-600 dark:text-slate-400 mt-3 leading-relaxed">
              Explore live examples from Debangsu Chakraborty&apos;s portfolio — edited videos, Shorts, Instagram Reels, custom thumbnails, before/after retouch grades, 3D Blender renders, and YouTube strategy.
            </p>
          </div>

          <a
            href={PORTFOLIO_SOURCE_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-700 text-xs font-bold text-[#0F172A] dark:text-white hover:border-teal-500 dark:hover:border-teal-400 transition-colors self-start lg:self-auto shrink-0 shadow-xs"
          >
            <span>Open Full Portfolio</span>
            <ExternalLink className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          </a>
        </div>

        {/* Discipline Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter works by discipline"
          className="flex flex-wrap items-center gap-2 mb-10"
        >
          {WORK_DISCIPLINE_TABS.map((tab) => {
            const active = activeTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleTabChange(tab)}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#0F172A] text-white dark:bg-teal-500 dark:text-slate-950 shadow-sm'
                    : 'bg-white dark:bg-[#0F172A] text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:border-teal-500/60'
                }`}
              >
                {tab}
              </button>
            );
          })}
        </div>

        {/* Works Grid */}
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -12 }}
            transition={{ duration: 0.25 }}
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
          >
            {visibleCards.map((card) => {
              const Icon = card.icon;
              return (
                <div
                  key={card.id}
                  className="group rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs hover:shadow-xl hover:border-teal-500/60 dark:hover:border-teal-400/60 transition-all flex flex-col"
                >
                  {/* Visual Preview Area */}
                  {card.id === 'card-video' && (
                    <button
                      type="button"
                      onClick={card.open}
                      className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900 cursor-pointer text-left"
                      aria-label="Open Video Edits & Reels player"
                    >
                      <img
                        src="https://img.youtube.com/vi/805-kFfgz_c/hqdefault.jpg"
                        alt="Featured YouTube Video Edit preview"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="w-12 h-12 rounded-full bg-white/95 text-slate-950 flex items-center justify-center shadow-xl group-hover:scale-110 transition-transform">
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        </span>
                      </div>
                      <span className={`absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider text-white ${card.accent}`}>
                        {card.badge}
                      </span>
                      <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white">
                        {card.countLabel}
                      </span>
                    </button>
                  )}

                  {card.id === 'card-design' && (
                    <button
                      type="button"
                      onClick={card.open}
                      className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900 grid grid-cols-2 grid-rows-2 gap-0.5 cursor-pointer"
                      aria-label="Open Graphic Design gallery"
                    >
                      {PORTFOLIO_DESIGNS.slice(0, 4).map((d) => (
                        <img
                          key={d.id}
                          src={d.thumbSrc}
                          alt={d.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                      ))}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/20 pointer-events-none" />
                      <span className={`absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider text-white ${card.accent}`}>
                        {card.badge}
                      </span>
                      <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white">
                        {card.countLabel}
                      </span>
                    </button>
                  )}

                  {card.id === 'card-photo' && (
                    <div className="relative">
                      <BeforeAfterSlider item={PORTFOLIO_RETOUCH_PAIRS[1]} compact />
                      <span className={`absolute top-9 left-3 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider text-white pointer-events-none ${card.accent}`}>
                        {card.badge}
                      </span>
                      <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white pointer-events-none">
                        Drag Slider
                      </span>
                    </div>
                  )}

                  {card.id === 'card-3d' && (
                    <button
                      type="button"
                      onClick={card.open}
                      className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900 grid grid-cols-2 grid-rows-2 gap-0.5 cursor-pointer"
                      aria-label="Open 3D Renders gallery"
                    >
                      {[PORTFOLIO_3D_RENDERS[0], PORTFOLIO_3D_RENDERS[6], PORTFOLIO_3D_RENDERS[14], PORTFOLIO_3D_RENDERS[21]].map((r) => (
                        <img
                          key={r.id}
                          src={r.thumbSrc}
                          alt={r.title}
                          className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          loading="lazy"
                          referrerPolicy="no-referrer"
                        />
                      ))}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-black/20 pointer-events-none" />
                      <span className={`absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider text-white ${card.accent}`}>
                        {card.badge}
                      </span>
                      <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white">
                        {card.countLabel}
                      </span>
                    </button>
                  )}

                  {card.id === 'card-youtube' && (
                    <button
                      type="button"
                      onClick={card.open}
                      className="relative aspect-[16/10] w-full overflow-hidden bg-slate-900 cursor-pointer text-left"
                      aria-label="Open YouTube Strategy videos"
                    >
                      <img
                        src={`https://img.youtube.com/vi/${PORTFOLIO_YOUTUBE_STRATEGY[0].youtubeId}/hqdefault.jpg`}
                        alt="YouTube Strategy video preview"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                        loading="lazy"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
                      <div className="absolute inset-0 flex items-center justify-center">
                        <span className="w-12 h-12 rounded-full bg-white/95 text-slate-950 flex items-center justify-center shadow-xl group-hover:scale-110 transition-transform">
                          <Play className="w-5 h-5 fill-current ml-0.5" />
                        </span>
                      </div>
                      <span className={`absolute top-3 left-3 px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider text-white ${card.accent}`}>
                        {card.badge}
                      </span>
                      <span className="absolute bottom-3 right-3 px-2 py-0.5 rounded bg-black/70 text-[10px] font-mono text-white">
                        {card.countLabel}
                      </span>
                    </button>
                  )}

                  {/* Card Body */}
                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs font-mono text-teal-600 dark:text-teal-400 mb-1.5">
                        <Icon className="w-3.5 h-3.5" />
                        <span>{card.countLabel}</span>
                      </div>
                      <h3 className="font-display text-lg font-bold text-[#0F172A] dark:text-white leading-snug">
                        {card.title}
                      </h3>
                      <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 mt-1.5 leading-relaxed">
                        {card.subtitle}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={card.open}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-[#0F172A] dark:bg-teal-600 hover:bg-teal-700 dark:hover:bg-teal-500 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <span>Explore Examples</span>
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenBooking(card.title)}
                        className="py-2.5 px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-teal-500 text-xs font-bold transition-colors cursor-pointer"
                      >
                        Book
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </motion.div>
        </AnimatePresence>

        {/* How We Do Things / Disciplines & Creative Workflow */}
        <div className="mt-14 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Left: 5 Disciplines Selector */}
            <div className="lg:col-span-5 space-y-2">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.16em] text-amber-600 dark:text-amber-400 mb-1">
                <Layers className="w-3.5 h-3.5" />
                <span>How We Do Things</span>
              </div>
              <h3 className="font-display text-2xl font-bold text-[#0F172A] dark:text-white">
                What We Take Ownership Of
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 pb-3">
                From raw footage to final thumbnail, select any discipline to see our scope and tools.
              </p>

              <div className="space-y-1.5">
                {PORTFOLIO_DISCIPLINES.map((disc, idx) => {
                  const selected = idx === activeDiscIdx;
                  return (
                    <button
                      key={disc.id}
                      type="button"
                      onClick={() => setActiveDiscIdx(idx)}
                      className={`w-full text-left px-4 py-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                        selected
                          ? 'bg-slate-900 text-white dark:bg-teal-500/15 dark:border-teal-500/50 border-slate-900'
                          : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div>
                        <div className="text-xs sm:text-sm font-bold">{disc.name}</div>
                        <div className={`text-[11px] ${selected ? 'text-slate-300 dark:text-teal-300' : 'text-slate-500'}`}>
                          {disc.sub}
                        </div>
                      </div>
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: disc.accent }}
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right: Active Discipline Detail + Workflow Concept */}
            <div className="lg:col-span-7 space-y-6">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className="text-[10px] font-mono font-bold uppercase tracking-widest px-2.5 py-1 rounded text-white"
                    style={{ backgroundColor: activeDiscipline.accent }}
                  >
                    {activeDiscipline.tag}
                  </span>
                  <span className="text-xs font-mono text-slate-500">{activeDiscipline.category}</span>
                </div>
                <h4 className="font-display text-xl sm:text-2xl font-bold text-[#0F172A] dark:text-white">
                  {activeDiscipline.title}
                </h4>
                <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeDiscipline.body}
                </p>
                <div className="flex flex-wrap gap-2 pt-1">
                  {activeDiscipline.covers.map((item) => (
                    <span
                      key={item}
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-teal-500/25 bg-teal-500/5 p-5 sm:p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                    {PORTFOLIO_WORKFLOW.stageHeading}
                  </span>
                  <span className="text-[11px] text-slate-500">{PORTFOLIO_WORKFLOW.subtitle}</span>
                </div>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {PORTFOLIO_WORKFLOW.paragraph}
                </p>
                <blockquote className="border-l-2 border-amber-500 pl-3 text-xs italic text-slate-600 dark:text-slate-400">
                  &ldquo;{PORTFOLIO_WORKFLOW.quote}&rdquo;
                </blockquote>
                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onOpenBooking(activeDiscipline.name)}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer transition-colors"
                  >
                    <span>Start a {activeDiscipline.category} Project</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const match = showcaseCards.find((c) => c.category === activeDiscipline.category);
                      if (match) match.open();
                    }}
                    className="text-xs font-bold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    View {activeDiscipline.category} examples
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* LIGHTBOX MODALS */}
      {modal.kind !== 'none' && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-6"
          onClick={() => setModal({ kind: 'none' })}
        >
          <div
            className="w-full max-w-6xl max-h-[92vh] rounded-2xl bg-[#0F172A] text-white border border-slate-700 shadow-2xl flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-4 shrink-0">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-teal-400">
                  {modal.kind === 'retouch' ? 'Before / After Comparison' : modal.eyebrow}
                </div>
                <h3 className="text-base sm:text-lg font-bold">
                  {modal.kind === 'retouch' ? activeRetouchItem.title : modal.heading}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setModal({ kind: 'none' })}
                className="p-2 rounded-lg hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
                aria-label="Close gallery viewer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* VIDEOS COLLECTION MODAL */}
            {modal.kind === 'videos' && (
              <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 min-h-0">
                <div className="lg:col-span-8 p-4 sm:p-5 flex flex-col gap-3">
                  <div className="relative w-full aspect-video rounded-xl overflow-hidden bg-black border border-slate-800">
                    {activeModalVideo?.youtubeId ? (
                      <iframe
                        key={activeModalVideo.youtubeId}
                        src={`https://www.youtube-nocookie.com/embed/${activeModalVideo.youtubeId}?rel=0`}
                        title={activeModalVideo.title}
                        className="w-full h-full border-0"
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                      />
                    ) : activeModalVideo?.instagramCode ? (
                      <iframe
                        key={activeModalVideo.instagramCode}
                        src={`https://www.instagram.com/reel/${activeModalVideo.instagramCode}/embed/`}
                        title={activeModalVideo.title}
                        className="w-full h-full border-0 bg-white"
                        allowFullScreen
                      />
                    ) : null}
                  </div>
                  {activeModalVideo && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-bold text-white">{activeModalVideo.title}</span>
                        <span className="ml-2 text-slate-400 font-mono">{activeModalVideo.platform}</span>
                      </div>
                      <a
                        href={activeModalVideo.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-teal-400 hover:text-teal-300 font-bold"
                      >
                        <span>Open on {activeModalVideo.platform.includes('Instagram') ? 'Instagram' : 'YouTube'}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  )}
                </div>

                <div className="lg:col-span-4 border-t lg:border-t-0 lg:border-l border-slate-800 p-4 flex flex-col gap-3 max-h-[45vh] lg:max-h-full overflow-y-auto">
                  {modal.items.some((v) => v.platform !== 'YouTube') && (
                    <div className="flex flex-wrap gap-1.5">
                      {(['All', 'YouTube', 'YouTube Short', 'Instagram Reel'] as const).map((pf) => (
                        <button
                          key={pf}
                          type="button"
                          onClick={() => {
                            setVideoPlatformFilter(pf);
                            setVideoIdx(0);
                          }}
                          className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                            videoPlatformFilter === pf
                              ? 'bg-teal-500 text-slate-950'
                              : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                          }`}
                        >
                          {pf === 'YouTube Short' ? 'Shorts' : pf === 'Instagram Reel' ? 'Reels' : pf}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="space-y-2">
                    {modalVideosFiltered.map((v, idx) => {
                      const active = activeModalVideo?.id === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => setVideoIdx(idx)}
                          className={`w-full flex items-center gap-3 p-2 rounded-xl border text-left transition-colors cursor-pointer ${
                            active
                              ? 'bg-teal-500/15 border-teal-500/60'
                              : 'bg-slate-900/60 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div className="w-16 h-10 rounded-lg overflow-hidden bg-black shrink-0 flex items-center justify-center">
                            {v.youtubeId ? (
                              <img
                                src={`https://img.youtube.com/vi/${v.youtubeId}/hqdefault.jpg`}
                                alt={v.title}
                                className="w-full h-full object-cover"
                                loading="lazy"
                              />
                            ) : (
                              <Film className="w-4 h-4 text-pink-400" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="text-xs font-bold truncate">{v.title}</div>
                            <div className="text-[10px] font-mono text-slate-400">{v.platform}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {/* GALLERY / 3D CAROUSEL MODAL */}
            {modal.kind === 'gallery' && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                {modal.featuredVideo && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowing3dVideo(false)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        !showing3dVideo ? 'bg-teal-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      Renders ({modal.items.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowing3dVideo(true)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        showing3dVideo ? 'bg-teal-500 text-slate-950' : 'bg-slate-800 text-slate-300'
                      }`}
                    >
                      <Play className="w-3 h-3 fill-current" />
                      {modal.featuredVideo.title}
                    </button>
                  </div>
                )}

                {showing3dVideo && modal.featuredVideo?.youtubeId ? (
                  <div className="w-full aspect-video rounded-xl overflow-hidden bg-black border border-slate-800">
                    <iframe
                      src={`https://www.youtube-nocookie.com/embed/${modal.featuredVideo.youtubeId}?rel=0`}
                      title={modal.featuredVideo.title}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                ) : activeGalleryItem ? (
                  <>
                    <div className="relative bg-black rounded-xl border border-slate-800 flex items-center justify-center min-h-[300px] sm:min-h-[420px] max-h-[60vh] overflow-hidden">
                      <img
                        src={activeGalleryItem.fullSrc}
                        alt={activeGalleryItem.title}
                        className="max-h-[60vh] w-auto object-contain"
                        referrerPolicy="no-referrer"
                      />
                      <button
                        type="button"
                        onClick={() => setGalleryIdx((i) => (i - 1 + modal.items.length) % modal.items.length)}
                        className="absolute left-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/70 hover:bg-teal-600 text-white cursor-pointer"
                        aria-label="Previous image"
                      >
                        <ChevronLeft className="w-5 h-5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setGalleryIdx((i) => (i + 1) % modal.items.length)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-black/70 hover:bg-teal-600 text-white cursor-pointer"
                        aria-label="Next image"
                      >
                        <ChevronRight className="w-5 h-5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-bold text-white">{activeGalleryItem.title}</span>
                        <span className="ml-2 px-2 py-0.5 rounded bg-slate-800 font-mono text-[10px] text-teal-300">
                          {activeGalleryItem.series}
                        </span>
                      </div>
                      <span className="font-mono text-slate-400">
                        {galleryIdx + 1} / {modal.items.length}
                      </span>
                    </div>

                    <div className="flex gap-2 overflow-x-auto pb-2">
                      {modal.items.map((img, idx) => (
                        <button
                          key={img.id}
                          type="button"
                          onClick={() => setGalleryIdx(idx)}
                          className={`w-20 h-14 rounded-lg overflow-hidden shrink-0 border-2 cursor-pointer transition-all ${
                            idx === galleryIdx ? 'border-teal-400 opacity-100' : 'border-transparent opacity-55 hover:opacity-90'
                          }`}
                          aria-label={`View ${img.title}`}
                        >
                          <img
                            src={img.thumbSrc}
                            alt=""
                            className="w-full h-full object-cover"
                            loading="lazy"
                            referrerPolicy="no-referrer"
                          />
                        </button>
                      ))}
                    </div>
                  </>
                ) : null}
              </div>
            )}

            {/* BEFORE / AFTER RETOUCH MODAL */}
            {modal.kind === 'retouch' && (
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap gap-2">
                  {PORTFOLIO_RETOUCH_PAIRS.map((pair, idx) => (
                    <button
                      key={pair.id}
                      type="button"
                      onClick={() => setRetouchIdx(idx)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        idx === retouchIdx ? 'bg-amber-500 text-slate-950' : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                      }`}
                    >
                      {pair.shortLabel} · {pair.category}
                    </button>
                  ))}
                </div>

                <div className="rounded-xl overflow-hidden border border-slate-800 bg-black p-2">
                  <BeforeAfterSlider item={activeRetouchItem} />
                </div>

                <p className="text-xs sm:text-sm text-slate-300 max-w-3xl leading-relaxed">
                  {activeRetouchItem.description}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
};
