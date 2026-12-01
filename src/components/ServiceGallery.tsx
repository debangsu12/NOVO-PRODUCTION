import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Sparkles, 
  Play, 
  Pause, 
  Maximize2, 
  X, 
  CheckCircle2, 
  Layers, 
  Activity, 
  Eye, 
  Film, 
  Camera, 
  Heart,
  TrendingUp,
  Sliders
} from 'lucide-react';

// Imported high-fidelity generated images
import datingHookImg from '../assets/images/dating_hook_matrix_1792792021865.jpg';
import datingConceptImg from '../assets/images/dating_content_concept_1790259081141.jpg';
import photoSplitImg from '../assets/images/photo_retouch_split_1792792034598.jpg';
import photoShowcaseImg from '../assets/images/photo_retouching_showcase_1790259099400.jpg';
import gamingMontageImg from '../assets/images/gaming_montage_hud_1792792049035.jpg';
import gamingVideoImg from '../assets/images/gaming_video_editing_1790259115379.jpg';

export interface GalleryItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  type: 'image' | 'video_clip';
  imageSrc: string;
  metrics?: { label: string; value: string }[];
  description: string;
  tags: string[];
}

export const SERVICE_GALLERIES: Record<string, GalleryItem[]> = {
  // 1. Content Suggestion (Dating Focus)
  'content-suggestion': [
    {
      id: 'cs-item-1',
      title: 'Viral Hook Matrix & Retention Curve',
      subtitle: 'Psychological Hook Formula & 3-Second Retention Blueprint',
      badge: 'Hook Matrix',
      type: 'image',
      imageSrc: datingHookImg,
      metrics: [
        { label: 'Hook Peak', value: '92%' },
        { label: 'Avg Watch Time', value: '38s' },
        { label: 'Comment Boost', value: '+140%' }
      ],
      description: 'Tested narrative pacing angles with curiosity gaps and interactive script storyboard framing for viral reels.',
      tags: ['Dating Hooks', 'Analytics', 'Storyboards']
    },
    {
      id: 'cs-item-2',
      title: 'Dating Creator Storyboard Blueprint',
      subtitle: 'Shot-By-Shot Framing & Director Callouts',
      badge: 'Storyboard',
      type: 'image',
      imageSrc: datingConceptImg,
      metrics: [
        { label: 'Completion Rate', value: '68%' },
        { label: 'Share Index', value: '89k+' }
      ],
      description: 'Complete visual script breakdown detailing close-up facial emotion timing, viral sound-pairings, and conversational pacing.',
      tags: ['Visual Direction', 'Reels Framework', 'Engagement']
    },
    {
      id: 'cs-item-3',
      title: '30-Day Viral Content Calendar',
      subtitle: 'Algorithm Retention Matrix & Trend Scheduling',
      badge: '30-Day Roadmap',
      type: 'video_clip',
      imageSrc: datingHookImg,
      metrics: [
        { label: 'Target Output', value: '30 Posts' },
        { label: 'Organic Reach', value: '3.1M+' }
      ],
      description: 'Structured publishing schedule synchronizing dating advice trends, curiosity hooks, and audience conversion funnels.',
      tags: ['Content Calendar', 'Notion Ops', 'Creator Growth']
    }
  ],

  // 2. Photo Editing & Retouching
  'photo-editing': [
    {
      id: 'pe-item-1',
      title: 'High-End Editorial Split Retouch',
      subtitle: 'Frequency Separation & Natural Dermal Texture Preservation',
      badge: 'Before / After',
      type: 'image',
      imageSrc: photoSplitImg,
      metrics: [
        { label: 'Export Standard', value: '300 DPI' },
        { label: 'Texture Loss', value: '0.0%' },
        { label: 'Color Depth', value: '16-Bit' }
      ],
      description: 'Side-by-side demonstration of natural skin texture preservation, microscopic blemish removal, and luxury studio rim lighting.',
      tags: ['Frequency Separation', 'Editorial', 'Skin Texture']
    },
    {
      id: 'pe-item-2',
      title: 'Cinematic Color Grading & Tone Curves',
      subtitle: 'Custom LUT Harmonization & Dynamic Lighting Contrast',
      badge: 'Color Grade',
      type: 'image',
      imageSrc: photoShowcaseImg,
      metrics: [
        { label: 'Color Space', value: 'DCI-P3' },
        { label: 'Passes', value: 'Multi-Layer' }
      ],
      description: 'Atmospheric color curves balancing shadow warmth, teal-orange tones, and publication-ready depth.',
      tags: ['Color Harmony', 'Mood Lighting', 'Master Output']
    },
    {
      id: 'pe-item-3',
      title: 'Billboard & Print Commercial Master',
      subtitle: 'Ultra-Sharp 6000x4000+ RAW Polish',
      badge: 'Print Ready',
      type: 'video_clip',
      imageSrc: photoSplitImg,
      metrics: [
        { label: 'Print Standard', value: 'CMYK / TIFF' },
        { label: 'Max Zoom', value: '400%' }
      ],
      description: 'Precision retouching for high-fashion billboards, e-commerce lookbooks, and luxury magazine spreads.',
      tags: ['Billboard Tier', 'Commercial', 'Layered PSD']
    }
  ],

  // 3. Gaming Video Editing
  'gaming-video': [
    {
      id: 'gv-item-1',
      title: '4K Esports Montage & Optical Flow',
      subtitle: 'Beat-Synced Speed Ramps, 3D HUD Tracking & Kill Effects',
      badge: 'Speed Ramp 4K',
      type: 'image',
      imageSrc: gamingMontageImg,
      metrics: [
        { label: 'FPS Rate', value: '60 FPS' },
        { label: 'Resolution', value: '4K Ultra HD' },
        { label: 'Bitrate', value: '80 Mbps' }
      ],
      description: 'High-octane multi-layer Premiere Pro timeline displaying optical flow velocity curves, neon chromatic aberrations, and weapon SFX.',
      tags: ['Esports Montage', 'Speed Ramps', 'HUD Motion']
    },
    {
      id: 'gv-item-2',
      title: 'Cinematic Gaming Action & Neon SFX',
      subtitle: 'Sound-Punched Bass Drops & Spatial Game Audio',
      badge: 'Foley SFX',
      type: 'image',
      imageSrc: gamingVideoImg,
      metrics: [
        { label: 'Audio Tracks', value: '12 Stems' },
        { label: 'Loudness', value: '-14 LUFS' }
      ],
      description: 'Cinema-grade multi-track Foley sound design, custom sniper impact drops, and immersive soundscapes.',
      tags: ['Spatial Audio', 'Kill Sync', 'Sound Design']
    },
    {
      id: 'gv-item-3',
      title: 'Kinetic Pop-In Subtitles & 3D Thumbnail',
      subtitle: 'High-CTR MrBeast Style Typography & 3D Game Render',
      badge: 'High-CTR Pack',
      type: 'video_clip',
      imageSrc: gamingMontageImg,
      metrics: [
        { label: 'Estimated CTR', value: '14.2%' },
        { label: 'Retention Lift', value: '+45%' }
      ],
      description: 'Bespoke animated kinetic subtitles paired with high click-through-rate 3D custom thumbnail renders.',
      tags: ['Kinetic Text', 'CTR Thumbnail', 'Viral Retention']
    }
  ]
};

