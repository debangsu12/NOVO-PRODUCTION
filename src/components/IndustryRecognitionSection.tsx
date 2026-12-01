import React, { useState } from 'react';
import { motion } from 'framer-motion';
import { ArrowUpRight, CheckCircle2, Layers } from 'lucide-react';

type FormatFilter = 'all' | 'longform' | 'shortform' | 'editorial';

interface PlatformMention {
  id: string;
  name: string;
  filter: Exclude<FormatFilter, 'all'>;
  channelType: string;
  mediaFormat: string;
  featuredWork: string;
  mentionHeadline: string;
  mentionSummary: string;
  deliverables: string[];
  recommendedScope: string;
  accentHex: string;
  logo: React.ReactNode;
}

const PLATFORMS: PlatformMention[] = [
  {
    id: 'youtube',
    name: 'YouTube',
    filter: 'longform',
    channelType: 'Creator Channels & Studio Documentaries',
    mediaFormat: '4K Widescreen · 16:9 Retention Cuts',
    featuredWork: 'Technical breakdowns, gaming essays, and founder documentaries',
    mentionHeadline: 'Featured Across High-Retention Creator & Tech Channels',
    mentionSummary:
      'Long-form video edits structured around strong opening hooks, tight pacing, layered sound design, and crisp motion callouts for educational, gaming, and brand channels.',
    deliverables: [
      'Structured cold opens & chapter pacing',
      'Custom callout graphics & timeline cleanup',
      'Balanced dialogue, SFX & background music mix',
    ],
    recommendedScope: 'Technical Video Editing · Gaming Video Editing',
    accentHex: '#EF4444',
    logo: (
      <svg viewBox="0 0 28 20" className="w-7 h-5 shrink-0" aria-hidden="true">
        <rect width="28" height="20" rx="5" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="1.5" />
        <path d="M11.5 6.4L18.2 10L11.5 13.6V6.4Z" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'twitch',
    name: 'Twitch',
    filter: 'longform',
    channelType: 'Live Streamers & Esports Broadcasts',
    mediaFormat: 'VOD Highlights · Montage Reels',
    featuredWork: 'Stream highlight compilations and tournament recap packages',
    mentionHeadline: 'Stream Broadcasts Cut Into Replay-Ready Highlights',
    mentionSummary:
      'Multi-hour live VODs distilled into tight gameplay highlights with dynamic facecam framing, reactive audio sync, and clean broadcast transitions.',
    deliverables: [
      'VOD review & high-energy moment selection',
      'Synced sound effects & gameplay pacing',
      'Broadcast-ready export presets',
    ],
    recommendedScope: 'Gaming Video Editing · Motion Graphics',
    accentHex: '#8B5CF6',
    logo: (
      <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
        <path
          d="M4 3H21V14L16.5 18.5H12.5L9.5 21.5V18.5H4V3Z"
          fill="currentColor"
          fillOpacity="0.12"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <line x1="11" y1="7.5" x2="11" y2="12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <line x1="15.5" y1="7.5" x2="15.5" y2="12.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'instagram',
    name: 'Instagram Reels',
    filter: 'shortform',
    channelType: 'Visual Creators, Lifestyle & Brand Feeds',
    mediaFormat: 'Vertical 9:16 · Curated Stills',
    featuredWork: 'Short-form creator reels alongside colour-graded portrait carousels',
    mentionHeadline: 'Vertical Reels & Portrait Photography Built for Discovery',
    mentionSummary:
      'Combined short-form video post-production and natural skin-preserving photo retouching designed to keep visual feeds cohesive across reels and carousels.',
    deliverables: [
      'Clean 9:16 reframing & kinetic subtitles',
      'Natural colour & exposure retouching',
      'Consistent feed visual grading',
    ],
    recommendedScope: 'Short-Form Video · Photo Editing',
    accentHex: '#EC4899',
    logo: (
      <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
        <rect
          x="3.5"
          y="3.5"
          width="17"
          height="17"
          rx="5"
          fill="currentColor"
          fillOpacity="0.1"
          stroke="currentColor"
          strokeWidth="1.6"
        />
        <circle cx="12" cy="12" r="3.8" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="17.2" cy="6.8" r="1.1" fill="currentColor" />
      </svg>
    ),
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    filter: 'shortform',
    channelType: 'Fast-Paced Creator & Product Clips',
    mediaFormat: 'Vertical 9:16 · Hook-First Edits',
    featuredWork: 'Snappy reaction clips, product showcases, and vertical stream cuts',
    mentionHeadline: 'Fast-Cut Vertical Stories Engineered for Completion',
    mentionSummary:
      'Punchy vertical edits featuring tight dead-air removal, rhythm-matched transitions, and legible on-screen typography for mobile-first viewing.',
    deliverables: [
      'First-frame visual hook & dead-air trim',
      'Synchronized captions & motion emphasis',
      'Widescreen-to-vertical subject tracking',
    ],
    recommendedScope: 'Short-Form Clips · Dynamic Motion',
    accentHex: '#0D9488',
    logo: (
      <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
        <path
          d="M14.5 4V14.2C14.5 16.4 12.7 18.2 10.5 18.2C8.3 18.2 6.5 16.4 6.5 14.2C6.5 12 8.3 10.2 10.5 10.2C10.9 10.2 11.3 10.3 11.7 10.4V13.4C11.3 13.2 10.9 13.1 10.5 13.1C9.8 13.1 9.2 13.6 9.2 14.3C9.2 15 9.8 15.6 10.5 15.6C11.3 15.6 11.9 15 11.9 14.2V4H14.5Z"
          fill="currentColor"
        />
        <path
          d="M14.5 4C15 6.2 16.7 7.8 18.8 8.1V10.7C17 10.6 15.5 9.8 14.5 8.7"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      </svg>
    ),
  },
  {
    id: 'spotify',
    name: 'Spotify Video',
    filter: 'longform',
    channelType: 'Video Podcasts & Creator Talk Shows',
    mediaFormat: 'Multi-Cam Cut · Mastered Audio',
    featuredWork: 'Multi-angle creator interviews and audio-cleaned podcast episodes',
    mentionHeadline: 'Multi-Camera Video Podcasts With Clean Studio Audio',
    mentionSummary:
      'Seamless speaker-switched podcast video combined with vocal levelling, noise reduction, and intro/outro stingers ready for cross-platform syndication.',
    deliverables: [
      'Speaker-focused multi-cam switching',
      'Broadcast loudness & voice clarity cleanup',
      'Cut-down clip exports for social teasers',
    ],
    recommendedScope: 'Podcast Video Editing · Audio Cleanup',
    accentHex: '#10B981',
    logo: (
      <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
        <circle cx="12" cy="12" r="9" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.6" />
        <path d="M7.8 9.6C10.8 8.8 14.2 9.1 16.8 10.5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M8.6 12.6C11.1 12 13.9 12.2 15.9 13.4" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        <path d="M9.4 15.4C11.3 15 13.4 15.2 14.9 16.1" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'behance',
    name: 'Behance',
    filter: 'editorial',
    channelType: 'Commercial Portfolios & Retouching Showcases',
    mediaFormat: 'High-Res Stills · Brand Identity',
    featuredWork: 'Before-and-after editorial retouching and visual identity suites',
    mentionHeadline: 'Editorial Retouching & Design Systems Showcased',
    mentionSummary:
      'Natural portrait finishing, e-commerce product cleanup, and cohesive brand identity presentations built to hold up under full-resolution scrutiny.',
    deliverables: [
      'Natural skin, tone & background retouching',
      'Commercial colour-accurate product stills',
      'Print-ready & portfolio layout exports',
    ],
    recommendedScope: 'Photo Editing · Custom Branding & Print',
    accentHex: '#2563EB',
    logo: (
      <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
        <rect x="2.5" y="4.5" width="19" height="15" rx="3" fill="currentColor" fillOpacity="0.1" stroke="currentColor" strokeWidth="1.5" />
        <path d="M6.5 9.2H9.6C10.5 9.2 11 9.7 11 10.4C11 11 10.6 11.4 10 11.6C10.8 11.8 11.2 12.3 11.2 13.1C11.2 14 10.5 14.6 9.5 14.6H6.5V9.2Z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M13.8 12.6H17.5C17.5 11.4 16.7 10.6 15.6 10.6C14.5 10.6 13.7 11.5 13.7 12.7C13.7 13.9 14.5 14.7 15.7 14.7C16.5 14.7 17.1 14.3 17.4 13.8" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
        <line x1="14.2" y1="8.7" x2="17" y2="8.7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
    ),
  },
  {
    id: 'vimeo',
    name: 'Vimeo',
    filter: 'editorial',
    channelType: 'Client Showreels & Brand Films',
    mediaFormat: 'High-Bitrate Masters · Colour Graded',
    featuredWork: 'Agency showcase reels, product launch films, and studio colour passes',
    mentionHeadline: 'Client Brand Films & High-Bitrate Showreels',
    mentionSummary:
      'High-bitrate master deliveries featuring balanced colour grading, custom title design, and clean soundscapes for agency showcases and client pitches.',
    deliverables: [
      'Colour-matched master video delivery',
      'Clean title & lower-third typography',
      'Uncompressed archive & web-ready masters',
    ],
    recommendedScope: 'Commercial Video Editing · Colour Grading',
    accentHex: '#0EA5E9',
    logo: (
      <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
        <path
          d="M4.5 9.2C5.4 8.2 6.8 6.8 8.3 6.8C9.8 6.8 10.2 8.2 10.6 10.2C11.1 12.5 11.5 14.1 12.2 14.1C12.9 14.1 14.3 12 14.9 10.4C15.4 9.1 14.8 8.6 13.6 8.8C14.2 6.7 16.1 5.6 17.8 5.9C19.6 6.2 20.1 8 19.3 10.5C18.3 13.5 14.9 18.2 12.3 18.2C10.5 18.2 9.7 16.4 9 13.5C8.4 11.1 8 9.8 7.2 9.8C6.6 9.8 5.8 10.4 5.2 10.9L4.5 9.2Z"
          fill="currentColor"
          fillOpacity="0.16"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </svg>
    ),
  },
  {
    id: 'linkedin',
    name: 'LinkedIn',
    filter: 'editorial',
    channelType: 'B2B Founders, Executive Teams & Launches',
    mediaFormat: 'Square & 16:9 · Branded Graphics',
    featuredWork: 'Founder thought-leadership clips, case study visuals, and headshot retouching',
    mentionHeadline: 'Executive Storytelling & Brand Launch Media',
    mentionSummary:
      'Polished founder clips, crisp square product explainers, and executive portrait retouching built for B2B launches and professional audiences.',
    deliverables: [
      'Subtitled executive talking-head clips',
      'Studio-clean corporate portrait retouching',
      'Cohesive launch graphics & slide visuals',
    ],
    recommendedScope: 'Corporate Video · Executive Photo Retouching',
    accentHex: '#0284C7',
    logo: (
      <svg viewBox="0 0 24 24" className="w-6 h-6 shrink-0" aria-hidden="true">
        <rect x="3.5" y="3.5" width="17" height="17" rx="3.5" fill="currentColor" fillOpacity="0.12" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="8" cy="8.2" r="1.1" fill="currentColor" />
        <line x1="8" y1="11" x2="8" y2="16.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M12 16.5V11M12 12.8C12 11.6 13 11 14.2 11C15.5 11 16.2 11.8 16.2 13.2V16.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    ),
  },
];

const FILTER_TABS: { id: FormatFilter; label: string }[] = [
  { id: 'all', label: 'All Platforms' },
  { id: 'longform', label: 'Long-Form & Streams' },
  { id: 'shortform', label: 'Short-Form & Social' },
  { id: 'editorial', label: 'Brand & Editorial' },
];

interface IndustryRecognitionSectionProps {
  onOpenBooking?: () => void;
  onExploreCatalog?: () => void;
}

export const IndustryRecognitionSection: React.FC<IndustryRecognitionSectionProps> = ({
  onOpenBooking,
  onExploreCatalog,
}) => {
  const [activeFilter, setActiveFilter] = useState<FormatFilter>('all');
  const [selectedPlatformId, setSelectedPlatformId] = useState<string>('youtube');

  const visiblePlatforms =
    activeFilter === 'all'
      ? PLATFORMS
      : PLATFORMS.filter((item) => item.filter === activeFilter);

  const activePlatform =
    visiblePlatforms.find((p) => p.id === selectedPlatformId) ||
    visiblePlatforms[0] ||
    PLATFORMS[0];

  const handleFilterChange = (filter: FormatFilter) => {
    setActiveFilter(filter);
    const nextList =
      filter === 'all'
        ? PLATFORMS
        : PLATFORMS.filter((item) => item.filter === filter);
    if (nextList.length > 0 && !nextList.some((p) => p.id === selectedPlatformId)) {
      setSelectedPlatformId(nextList[0].id);
    }
  };

  return (
    <section
      id="industry-recognition"
      aria-labelledby="industry-recognition-heading"
      className="py-20 lg:py-24 bg-[#F8FAFC] dark:bg-[#0D131F] border-b border-slate-200 dark:border-slate-800 relative transition-colors duration-200"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Editorial Section Header */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-40px' }}
          transition={{ duration: 0.5 }}
          className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 mb-10"
        >
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-[#0D9488] dark:text-[#2DD4BF] mb-2.5">
              Industry Recognition · Distribution Footprint
            </p>
            <h2
              id="industry-recognition-heading"
              className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#0F172A] dark:text-[#F8FAFC] tracking-tight leading-tight text-balance"
            >
              Platforms Where Our Work Appears
            </h2>
            <p className="text-base sm:text-lg text-slate-600 dark:text-slate-400 mt-3 leading-relaxed">
              Every cut, retouch, and sound pass produced by Novo Productions is built for the technical standards and viewer expectations of modern media platforms.
            </p>
          </div>

          {/* Interactive Format Filter Tabs */}
          <div
            role="tablist"
            aria-label="Filter featured platforms by media format"
            className="flex flex-wrap items-center gap-1.5 bg-white dark:bg-[#111827] p-1.5 rounded-xl border border-slate-200 dark:border-slate-800 shrink-0"
          >
            {FILTER_TABS.map((tab) => {
              const isSelected = activeFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => handleFilterChange(tab.id)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-[#0F172A] text-white dark:bg-[#14B8A6] dark:text-[#0F172A]'
                      : 'text-slate-600 dark:text-slate-300 hover:text-[#0F172A] dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800/70'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>
        </motion.div>

        {/* Asymmetric Split Showcase: Interactive Platform Logo Grid + Featured Mention Panel */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left: Platform Logo & Format Directory (7 cols) */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5 content-start">
            {visiblePlatforms.map((platform) => {
              const isActive = activePlatform.id === platform.id;
              return (
                <button
                  key={platform.id}
                  type="button"
                  onClick={() => setSelectedPlatformId(platform.id)}
                  aria-pressed={isActive}
                  className={`group text-left p-5 rounded-xl border transition-all cursor-pointer flex flex-col justify-between gap-4 ${
                    isActive
                      ? 'bg-white dark:bg-[#111827] border-[#0D9488] dark:border-[#2DD4BF] shadow-sm ring-1 ring-[#0D9488]/20 dark:ring-[#2DD4BF]/25'
                      : 'bg-white dark:bg-[#111827] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 transition-all duration-300 ease-out ${
                          isActive
                            ? 'grayscale-0 opacity-100 scale-100'
                            : 'grayscale opacity-75 group-hover:grayscale-0 group-hover:opacity-100 group-focus-visible:grayscale-0 group-focus-visible:opacity-100 group-hover:scale-105'
                        }`}
                        style={{
                          color: platform.accentHex,
                          backgroundColor: `${platform.accentHex}16`,
                        }}
                      >
                        {platform.logo}
                      </span>
                      <div className="min-w-0">
                        <span className="font-display text-lg font-bold text-[#0F172A] dark:text-[#F8FAFC] block leading-tight">
                          {platform.name}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 block mt-0.5 truncate">
                          {platform.channelType}
                        </span>
                      </div>
                    </div>

                    <ArrowUpRight
                      className={`w-4 h-4 shrink-0 transition-transform ${
                        isActive
                          ? 'text-[#0D9488] dark:text-[#2DD4BF] translate-x-0.5 -translate-y-0.5'
                          : 'text-slate-400 dark:text-slate-500 group-hover:text-slate-600 dark:group-hover:text-slate-300'
                      }`}
                    />
                  </div>

                  {/* Unboxed quiet metadata line */}
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {platform.mediaFormat}
                    </span>
                    <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">
                      ·
                    </span>
                    <span>{platform.featuredWork}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Right: Active Platform Spotlight Card (5 cols) */}
          <div className="lg:col-span-5 flex">
            <div className="w-full bg-white dark:bg-[#111827] rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-3">
                    <div
                      className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        color: activePlatform.accentHex,
                        backgroundColor: `${activePlatform.accentHex}16`,
                      }}
                    >
                      {activePlatform.logo}
                    </div>
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#0D9488] dark:text-[#2DD4BF]">
                        Featured Platform · {activePlatform.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {activePlatform.mediaFormat}
                      </p>
                    </div>
                  </div>
                </div>

                <h3 className="font-display text-2xl font-bold text-[#0F172A] dark:text-[#F8FAFC] leading-snug mt-6">
                  {activePlatform.mentionHeadline}
                </h3>

                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed mt-3">
                  {activePlatform.mentionSummary}
                </p>

                <div className="mt-6 pt-5 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500 dark:text-slate-400 mb-3">
                    <Layers className="w-3.5 h-3.5 text-[#0D9488] dark:text-[#2DD4BF]" />
                    <span>Standard Production Specifications</span>
                  </div>
                  <ul className="space-y-2.5">
                    {activePlatform.deliverables.map((item) => (
                      <li
                        key={item}
                        className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300"
                      >
                        <CheckCircle2 className="w-4 h-4 text-[#0D9488] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-8 pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-4">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    Matching Catalogue Scope:{' '}
                  </span>
                  {activePlatform.recommendedScope}
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  {onOpenBooking && (
                    <button
                      type="button"
                      onClick={onOpenBooking}
                      className="px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white bg-[#C04020] hover:bg-[#9e3217] rounded-lg transition-colors inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Plan {activePlatform.name} Production</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </button>
                  )}

                  {onExploreCatalog && (
                    <button
                      type="button"
                      onClick={onExploreCatalog}
                      className="px-4 py-2.5 text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Browse Catalogue
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
