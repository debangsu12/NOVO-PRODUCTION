import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Video, 
  Clock, 
  HeartHandshake, 
  TrendingUp, 
  Eye, 
  Zap, 
  HelpCircle, 
  ArrowUpRight, 
  CheckCircle2, 
  Layers, 
  ShieldCheck, 
  ChevronDown,
  Gamepad2,
  Building2,
  Share2,
  Sparkles,
  Filter,
  Play,
  ArrowRight,
  BarChart3,
  Check
} from 'lucide-react';
import gamingVideoImg from '../assets/images/gaming_video_editing_1790259115379.jpg';
import coreEditingAppsImg from '../assets/images/core_editing_apps_1791554043088.jpg';
import heroStudioImg from '../assets/images/hero_studio_workspace_1790259063079.jpg';
import coreVfxImg from '../assets/images/core_vfx_postprod_1791554005165.jpg';
import datingConceptImg from '../assets/images/dating_content_concept_1790259081141.jpg';
import photoRetouchImg from '../assets/images/photo_retouching_showcase_1790259099400.jpg';

interface KeyImpactSectionProps {
  onOpenBooking: (serviceName?: string) => void;
}

// -----------------------------
// Portfolio Category & Work Examples Data
// -----------------------------
export type PortfolioCategory = 'all' | 'gaming' | 'corporate' | 'social';

export interface PortfolioWorkExample {
  id: string;
  title: string;
  client: string;
  category: 'gaming' | 'corporate' | 'social';
  categoryLabel: string;
  image: string;
  description: string;
  impactMetrics: {
    label: string;
    value: string;
  }[];
  deliverables: string[];
  software: string[];
  turnaround: string;
  highlightBadge: string;
}

