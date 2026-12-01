import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { 
  Quote, 
  ChevronLeft, 
  ChevronRight, 
  Star, 
  CheckCircle2, 
  Play, 
  Pause, 
  ArrowUpRight, 
  TrendingUp, 
  Tv, 
  Video, 
  Camera, 
  HeartHandshake,
  Sparkles
} from 'lucide-react';
import { TestimonialsSkeleton } from './skeletons/TestimonialsSkeleton';

interface TestimonialItem {
  id: string;
  name: string;
  role: string;
  organization: string;
  platform: 'YouTube' | 'TikTok' | 'Twitch' | 'Commercial' | 'Agency';
  avatarInitials: string;
  avatarBg: string;
  avatarTextColor: string;
  category: 'gaming' | 'dating' | 'photo' | 'strategy';
  rating: number;
  highlightMetric: string;
  quote: string;
  projectDelivered: string;
  verified: boolean;
}

const TESTIMONIALS: TestimonialItem[] = [
  {
    id: '1',
    name: 'Marcus Vance',
    role: 'Full-Time Streamer & YouTuber',
    organization: 'VanceFPS (420K Subs)',
    platform: 'YouTube',
    avatarInitials: 'MV',
    avatarBg: '#E6F4F1',
    avatarTextColor: '#2A8080',
    category: 'gaming',
    rating: 5,
    highlightMetric: '+142% Retention Past 30s',
    quote: 'Novo Production completely revitalized my channel. My raw stream VODs used to drag, but Debangsu’s pacing, comedic zoom timing, and layered sound effects turned my 3-hour sessions into 12-minute retention beasts. My average view duration jumped from 28% to over 62% on the very first video.',
    projectDelivered: 'Weekly 10-15 Min Competitive Gaming Highlight Retainer',
    verified: true
  },
  {
    id: '2',
    name: 'Elena Rostova',
    role: 'Lead Creator & Host',
    organization: 'Blind Date Sessions (1.4M TikTok)',
    platform: 'TikTok',
    avatarInitials: 'ER',
    avatarBg: '#FDF0EC',
    avatarTextColor: '#C04020',
    category: 'dating',
    rating: 5,
    highlightMetric: '14.8M Combined Views',
    quote: 'Dating and social content lives or dies on tension and micro-expressions. Debangsu has an instinct for social nuance—he knows the exact frame to pause, when to punch in on awkward eye contact, and how to craft 3-second hooks that stop the scroll dead. Our series went viral 4 weeks in a row.',
    projectDelivered: 'Multi-Cam Reality Dating Concept Editing & 9:16 Shorts Package',
    verified: true
  },
  {
    id: '3',
    name: 'Julian Croft',
    role: 'Creative Director',
    organization: 'Aura Studio & Apparel',
    platform: 'Commercial',
    avatarInitials: 'JC',
    avatarBg: '#FEF3C7',
    avatarTextColor: '#D97706',
    category: 'photo',
    rating: 5,
    highlightMetric: 'Zero Plastic Texture / Pores Preserved',
    quote: 'Finding a photo retoucher who understands high-end beauty without turning skin into artificial plastic is rare. Novo Production delivered magazine-grade high-frequency separation, color-balanced skin tones, and pristine background cleanup for our SS25 campaign under a grueling 36-hour deadline.',
    projectDelivered: '45-Asset High-End Fashion & Editorial Retouching Suite',
    verified: true
  },
  {
    id: '4',
    name: 'Kai ‘Phantom’ Tanaka',
    role: 'Esports Tournament Producer',
    organization: 'Apex Rivals Series',
    platform: 'Twitch',
    avatarInitials: 'KT',
    avatarBg: '#E6F4F1',
    avatarTextColor: '#2A8080',
    category: 'gaming',
    rating: 5,
    highlightMetric: '< 24-Hour Final Cut Turnaround',
    quote: 'During our regional championships, we needed a clutch highlight reel ready for the broadcast closing ceremony. Debangsu synced 8 player POVs, beat-matched the audio to our custom soundtrack, and delivered the 4K master in 18 hours. The chat was spamming Ws the entire 4 minutes.',
    projectDelivered: 'High-Stakes Esports Tournament Finals Aftermovie',
    verified: true
  },
  {
    id: '5',
    name: 'Sophia Lindqvist',
    role: 'Lifestyle Producer & Influencer',
    organization: 'Modern Romance Lab',
    platform: 'YouTube',
    avatarInitials: 'SL',
    avatarBg: '#FDF0EC',
    avatarTextColor: '#C04020',
    category: 'dating',
    rating: 5,
    highlightMetric: '40+ Hours Saved Every Month',
    quote: 'Before partnering with Novo Production, I was losing weekends to Final Cut and suffering immense creator burnout. Working directly with Debangsu gave me back my sanity. His first drafts are 95% approved with zero major changes, and his communication is clearer than traditional enterprise agencies.',
    projectDelivered: 'Bi-Weekly Episodic Relationship Docu-Series',
    verified: true
  },
  {
    id: '6',
    name: 'Devon Patel',
    role: 'Senior Brand Manager',
    organization: 'Kinetix Media Group',
    platform: 'Agency',
    avatarInitials: 'DP',
    avatarBg: '#FEF3C7',
    avatarTextColor: '#D97706',
    category: 'strategy',
    rating: 5,
    highlightMetric: '100% Monetization-Safe Audio Clearances',
    quote: 'Novo Production is our secret weapon for creator campaigns. We never have to stress about copyright claims, sloppy aspect ratio crops, or dropped frames. Debangsu approaches multimedia post-production with the discipline of a software engineer and the eye of an artist.',
    projectDelivered: 'Multi-Platform Short-Form Scaling Retainer (30 Assets/mo)',
    verified: true
  }
];