// Aliases for matching different identifiers
SERVICE_GALLERIES['gaming-video-editing'] = SERVICE_GALLERIES['gaming-video'];
SERVICE_GALLERIES['SV5CV4E5'] = SERVICE_GALLERIES['gaming-video'];

SERVICE_GALLERIES['photo-editing-retouching'] = SERVICE_GALLERIES['photo-editing'];
SERVICE_GALLERIES['SV9CP0H1'] = SERVICE_GALLERIES['photo-editing'];

SERVICE_GALLERIES['content-suggestion-dating'] = SERVICE_GALLERIES['content-suggestion'];
SERVICE_GALLERIES['SV2CC4S6'] = SERVICE_GALLERIES['content-suggestion'];

interface ServiceGalleryProps {
  serviceId: string;
  serviceTitle?: string;
  onSelectBooking?: (title?: string) => void;
}

export const ServiceGallery: React.FC<ServiceGalleryProps> = ({
  serviceId,
  serviceTitle,
  onSelectBooking,
}) => {
  const normKey = (serviceId || '').toLowerCase().replace(/_/g, '-');
  const items = SERVICE_GALLERIES[normKey] || SERVICE_GALLERIES['gaming-video'];
  
  const [activeModalItem, setActiveModalItem] = useState<GalleryItem | null>(null);
  const [playingClipId, setPlayingClipId] = useState<string | null>(null);

  const toggleClipPlay = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setPlayingClipId(prev => prev === id ? null : id);
  };

  return (
    <div className="mt-4 pt-4 border-t-2 border-black/10 dark:border-white/10">
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className="p-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-500/20 shadow-xs">
            <Sparkles className="w-3.5 h-3.5" />
          </span>
          <div>
            <h5 className="text-xs sm:text-sm font-bold uppercase tracking-wider text-[#1A1D20] dark:text-white flex items-center gap-1.5 font-sans">
              <span>Representative Media Gallery</span>
              <span className="text-[10px] px-2 py-0.5 bg-blue-500/10 text-blue-600 dark:text-blue-400 font-semibold rounded-full">
                3 Showcase Samples
              </span>
            </h5>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              High-resolution client deliverables &amp; visual execution benchmarks
            </p>
          </div>
        </div>
      </div>

      {/* Responsive Gallery Grid: 1 col on mobile, 3 cols on desktop */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {items.map((item, index) => {
          const isPlaying = playingClipId === item.id;

          return (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.08, duration: 0.25 }}
              onClick={() => setActiveModalItem(item)}
              className="group relative rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-white/5 backdrop-blur-[14px] shadow-[0_10px_30px_rgba(0,0,0,0.04)] overflow-hidden cursor-pointer hover:-translate-y-1 hover:shadow-[0_15px_35px_rgba(0,0,0,0.08)] transition-all duration-300 flex flex-col justify-between"
            >
              {/* Media Thumbnail Container */}
              <div className="relative aspect-16/9 w-full bg-slate-900 overflow-hidden">
                <img
                  src={item.imageSrc}
                  alt={item.title}
                  className={`w-full h-full object-cover transition-transform duration-500 group-hover:scale-105 ${
                    isPlaying ? 'brightness-110 saturate-125' : ''
                  }`}
                  loading="lazy"
                  decoding="async"
                />

                {/* Simulated dynamic scanline effect when playing */}
                {isPlaying && (
                  <div className="absolute inset-0 bg-gradient-to-b from-transparent via-blue-400/20 to-transparent pointer-events-none animate-pulse" />
                )}

                {/* Top Badge Overlay */}
                <div className="absolute top-2 left-2 z-10 flex items-center gap-1">
                  <span className="text-[9px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full bg-black/60 text-white backdrop-blur-md border border-white/20">
                    {item.badge}
                  </span>
                </div>

                {/* Top Right Action Overlay (Enlarge / Play) */}
                <div className="absolute top-2 right-2 z-10 flex items-center gap-1">
                  {item.type === 'video_clip' && (
                    <button
                      type="button"
                      onClick={(e) => toggleClipPlay(item.id, e)}
                      className={`p-1.5 rounded-full border border-white/40 shadow-xs transition-transform active:scale-90 cursor-pointer ${
                        isPlaying 
                          ? 'bg-rose-500 text-white' 
                          : 'bg-blue-600 text-white hover:scale-105'
                      }`}
                      title={isPlaying ? "Pause Preview" : "Play Timeline Animation"}
                    >
                      {isPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-white" />}
                    </button>
                  )}
                  <span className="p-1.5 rounded-full bg-white/80 dark:bg-black/60 text-slate-700 dark:text-white border border-white/40 shadow-xs opacity-0 group-hover:opacity-100 transition-opacity">
                    <Maximize2 className="w-3 h-3" />
                  </span>
                </div>

                {/* Hover Quick Prompt Overlay */}
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex items-end p-2.5">
                  <span className="text-[10px] text-white font-mono font-bold flex items-center gap-1">
                    <Eye className="w-3 h-3 text-blue-400" />
                    Click to enlarge preview
                  </span>
                </div>
              </div>

              {/* Card Meta Body */}
              <div className="p-3 flex-1 flex flex-col justify-between">
                <div>
                  <h6 className="font-extrabold text-xs text-black dark:text-white group-hover:text-[#0D9488] dark:group-hover:text-[#2DD4BF] transition-colors leading-tight line-clamp-1">
                    {item.title}
                  </h6>
                  <p className="text-[11px] text-stone-600 dark:text-slate-400 mt-1 line-clamp-2 leading-relaxed">
                    {item.subtitle}
                  </p>
                </div>

                {/* Metric Badges */}
                {item.metrics && item.metrics.length > 0 && (
                  <div className="mt-2.5 pt-2 border-t border-black/10 dark:border-slate-800 grid grid-cols-2 sm:grid-cols-3 gap-1">
                    {item.metrics.map((m, mIdx) => (
                      <div key={mIdx} className="bg-stone-100 dark:bg-slate-800/80 rounded px-1.5 py-1 text-center">
                        <span className="block text-[8px] uppercase tracking-wider text-stone-500 dark:text-slate-400">
                          {m.label}
                        </span>
                        <span className="block text-[10px] font-black text-black dark:text-white font-mono">
                          {m.value}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Lightbox Modal for Enlarge View */}
      <AnimatePresence>
        {activeModalItem && (
          <div 
            className="fixed inset-0 z-50 overflow-y-auto bg-black/80 backdrop-blur-md flex items-center justify-center p-4 sm:p-6"
            onClick={() => setActiveModalItem(null)}
          >
            <motion.div
              initial={{ scale: 0.95, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.95, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-3xl w-full bg-white/95 dark:bg-[#0D151C]/95 border border-white/60 dark:border-white/10 shadow-[0_20px_60px_rgba(0,0,0,0.12)] rounded-3xl overflow-hidden text-left backdrop-blur-[14px]"
            >
              {/* Header Bar */}
              <div className="p-5 bg-slate-50/80 dark:bg-slate-900/60 border-b border-slate-200/60 dark:border-white/10 flex items-center justify-between text-[#1A1D20] dark:text-white">
                <div className="flex items-center gap-2.5">
                  <span className="px-2.5 py-0.5 bg-blue-50 dark:bg-blue-950/40 text-blue-600 dark:text-blue-400 border border-blue-500/20 text-[10px] font-bold uppercase tracking-wider rounded-full">
                    {activeModalItem.badge}
                  </span>
                  <h4 className="font-bold text-sm sm:text-base tracking-tight font-sans text-[#1A1D20] dark:text-white">
                    {activeModalItem.title}
                  </h4>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveModalItem(null)}
                  className="w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center transition-colors cursor-pointer"
                  aria-label="Close Preview"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Image View */}
              <div className="relative aspect-16/9 w-full bg-slate-950 overflow-hidden">
                <img
                  src={activeModalItem.imageSrc}
                  alt={activeModalItem.title}
                  className="w-full h-full object-contain"
                />
              </div>

              {/* Modal Details & Specs */}
              <div className="p-6 space-y-4">
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed font-medium">
                  {activeModalItem.description}
                </p>

                {/* Metrics Row */}
                {activeModalItem.metrics && (
                  <div className="grid grid-cols-3 gap-2 p-3.5 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200/60 dark:border-slate-700/60">
                    {activeModalItem.metrics.map((m, idx) => (
                      <div key={idx} className="text-center">
                        <span className="text-[10px] uppercase font-semibold text-slate-500 dark:text-slate-400 block">
                          {m.label}
                        </span>
                        <span className="text-sm font-bold text-[#1A1D20] dark:text-white font-mono block">
                          {m.value}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {/* Tag Pills & Booking Trigger */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/60 dark:border-slate-800">
                  <div className="flex flex-wrap gap-1.5">
                    {activeModalItem.tags.map((tag, tIdx) => (
                      <span key={tIdx} className="text-[10px] font-medium px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60">
                        #{tag}
                      </span>
                    ))}
                  </div>

                  {onSelectBooking && (
                    <button
                      type="button"
                      onClick={() => {
                        setActiveModalItem(null);
                        onSelectBooking(serviceTitle || activeModalItem.title);
                      }}
                      className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-all shadow-xs hover:-translate-y-0.5 cursor-pointer"
                    >
                      <span>Inquire About This Service</span>
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