export const PORTFOLIO_WORK_EXAMPLES: PortfolioWorkExample[] = [
  {
    id: 'apex-esports-montage',
    title: 'Valkyrie High-Rank Esports Montage & Kill Cam FX',
    client: 'Apex Predator Streamer (680K Subs)',
    category: 'gaming',
    categoryLabel: 'Gaming',
    image: gamingVideoImg,
    description: 'High-octane comedic timing, sound-punched bass drops, 3D animated kill badges, and frame-accurate clutch transitions.',
    impactMetrics: [
      { label: 'Watch Time', value: '+184%' },
      { label: 'Organic Views', value: '2.8M' },
      { label: 'Swipe Retention', value: '78%' }
    ],
    deliverables: ['4K 60FPS Master Cut', '3 Sound-Synced 9:16 TikToks', 'Custom 3D Thumbnail'],
    software: ['Premiere Pro', 'After Effects', 'DaVinci Resolve'],
    turnaround: '24 Hours',
    highlightBadge: 'Retention Record'
  },
  {
    id: 'minecraft-smp-storyline',
    title: 'Survival SMP Lore Series & Cinematic Narrative',
    client: 'Minecraft Lore Creator (1.2M Subs)',
    category: 'gaming',
    categoryLabel: 'Gaming',
    image: coreEditingAppsImg,
    description: 'Episodic tension building, custom orchestral soundtrack pairing, dynamic kinetic subtitles, and sound design foley.',
    impactMetrics: [
      { label: 'Total Views', value: '4.1M' },
      { label: 'Retention in 30s', value: '86%' },
      { label: 'Engagement', value: '+140%' }
    ],
    deliverables: ['45-Minute Longform Episode', '9:16 Teaser Short', 'Audio Mixdown'],
    software: ['Premiere Pro', 'Audition', 'Blender'],
    turnaround: '48 Hours',
    highlightBadge: '#1 Trending Gaming'
  },
  {
    id: 'saas-cloud-keynote',
    title: 'DevOps Cloud Summit Executive Keynote & Product Launch',
    client: 'Enterprise Cloud SaaS Platform (Global B2B)',
    category: 'corporate',
    categoryLabel: 'Corporate',
    image: heroStudioImg,
    description: 'Multi-camera 4K executive keynote sync, broadcast color grading (Rec.709 & HDR), pristine -14 LUFS sound leveling, and sleek motion infographics.',
    impactMetrics: [
      { label: 'Approval Rate', value: '99.8%' },
      { label: 'Master Export', value: '4K UHD' },
      { label: 'Audio Standard', value: '-14 LUFS' }
    ],
    deliverables: ['ProRes 422 HQ Master', '5 Executive Social Cutdowns', 'Slide Deck Sync'],
    software: ['DaVinci Resolve Studio', 'Premiere Pro', 'After Effects'],
    turnaround: '36 Hours',
    highlightBadge: 'Broadcast Certified'
  },
  {
    id: 'fintech-brand-film',
    title: 'FinTech Series B Investor Showcase & CGI Brand Film',
    client: 'Series B Payments Infrastructure Unicorn',
    category: 'corporate',
    categoryLabel: 'Corporate',
    image: coreVfxImg,
    description: 'Hollywood-level clean plates, 3D screen replacements, product UI camera projection tracking, and bespoke sound design.',
    impactMetrics: [
      { label: 'Investor Conversion', value: '+3.4x' },
      { label: 'VFX Standards', value: 'Cinema 4K' },
      { label: 'Turnaround SLA', value: '48 Hours' }
    ],
    deliverables: ['90s Cinema Brand Commercial', '60s Web Hero Cut', 'Raw VFX Clean Plates'],
    software: ['After Effects', 'Cinema 4D', 'Premiere Pro'],
    turnaround: '48 Hours',
    highlightBadge: 'Commercial Retainer'
  },
  {
    id: 'viral-dating-reels',
    title: 'Viral Dating Psychology & Street Banter Reels Engine',
    client: 'Relationship & Lifestyle Creator (920K Followers)',
    category: 'social',
    categoryLabel: 'Social',
    image: datingConceptImg,
    description: 'Psychologically tested hook angles, eye-tracking dynamic subtitles (Hormozi style), sound meme sync, and curiosity loop pacing.',
    impactMetrics: [
      { label: 'Impressions', value: '14.5M' },
      { label: 'Share Rate', value: '+220%' },
      { label: 'Follower Gain', value: '+48K' }
    ],
    deliverables: ['15 High-Retention 9:16 Vertical Reels', 'Tested Hook Angle Variations', 'Audio Sound Stems'],
    software: ['Premiere Pro', 'CapCut Pro Desktop', 'Audition'],
    turnaround: '12-24 Hours',
    highlightBadge: 'Viral Growth Hook'
  },
  {
    id: 'fashion-editorial-retouch',
    title: 'High-Fashion Editorial Retouching & Social Lookbook',
    client: 'Luxury Apparel Studio & Influencer Drop',
    category: 'social',
    categoryLabel: 'Social',
    image: photoRetouchImg,
    description: 'Frequency separation, authentic micro-pore preservation, chromatic aberration correction, and editorial color grading.',
    impactMetrics: [
      { label: 'Authenticity', value: 'Zero Plastic' },
      { label: 'Resolution', value: '300 DPI' },
      { label: 'IG Engagement', value: '+175%' }
    ],
    deliverables: ['24 Master Retouched Images', 'Layered PSD Files', '3 Animated Carousel Loops'],
    software: ['Photoshop 2026', 'Capture One Pro', 'Lightroom'],
    turnaround: '24 Hours',
    highlightBadge: 'Editorial Grade'
  }
];

// -----------------------------
// Growth Metrics Data
// -----------------------------
interface MetricData {
  id: string;
  label: string;
  value: number;
  suffix: string;
  prefix?: string;
  decimals?: number;
  highlightText: string;
  description: string;
  meaning: {
    definition: string;
    whyItMatters: string;
    novoStandard: string;
  };
  icon: React.ComponentType<{ className?: string }>;
  accentColor: string;
  bgColor: string;
  badge: string;
}