interface TestimonialsSectionProps {
  onOpenBooking?: () => void;
  isLoading?: boolean;
}

export const TestimonialsSection: React.FC<TestimonialsSectionProps> = ({ 
  onOpenBooking,
  isLoading 
}) => {
  const [internalLoading, setInternalLoading] = useState(isLoading ?? true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedFilter, setSelectedFilter] = useState<'all' | 'gaming' | 'dating' | 'photo'>('all');
  const [isAutoPlaying, setIsAutoPlaying] = useState(true);
  const [isHovered, setIsHovered] = useState(false);
  const touchStartXRef = useRef<number | null>(null);

  // Handle simulated or controlled data loading
  useEffect(() => {
    if (isLoading !== undefined) {
      setInternalLoading(isLoading);
    } else {
      const timer = setTimeout(() => {
        setInternalLoading(false);
      }, 700);
      return () => clearTimeout(timer);
    }
  }, [isLoading]);

  // Filter items
  const filteredList = selectedFilter === 'all' 
    ? TESTIMONIALS 
    : TESTIMONIALS.filter(item => item.category === selectedFilter);

  // Safety check on index bounds
  const currentItem = filteredList[currentIndex % filteredList.length] || TESTIMONIALS[0];

  const handleNext = useCallback(() => {
    setCurrentIndex((prev) => (prev + 1) % filteredList.length);
  }, [filteredList.length]);

  const handlePrev = useCallback(() => {
    setCurrentIndex((prev) => (prev - 1 + filteredList.length) % filteredList.length);
  }, [filteredList.length]);

  // Autoplay effect
  useEffect(() => {
    if (!isAutoPlaying || isHovered || filteredList.length <= 1) return;

    const interval = setInterval(() => {
      handleNext();
    }, 6500);

    return () => clearInterval(interval);
  }, [isAutoPlaying, isHovered, filteredList.length, handleNext]);

  // Reset index when filter changes
  const handleFilterChange = (filter: 'all' | 'gaming' | 'dating' | 'photo') => {
    setSelectedFilter(filter);
    setCurrentIndex(0);
  };

  // Touch Swipe Support for Mobile
  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartXRef.current = e.touches[0].clientX;
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartXRef.current === null) return;
    const touchEndX = e.changedTouches[0].clientX;
    const diff = touchStartXRef.current - touchEndX;

    if (Math.abs(diff) > 50) {
      if (diff > 0) {
        handleNext(); // swipe left -> next
      } else {
        handlePrev(); // swipe right -> prev
      }
    }
    touchStartXRef.current = null;
  };

  return (
    <section 
      id="testimonials" 
      className="py-20 lg:py-24 bg-slate-50 dark:bg-[#090D14] border-b border-slate-200 dark:border-slate-800 transition-colors relative overflow-hidden"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      {/* Subtle background ambiance */}
      <div 
        className="absolute -top-24 right-0 w-96 h-96 rounded-full bg-orange-500/5 dark:bg-orange-400/5 blur-3xl pointer-events-none -z-10"
        aria-hidden="true"
      />
      <div 
        className="absolute -bottom-24 left-0 w-96 h-96 rounded-full bg-teal-500/5 dark:bg-teal-400/5 blur-3xl pointer-events-none -z-10"
        aria-hidden="true"
      />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <AnimatePresence mode="wait">
          {internalLoading ? (
            <motion.div
              key="testimonials-skeleton-wrapper"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.25 } }}
            >
              <TestimonialsSkeleton />
            </motion.div>
          ) : (
            <motion.div
              key="testimonials-real-content"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
            >
              {/* Section Header */}
              <motion.div 
                initial={{ opacity: 0, y: 25 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-60px' }}
                transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
                className="flex flex-col lg:flex-row lg:items-end justify-between mb-12 gap-6"
              >
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#2A8080] mb-2.5 bg-[#E6F4F1] px-3 py-1 rounded-full border border-[#2A8080]/20">
              <HeartHandshake className="w-3.5 h-3.5" />
              <span>Verified Creator &amp; Client Feedback</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#1A2E30] tracking-tight leading-tight">
              Trusted by Ambitious Creators, Streamers &amp; Brands
            </h2>
            <p className="text-base sm:text-lg text-[#536060] mt-3 leading-relaxed">
              Read how our specialized editing workflows, viral hooks, and high-fidelity retouching directly drive client growth, views, and hours saved.
            </p>
          </div>

          {/* Social Proof Trust Badges Header */}
          <div className="shrink-0 flex items-center gap-4 bg-[#FFF5F0] p-3 px-4 rounded-xl border border-[#E5DCD5]">
            <div className="flex -space-x-2">
              <div className="w-8 h-8 rounded-full bg-[#2A8080] text-white flex items-center justify-center text-[10px] font-bold border-2 border-white">
                MV
              </div>
              <div className="w-8 h-8 rounded-full bg-[#C04020] text-white flex items-center justify-center text-[10px] font-bold border-2 border-white">
                ER
              </div>
              <div className="w-8 h-8 rounded-full bg-[#D97706] text-white flex items-center justify-center text-[10px] font-bold border-2 border-white">
                JC
              </div>
              <div className="w-8 h-8 rounded-full bg-[#1A2E30] text-white flex items-center justify-center text-[10px] font-bold border-2 border-white">
                +150
              </div>
            </div>
            <div className="text-xs">
              <div className="flex items-center gap-1 text-amber-500 font-bold">
                <Star className="w-3.5 h-3.5 fill-amber-500" />
                <Star className="w-3.5 h-3.5 fill-amber-500" />
                <Star className="w-3.5 h-3.5 fill-amber-500" />
                <Star className="w-3.5 h-3.5 fill-amber-500" />
                <Star className="w-3.5 h-3.5 fill-amber-500" />
                <span className="text-[#1A2E30] ml-1">4.9 / 5.0</span>
              </div>
              <span className="text-[11px] text-[#536060] font-medium">
                100% Client Satisfaction SLA
              </span>
            </div>
          </div>
        </motion.div>

        {/* Carousel Filter Tabs & Navigation Controls Bar */}
        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.5 }}
          className="flex flex-wrap items-center justify-between gap-4 pb-6 mb-8 border-b border-[#E5DCD5]"
        >
          
          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <button
              type="button"
              onClick={() => handleFilterChange('all')}
              className={`px-3.5 py-1.5 rounded-full transition-all cursor-pointer ${
                selectedFilter === 'all'
                  ? 'bg-[#1A2E30] text-white shadow-xs'
                  : 'bg-stone-100 text-[#536060] hover:bg-stone-200'
              }`}
            >
              All Client Stories ({TESTIMONIALS.length})
            </button>
            <button
              type="button"
              onClick={() => handleFilterChange('gaming')}
              className={`px-3.5 py-1.5 rounded-full transition-all cursor-pointer flex items-center gap-1.5 ${
                selectedFilter === 'gaming'
                  ? 'bg-[#2A8080] text-white shadow-xs'
                  : 'bg-stone-100 text-[#536060] hover:bg-stone-200'
              }`}
            >
              <Video className="w-3.5 h-3.5" />
              <span>Gaming Video Editing</span>
            </button>
            <button
              type="button"
              onClick={() => handleFilterChange('dating')}
              className={`px-3.5 py-1.5 rounded-full transition-all cursor-pointer flex items-center gap-1.5 ${
                selectedFilter === 'dating'
                  ? 'bg-[#C04020] text-white shadow-xs'
                  : 'bg-stone-100 text-[#536060] hover:bg-stone-200'
              }`}
            >
              <Tv className="w-3.5 h-3.5" />
              <span>Dating &amp; Viral Shorts</span>
            </button>
            <button
              type="button"
              onClick={() => handleFilterChange('photo')}
              className={`px-3.5 py-1.5 rounded-full transition-all cursor-pointer flex items-center gap-1.5 ${
                selectedFilter === 'photo'
                  ? 'bg-[#D97706] text-white shadow-xs'
                  : 'bg-stone-100 text-[#536060] hover:bg-stone-200'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Photo Retouching</span>
            </button>
          </div>

          {/* Carousel Arrows & Play/Pause controls */}
          <div className="flex items-center gap-3">
            {/* Auto play toggle */}
            <button
              type="button"
              onClick={() => setIsAutoPlaying(!isAutoPlaying)}
              className="p-2 rounded-lg text-stone-500 hover:text-[#1A2E30] hover:bg-stone-100 transition-colors cursor-pointer text-xs flex items-center gap-1.5"
              title={isAutoPlaying ? 'Pause automatic slideshow' : 'Start automatic slideshow'}
              aria-label={isAutoPlaying ? 'Pause carousel auto-play' : 'Start carousel auto-play'}
            >
              {isAutoPlaying ? (
                <>
                  <Pause className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline text-[11px] font-medium">Auto</span>
                </>
              ) : (
                <>
                  <Play className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline text-[11px] font-medium">Paused</span>
                </>
              )}
            </button>

            <span className="text-xs font-mono font-bold text-[#536060]">
              <span className="text-[#1A2E30]">0{currentIndex + 1}</span> / 0{filteredList.length}
            </span>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrev}
                className="p-2 rounded-lg border border-[#E5DCD5] hover:border-[#2A8080] hover:text-[#2A8080] hover:bg-white text-[#1A2E30] transition-colors cursor-pointer"
                aria-label="Previous testimonial"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                className="p-2 rounded-lg border border-[#E5DCD5] hover:border-[#2A8080] hover:text-[#2A8080] hover:bg-white text-[#1A2E30] transition-colors cursor-pointer"
                aria-label="Next testimonial"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

        </motion.div>

        {/* ------------------------------------------------------------- */}
        {/* MAIN TESTIMONIAL SHOWCASE CARD (CAROUSEL VIEW) */}
        {/* ------------------------------------------------------------- */}
        <motion.div 
          initial={{ opacity: 0, y: 30 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-40px' }}
          transition={{ duration: 0.6 }}
          className="relative bg-[#FFF9F6] rounded-2xl p-6 sm:p-10 lg:p-12 border border-[#E5DCD5] shadow-md transition-all duration-300 min-h-[360px]"
          onTouchStart={handleTouchStart}
          onTouchEnd={handleTouchEnd}
        >
          {/* Subtle Decorative Big Quote mark in background */}
          <Quote 
            className="absolute top-6 right-8 w-24 h-24 sm:w-32 sm:h-32 text-stone-200/60 pointer-events-none -z-0"
            aria-hidden="true"
          />

          <AnimatePresence mode="wait">
            <motion.div 
              key={currentItem.id}
              initial={{ opacity: 0, x: 25 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -25 }}
              transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
              className="relative z-10 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center"
            >
              
              {/* Left Column: Author Bio & Quantitative Result */}
              <div className="lg:col-span-4 flex flex-col justify-between border-b lg:border-b-0 lg:border-r border-[#E5DCD5] pb-6 lg:pb-0 lg:pr-8">
                <div>
                  {/* Client Avatar Lockup */}
                  <div className="flex items-center gap-4 mb-4">
                    <div 
                      className="w-16 h-16 rounded-2xl flex items-center justify-center font-display text-xl font-bold shadow-sm shrink-0 border border-black/5"
                      style={{ backgroundColor: currentItem.avatarBg, color: currentItem.avatarTextColor }}
                    >
                      {currentItem.avatarInitials}
                    </div>
                    <div>
                      <div className="flex items-center gap-1.5">
                        <h4 className="font-display text-lg sm:text-xl font-bold text-[#1A2E30] leading-tight">
                          {currentItem.name}
                        </h4>
                        {currentItem.verified && (
                          <span title="Verified Client" className="inline-flex">
                            <CheckCircle2 className="w-4 h-4 text-[#059669] shrink-0" />
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#536060] font-medium mt-0.5">
                        {currentItem.role}
                      </p>
                      <p className="text-xs font-semibold text-[#1A2E30] mt-0.5">
                        {currentItem.organization}
                      </p>
                    </div>
                  </div>

                  {/* Platform & Specialty Tags */}
                  <div className="flex flex-wrap items-center gap-2 mb-6">
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-stone-100 text-stone-700 border border-stone-200">
                      Platform: {currentItem.platform}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md bg-[#FFE8DC] text-[#C04020] border border-[#C04020]/20">
                      Verified Retainer
                    </span>
                  </div>
                </div>

                {/* Highlight Metric Card */}
                <div className="bg-white p-4 rounded-xl border border-[#E5DCD5] shadow-2xs">
                  <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-[#2A8080] mb-1">
                    <TrendingUp className="w-3.5 h-3.5" />
                    <span>Key Result Delivered</span>
                  </div>
                  <div className="font-display text-lg sm:text-xl font-bold text-[#1A2E30]">
                    {currentItem.highlightMetric}
                  </div>
                  <div className="text-[11px] text-[#536060] mt-1 line-clamp-1">
                    {currentItem.projectDelivered}
                  </div>
                </div>

              </div>

              {/* Right Column: Star Rating & Detailed Editorial Quote */}
              <div className="lg:col-span-8 flex flex-col justify-between">
                <div>
                  {/* 5-Star Rating Row */}
                  <div className="flex items-center gap-1 mb-4">
                    {[...Array(currentItem.rating)].map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-amber-500 text-amber-500" />
                    ))}
                    <span className="text-xs font-bold text-[#1A2E30] ml-2">
                      5.0 / 5.0 Precision Score
                    </span>
                  </div>

                  {/* The Quote */}
                  <blockquote className="font-display text-lg sm:text-xl lg:text-2xl text-[#1A2E30] font-normal leading-relaxed mb-6 italic">
                    "{currentItem.quote}"
                  </blockquote>
                </div>

                {/* Bottom metadata & CTA */}
                <div className="pt-6 border-t border-[#E5DCD5] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                  <div className="text-xs text-[#536060]">
                    <span className="font-semibold text-[#1A2E30]">Delivered Scope: </span>
                    <span>{currentItem.projectDelivered}</span>
                  </div>

                  {onOpenBooking && (
                    <button
                      type="button"
                      onClick={onOpenBooking}
                      className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#C04020] hover:text-[#9e3217] transition-colors cursor-pointer shrink-0"
                    >
                      <span>Achieve Similar Results</span>
                      <ArrowUpRight className="w-4 h-4" />
                    </button>
                  )}
                </div>

              </div>

            </motion.div>
          </AnimatePresence>
        </motion.div>

        {/* ------------------------------------------------------------- */}
        {/* Pagination Dots Indicator */}
        {/* ------------------------------------------------------------- */}
        <div className="flex items-center justify-center gap-2 mt-8">
          {filteredList.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setCurrentIndex(idx)}
              className={`transition-all duration-200 cursor-pointer rounded-full ${
                currentIndex === idx 
                  ? 'w-8 h-2.5 bg-[#2A8080]' 
                  : 'w-2.5 h-2.5 bg-stone-300 hover:bg-stone-400'
              }`}
              aria-label={`Jump to review ${idx + 1} by ${item.name}`}
            />
          ))}
        </div>

        {/* ------------------------------------------------------------- */}
        {/* Social Proof Stats Bar Below Carousel */}
        {/* ------------------------------------------------------------- */}
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="mt-14 pt-10 border-t border-[#E5DCD5] grid grid-cols-2 md:grid-cols-4 gap-6 text-center"
        >
          <motion.div 
            whileHover={{ y: -3, transition: { duration: 0.2 } }}
            className="p-4 bg-stone-50/70 rounded-xl border border-stone-200 shadow-2xs hover:shadow-sm transition-shadow"
          >
            <span className="font-display text-2xl sm:text-3xl font-bold text-[#1A2E30] block tabular-nums">
              100%
            </span>
            <span className="text-xs text-[#536060] font-medium mt-0.5 block">
              On-Time SLA Delivery
            </span>
          </motion.div>

          <motion.div 
            whileHover={{ y: -3, transition: { duration: 0.2 } }}
            className="p-4 bg-stone-50/70 rounded-xl border border-stone-200 shadow-2xs hover:shadow-sm transition-shadow"
          >
            <span className="font-display text-2xl sm:text-3xl font-bold text-[#2A8080] block tabular-nums">
              98%
            </span>
            <span className="text-xs text-[#536060] font-medium mt-0.5 block">
              Monthly Retainer Renewal
            </span>
          </motion.div>

          <motion.div 
            whileHover={{ y: -3, transition: { duration: 0.2 } }}
            className="p-4 bg-stone-50/70 rounded-xl border border-stone-200 shadow-2xs hover:shadow-sm transition-shadow"
          >
            <span className="font-display text-2xl sm:text-3xl font-bold text-[#C04020] block tabular-nums">
              150+
            </span>
            <span className="text-xs text-[#536060] font-medium mt-0.5 block">
              Active Creators &amp; Brands
            </span>
          </motion.div>

          <motion.div 
            whileHover={{ y: -3, transition: { duration: 0.2 } }}
            className="p-4 bg-stone-50/70 rounded-xl border border-stone-200 shadow-2xs hover:shadow-sm transition-shadow"
          >
            <span className="font-display text-2xl sm:text-3xl font-bold text-[#D97706] block tabular-nums">
              88.5M+
            </span>
            <span className="text-xs text-[#536060] font-medium mt-0.5 block">
              Client Views Generated
            </span>
          </motion.div>
        </motion.div>
            </motion.div>
          )}
        </AnimatePresence>

      </div>
    </section>
  );
};