const IMPACT_METRICS: MetricData[] = [
  {
    id: 'videos-edited',
    label: 'Videos Edited',
    value: 1480,
    suffix: '+',
    highlightText: 'Broadcast & High-Retention Edits',
    description: 'Across YouTube long-form, 9:16 Shorts/Reels/TikTok, and esports tournament highlights.',
    meaning: {
      definition: 'The cumulative volume of production-ready, fully finished video timelines delivered to client channels—including multi-camera cuts, sound design, color grading, motion graphics, and platform formatting.',
      whyItMatters: 'Consistency is the #1 signal rewarded by streaming and social algorithms. Having 1,480+ proven timelines means every cut is backed by battle-tested retention mechanics, zero amateur slip-ups, and airtight editorial pacing.',
      novoStandard: 'Zero dropped frames, 4K master bitrate export, 100% royalty-cleared audio stems, and frame-accurate comedic or cinematic timing tailored to your audience.'
    },
    icon: Video,
    accentColor: '#2A8080',
    bgColor: '#E6F4F1',
    badge: 'Production Volume'
  },
  {
    id: 'hours-saved',
    label: 'Hours Saved',
    value: 5200,
    suffix: '+ hrs',
    highlightText: 'Direct Creator Bandwidth Reclaimed',
    description: 'Scrubbing timelines, cutting dead air, subtitle keyframing, and sound design entirely offloaded.',
    meaning: {
      definition: 'The quantifiable creative time handed back to creators, streamers, and agency founders. Calculated using an industry benchmark of 8–14 hours of intensive post-production work per finished 10-minute video or 5-pack reel.',
      whyItMatters: 'Creator burnout is almost always caused by post-production fatigue, not filming fatigue. Reclaiming 5,200+ hours translates to creators posting twice as often, recording higher energy content, or launching new revenue lines.',
      novoStandard: 'A completely hands-off post-production pipeline: you send raw footage via high-speed cloud drive, and receive polished, upload-ready video files within 24–48 hours.'
    },
    icon: Clock,
    accentColor: '#C04020',
    bgColor: '#FDF0EC',
    badge: 'Creator Leverage'
  },
  {
    id: 'satisfaction-rate',
    label: 'Client Satisfaction Rate',
    value: 99.4,
    suffix: '%',
    decimals: 1,
    highlightText: 'First-Pass Approval & Retention',
    description: 'Based on post-delivery sign-offs, revision feedback loops, and multi-month retainer renewals.',
    meaning: {
      definition: 'A composite metric assessing client review approvals on first and second draft iterations, on-time delivery adherence, and continuous monthly subscription retention across all client tiers.',
      whyItMatters: 'A high rating guarantees you spend your time growing your channel rather than micro-managing edits back-and-forth. 99.4% proves our technical understanding aligns with creator vision from day one.',
      novoStandard: 'Every primary timeline is personally audited by Debangsu Chakraborty before client dispatch, ensuring creative direction matches exact tonal preferences.'
    },
    icon: HeartHandshake,
    accentColor: '#D97706',
    bgColor: '#FEF3C7',
    badge: 'Excellence Rating'
  },
  {
    id: 'views-generated',
    label: 'Organic Views Generated',
    value: 88.5,
    suffix: 'M+',
    decimals: 1,
    highlightText: 'Multi-Platform Virality',
    description: 'Total impressions and video views delivered across viral dating concepts and gaming reels.',
    meaning: {
      definition: 'The aggregate organic view count accumulated by content edited and strategically structured by Novo Production across YouTube, TikTok, Instagram Reels, and Twitch VODs.',
      whyItMatters: 'Editing is not just cosmetic; it is an engineering discipline that controls whether the algorithm recommends your video to 1,000 people or 1,000,000 people.',
      novoStandard: 'Cold-open hooks engineered within the first 2.5 seconds to suppress the initial swipe drop-off by up to 45%.'
    },
    icon: Eye,
    accentColor: '#059669',
    bgColor: '#D1FAE5',
    badge: 'Audience Reach'
  }
];

// Hook for animating numbers when visible
function useAnimatedCounter(endValue: number, isVisible: boolean, duration = 1800, decimals = 0) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!isVisible) {
      setCount(0);
      return;
    }

    let startTime: number | null = null;
    let animationFrameId: number;

    const step = (timestamp: number) => {
      if (!startTime) startTime = timestamp;
      const progress = Math.min((timestamp - startTime) / duration, 1);
      // Ease out cubic
      const easedProgress = 1 - Math.pow(1 - progress, 3);
      const current = easedProgress * endValue;
      setCount(current);

      if (progress < 1) {
        animationFrameId = requestAnimationFrame(step);
      } else {
        setCount(endValue);
      }
    };

    animationFrameId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(animationFrameId);
  }, [endValue, isVisible, duration]);

  if (decimals > 0) {
    return count.toFixed(decimals);
  }
  return Math.round(count).toLocaleString();
}

export const KeyImpactSection: React.FC<KeyImpactSectionProps> = ({ onOpenBooking }) => {
  const [isVisible, setIsVisible] = useState(false);
  const [selectedMetricDetail, setSelectedMetricDetail] = useState<MetricData>(IMPACT_METRICS[0]);
  const [activePortfolioCategory, setActivePortfolioCategory] = useState<PortfolioCategory>('all');

  const sectionRef = useRef<HTMLElement>(null);

  // Filtered portfolio examples
  const filteredWorkExamples = PORTFOLIO_WORK_EXAMPLES.filter(
    (item) => activePortfolioCategory === 'all' || item.category === activePortfolioCategory
  );

  const portfolioCategoryTabs = [
    { id: 'all' as PortfolioCategory, label: 'All Work', icon: Sparkles, count: PORTFOLIO_WORK_EXAMPLES.length },
    { id: 'gaming' as PortfolioCategory, label: 'Gaming', icon: Gamepad2, count: PORTFOLIO_WORK_EXAMPLES.filter(i => i.category === 'gaming').length },
    { id: 'corporate' as PortfolioCategory, label: 'Corporate', icon: Building2, count: PORTFOLIO_WORK_EXAMPLES.filter(i => i.category === 'corporate').length },
    { id: 'social' as PortfolioCategory, label: 'Social', icon: Share2, count: PORTFOLIO_WORK_EXAMPLES.filter(i => i.category === 'social').length },
  ];

  // Intersection Observer for counter trigger
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setIsVisible(true);
        }
      },
      { threshold: 0.15 }
    );

    const currentRef = sectionRef.current;
    if (currentRef) {
      observer.observe(currentRef);
    }

    return () => {
      if (currentRef) observer.unobserve(currentRef);
    };
  }, []);

  return (
    <section 
      id="impact" 
      ref={sectionRef} 
      className="py-20 lg:py-24 bg-white dark:bg-[#090D14] border-b border-slate-200 dark:border-slate-800 transition-colors relative overflow-hidden"
    >
      {/* Subtle background ambient graphic */}
      <div 
        className="absolute top-10 right-0 w-[500px] h-[500px] rounded-full bg-teal-500/5 dark:bg-teal-400/5 blur-[100px] pointer-events-none -z-10"
        aria-hidden="true"
      />
      <div 
        className="absolute bottom-10 left-0 w-[400px] h-[400px] rounded-full bg-orange-500/5 dark:bg-orange-400/5 blur-[90px] pointer-events-none -z-10"
        aria-hidden="true"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between mb-14 gap-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#2A8080] mb-2.5 bg-[#E6F4F1] px-3 py-1 rounded-full border border-[#2A8080]/20">
              <Zap className="w-3.5 h-3.5" />
              <span>Agency Performance &amp; Proof of Work</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#1A2E30] tracking-tight leading-tight">
              Key Impact: Quantifying Real Creative ROI
            </h2>
            <p className="text-base sm:text-lg text-[#536060] mt-3 leading-relaxed">
              We track the only metrics that genuinely matter to digital creators and brands: <span className="text-[#1A2E30] font-semibold">timelines engineered</span>, <span className="text-[#1A2E30] font-semibold">hours of life returned</span>, and <span className="text-[#1A2E30] font-semibold">uncompromising editorial satisfaction</span>.
            </p>
          </div>

          <div className="shrink-0">
            <button
              onClick={() => onOpenBooking()}
              className="inline-flex items-center gap-2 px-5 py-3 text-xs font-bold uppercase tracking-wider text-white bg-[#C04020] hover:bg-[#9e3217] rounded shadow-xs hover:shadow transition-all cursor-pointer"
            >
              <span>Scale With Novo Production</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* ROW 1: The 4 Primary Growth Stat Counters */}
        {/* ------------------------------------------------------------- */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mb-16">
          {IMPACT_METRICS.map((metric) => {
            const Icon = metric.icon;
            const isSelected = selectedMetricDetail.id === metric.id;
            return (
              <div 
                key={metric.id}
                onClick={() => setSelectedMetricDetail(metric)}
                className={`relative rounded-xl p-6 transition-all cursor-pointer border ${
                  isSelected 
                    ? 'bg-white shadow-md ring-2 ring-[#2A8080] border-transparent' 
                    : 'bg-white/80 hover:bg-white border-[#E5DCD5] hover:shadow-sm'
                }`}
              >
                <div className="flex items-center justify-between mb-4">
                  <div 
                    className="w-10 h-10 rounded-lg flex items-center justify-center"
                    style={{ backgroundColor: metric.bgColor, color: metric.accentColor }}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-stone-100 text-stone-600 border border-stone-200">
                    {metric.badge}
                  </span>
                </div>

                {/* Animated Stat Value Counter */}
                <div className="flex items-baseline gap-1 mb-1">
                  <span className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-[#1A2E30] tabular-nums">
                    {useAnimatedCounter(metric.value, isVisible, 2000, metric.decimals || 0)}
                  </span>
                  <span 
                    className="font-display text-xl sm:text-2xl font-bold"
                    style={{ color: metric.accentColor }}
                  >
                    {metric.suffix}
                  </span>
                </div>

                <div className="text-sm font-bold text-[#1A2E30] mb-1">
                  {metric.label}
                </div>

                <p className="text-xs text-[#536060] leading-relaxed line-clamp-2">
                  {metric.highlightText}
                </p>

                <div className="mt-4 pt-3 border-t border-stone-100 flex items-center justify-between text-[11px] font-semibold text-[#2A8080]">
                  <span>Explore exact meaning</span>
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isSelected ? 'rotate-180' : ''}`} />
                </div>
              </div>
            );
          })}
        </div>

        {/* ------------------------------------------------------------- */}
        {/* ROW 2: Deep Dive: "What is the meaning of each metric?" */}
        {/* ------------------------------------------------------------- */}
        <div className="bg-white rounded-2xl p-6 sm:p-8 lg:p-10 border border-[#E5DCD5] shadow-sm mb-0">
          <div className="flex flex-col lg:flex-row gap-8 lg:gap-12 items-start">
            
            {/* Left selector column */}
            <div className="w-full lg:w-1/3">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-[#C04020] mb-2">
                <HelpCircle className="w-4 h-4" />
                <span>Executive Context</span>
              </div>
              <h3 className="font-display text-2xl font-bold text-[#1A2E30] mb-3">
                What do these metrics mean for your brand?
              </h3>
              <p className="text-xs sm:text-sm text-[#536060] mb-6 leading-relaxed">
                Raw numbers without context are vanity. Here is how Novo Production defines each key pillar, why it directly affects your bottom line, and our contractual standard.
              </p>

              <div className="space-y-2">
                {IMPACT_METRICS.map((metric) => {
                  const isSelected = selectedMetricDetail.id === metric.id;
                  return (
                    <button
                      key={metric.id}
                      onClick={() => setSelectedMetricDetail(metric)}
                      className={`w-full text-left p-3.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-between cursor-pointer ${
                        isSelected 
                          ? 'bg-[#1A2E30] text-white shadow-xs' 
                          : 'bg-stone-50 hover:bg-stone-100 text-[#1A2E30]'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span 
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: metric.accentColor }}
                        />
                        <span>{metric.label}</span>
                      </div>
                      <span className="font-mono font-bold text-xs opacity-80">
                        {metric.value}{metric.suffix}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Right detailed definition display */}
            <div className="w-full lg:w-2/3 bg-[#FFF5F0] rounded-xl p-6 sm:p-8 border border-[#E5DCD5]">
              <div className="flex items-center gap-3 mb-4">
                <div 
                  className="p-2.5 rounded-lg"
                  style={{ backgroundColor: selectedMetricDetail.bgColor, color: selectedMetricDetail.accentColor }}
                >
                  <selectedMetricDetail.icon className="w-5 h-5" />
                </div>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-widest text-[#536060]">
                    In-Depth Analysis
                  </span>
                  <h4 className="font-display text-xl sm:text-2xl font-bold text-[#1A2E30]">
                    The Meaning of "{selectedMetricDetail.label}" ({selectedMetricDetail.value}{selectedMetricDetail.suffix})
                  </h4>
                </div>
              </div>

              <div className="space-y-4 text-xs sm:text-sm text-[#1A2E30]">
                {/* 1. Definition */}
                <div className="p-4 bg-white rounded-lg border border-[#E5DCD5] shadow-2xs">
                  <div className="font-bold text-[#2A8080] uppercase tracking-wider text-[11px] mb-1">
                    1. Formal Industry Definition
                  </div>
                  <p className="text-[#536060] leading-relaxed">
                    {selectedMetricDetail.meaning.definition}
                  </p>
                </div>

                {/* 2. Why it matters */}
                <div className="p-4 bg-white rounded-lg border border-[#E5DCD5] shadow-2xs">
                  <div className="font-bold text-[#C04020] uppercase tracking-wider text-[11px] mb-1">
                    2. Why It Matters For Your Channel's Growth
                  </div>
                  <p className="text-[#536060] leading-relaxed">
                    {selectedMetricDetail.meaning.whyItMatters}
                  </p>
                </div>

                {/* 3. The Novo Standard */}
                <div className="p-4 bg-white rounded-lg border border-[#E5DCD5] shadow-2xs">
                  <div className="font-bold text-[#D97706] uppercase tracking-wider text-[11px] mb-1">
                    3. Novo Production Execution Standard
                  </div>
                  <p className="text-[#536060] leading-relaxed">
                    {selectedMetricDetail.meaning.novoStandard}
                  </p>
                </div>
              </div>
            </div>

          </div>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* ROW 3: Portfolio & Production Work Showcase with Category Filter */}
        {/* ------------------------------------------------------------- */}
        <div className="mt-16 pt-16 border-t border-slate-200 dark:border-slate-800">
          
          {/* Portfolio Header & Category Filter Controls */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#2A8080] dark:text-[#36D1DC] mb-2.5 bg-[#E6F4F1] dark:bg-[#12232B] px-3 py-1 rounded-full border border-[#2A8080]/20">
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Audited Case Studies &amp; Work Examples</span>
              </div>
              <h3 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-[#1A2E30] dark:text-white tracking-tight leading-tight">
                Production Portfolio Showcase
              </h3>
              <p className="text-sm sm:text-base text-[#536060] dark:text-slate-400 mt-2 leading-relaxed">
                Filter by niche to inspect battle-tested deliverables, real retention curves, and production turnaround specs across <strong className="text-[#1A2E30] dark:text-white">Gaming</strong>, <strong className="text-[#1A2E30] dark:text-white">Corporate</strong>, and <strong className="text-[#1A2E30] dark:text-white">Social</strong> media formats.
              </p>
            </div>

            {/* Category Filter Bar */}
            <div className="p-1.5 bg-stone-100 dark:bg-slate-800/80 rounded-2xl inline-flex flex-wrap items-center gap-1.5 border border-stone-200 dark:border-slate-700 shadow-2xs self-start md:self-auto">
              {portfolioCategoryTabs.map((tab) => {
                const TabIcon = tab.icon;
                const isActive = activePortfolioCategory === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActivePortfolioCategory(tab.id)}
                    className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold tracking-wide transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#1A2E30] text-white dark:bg-white dark:text-[#1A2E30] shadow-md scale-100'
                        : 'text-stone-600 dark:text-slate-300 hover:text-[#1A2E30] dark:hover:text-white hover:bg-stone-200/60 dark:hover:bg-slate-700'
                    }`}
                  >
                    <TabIcon className={`w-3.5 h-3.5 ${isActive ? 'text-[#36D1DC] dark:text-[#2A8080]' : ''}`} />
                    <span>{tab.label}</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                      isActive
                        ? 'bg-white/20 dark:bg-black/20 text-white dark:text-black font-semibold'
                        : 'bg-stone-200 dark:bg-slate-700 text-stone-600 dark:text-slate-400'
                    }`}>
                      {tab.count}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Portfolio Work Examples Cards Grid */}
          <AnimatePresence mode="wait">
            <motion.div
              key={activePortfolioCategory}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3 }}
              className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6"
            >
              {filteredWorkExamples.map((item, idx) => (
                <motion.div
                  key={item.id}
                  initial={{ opacity: 0, y: 20 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ duration: 0.4, delay: idx * 0.08 }}
                  whileHover={{ y: -5 }}
                  className="rounded-2xl border border-stone-200 dark:border-slate-800 bg-white dark:bg-[#0F172A] overflow-hidden flex flex-col justify-between shadow-xs hover:shadow-xl hover:border-[#2A8080] dark:hover:border-[#36D1DC] transition-all group"
                >
                  {/* Card Visual Header with Badge */}
                  <div>
                    <div className="relative aspect-16/10 w-full overflow-hidden bg-stone-100 dark:bg-slate-800">
                      <img
                        src={item.image}
                        alt={item.title}
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-108"
                        loading="lazy"
                        decoding="async"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

                      {/* Category Badge Top Left */}
                      <div className="absolute top-3 left-3 flex items-center gap-2 z-10">
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full shadow-md text-white ${
                          item.category === 'gaming'
                            ? 'bg-purple-600/90'
                            : item.category === 'corporate'
                            ? 'bg-blue-600/90'
                            : 'bg-rose-600/90'
                        }`}>
                          {item.categoryLabel}
                        </span>
                        <span className="text-[10px] font-mono font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-black/60 text-white backdrop-blur-xs">
                          {item.turnaround}
                        </span>
                      </div>

                      {/* Highlight Ribbon Top Right */}
                      <div className="absolute top-3 right-3 z-10">
                        <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full bg-amber-500 text-slate-950 font-mono shadow-sm">
                          {item.highlightBadge}
                        </span>
                      </div>

                      {/* Client / Channel Sub-Banner Bottom Left */}
                      <div className="absolute bottom-2.5 left-3 right-3 z-10 text-white">
                        <span className="text-[11px] font-semibold text-slate-200 flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                          <span className="truncate">{item.client}</span>
                        </span>
                      </div>
                    </div>

                    {/* Card Content Body */}
                    <div className="p-5">
                      <h4 className="font-display text-base sm:text-lg font-bold text-[#1A2E30] dark:text-white leading-snug group-hover:text-[#2A8080] dark:group-hover:text-[#36D1DC] transition-colors mb-2">
                        {item.title}
                      </h4>
                      <p className="text-xs text-[#536060] dark:text-slate-400 line-clamp-3 mb-4 leading-relaxed">
                        {item.description}
                      </p>

                      {/* Performance Metric Stat Badges */}
                      <div className="grid grid-cols-3 gap-2 p-2.5 rounded-xl bg-stone-50 dark:bg-slate-800/60 border border-stone-100 dark:border-slate-800 mb-4">
                        {item.impactMetrics.map((stat, sIdx) => (
                          <div key={sIdx} className="text-center">
                            <span className="block text-[10px] text-stone-500 dark:text-slate-400 font-medium">
                              {stat.label}
                            </span>
                            <span className="block font-display text-xs sm:text-sm font-bold text-[#2A8080] dark:text-[#36D1DC] tabular-nums">
                              {stat.value}
                            </span>
                          </div>
                        ))}
                      </div>

                      {/* Key Deliverables Bullet Points */}
                      <div className="space-y-1 mb-4">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-stone-500 dark:text-slate-400 block mb-1">
                          Deliverables:
                        </span>
                        <ul className="space-y-1 text-[11px] text-[#1A2E30] dark:text-slate-300">
                          {item.deliverables.map((del, dIdx) => (
                            <li key={dIdx} className="flex items-start gap-1.5">
                              <Check className="w-3.5 h-3.5 text-[#2A8080] dark:text-[#36D1DC] shrink-0 mt-0.5" />
                              <span className="line-clamp-1">{del}</span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>

                  {/* Card Footer with Software Tags & Action Button */}
                  <div className="p-5 pt-0">
                    <div className="flex flex-wrap gap-1.5 mb-4">
                      {item.software.map((sw, swIdx) => (
                        <span
                          key={swIdx}
                          className="text-[10px] font-mono px-2 py-0.5 rounded-md bg-stone-100 dark:bg-slate-800 text-stone-600 dark:text-slate-400"
                        >
                          {sw}
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => onOpenBooking(item.title)}
                      className="w-full py-2.5 px-4 rounded-xl bg-[#1A2E30] dark:bg-white text-white dark:text-[#1A2E30] hover:bg-[#2A8080] dark:hover:bg-[#36D1DC] dark:hover:text-black text-xs font-bold uppercase tracking-wider transition-all inline-flex items-center justify-center gap-2 cursor-pointer shadow-2xs group-hover:shadow-md"
                    >
                      <span>Inquire Similar Format</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                    </button>
                  </div>
                </motion.div>
              ))}
            </motion.div>
          </AnimatePresence>

        </div>

      </div>
    </section>
  );
};
