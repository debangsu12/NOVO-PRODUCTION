import React, { useState, useId } from 'react';
import { 
  ChevronDown, 
  HelpCircle, 
  DollarSign, 
  Clock, 
  Film, 
  ShieldCheck, 
  ArrowUpRight,
  Sparkles,
  MessageSquare,
  Search,
  CheckCircle2
} from 'lucide-react';

interface FAQItem {
  id: string;
  category: 'pricing' | 'workflow' | 'services' | 'rights';
  question: string;
  answer: string;
  keyHighlight?: string;
}

const FAQS: FAQItem[] = [
  {
    id: 'faq-1',
    category: 'pricing',
    question: 'How is pricing structured across the Novo Productions catalogue?',
    answer: 'All catalogue pricing is listed transparently in Indian Rupees (INR). Most services, packs, single software tools, and print products use fixed catalogue rates with listed discounts, Photo Editing (SV9CP0H1) bills ₹50 per group of up to 4 images, Video Editing services scale based on total clip duration (doubling the base rate above 300 seconds before applying the 20% discount), and custom Print & Service items marked "Price on request" are quoted per specification.',
    keyHighlight: 'Photo Editing (up to 4 images/unit), Video duration rules, and INR catalogue pricing are calculated automatically.'
  },
  {
    id: 'faq-2',
    category: 'pricing',
    question: 'Are there any hidden checkout fees on storefront orders?',
    answer: 'Zero hidden checkout fees. Your cart and checkout summary clearly display the Original Price, applicable item and coupon discounts, and Final Payable Total. Server-side verification recalculates every image count and clip duration at checkout so totals always match your quote.',
    keyHighlight: 'Server-verified itemized INR receipts with zero surprise fees.'
  },
  {
    id: 'faq-3',
    category: 'pricing',
    question: 'How do items marked "Price on request" work?',
    answer: 'Custom physical printing items with variable sizing, stock, or volume specifications show "Price on request" and disable online Add to Cart on the storefront. Contact our team directly via inquiry or WhatsApp to confirm specifications and receive an official quote billed through Novo Invoice Studio.',
    keyHighlight: 'Request a custom quote directly for variable-spec print items.'
  },
  {
    id: 'faq-4',
    category: 'workflow',
    question: 'How is delivery timing scheduled for an order?',
    answer: 'Delivery timelines depend on project scope, footage duration, and asset readiness, and are confirmed directly in your project brief after order placement. You can review your order status anytime using the Track Order dialog.',
    keyHighlight: 'Delivery milestones are confirmed clearly in your project brief.'
  },
  {
    id: 'faq-5',
    category: 'workflow',
    question: 'How do we transfer raw video files, stream VODs, and large assets?',
    answer: 'You can use the native Google Workspace Hub right here on this website to link or select files from Google Drive, or share transfer links from your preferred cloud storage when submitting your brief.',
    keyHighlight: 'Direct Google Drive & Google Picker integration supported in-app.'
  },
  {
    id: 'faq-6',
    category: 'workflow',
    question: 'How does review feedback work during production?',
    answer: 'We collect consolidated timestamped notes or document comments via shared preview links so editors can apply requested adjustments cleanly against your brief.',
    keyHighlight: 'Clear timestamped review notes minimize communication friction.'
  },
  {
    id: 'faq-7',
    category: 'services',
    question: 'What specific editing techniques do you use to maximize YouTube retention?',
    answer: 'We construct every video using psychological pacing principles: high-stakes cold opens within the first 2.5 seconds, elimination of verbal dead air, dynamic kinetic zooms on emotional punchlines, layered directional sound effects (risers, whooshes, vinyl stops), pattern interrupts every 8–12 seconds, and seamless loop endings to trigger immediate re-watches.',
    keyHighlight: 'Retention curves consistently outperform baseline cuts by 35% to 70%.'
  },
  {
    id: 'faq-8',
    category: 'services',
    question: 'Can you turn widescreen 16:9 twitch streams into high-converting 9:16 Shorts?',
    answer: 'Yes, vertical conversion is one of our flagship capabilities. We do not simply slap black bars or blurred backgrounds onto your footage. We dynamically reframe player facecams, track gameplay action with artificial keyframe pans, insert custom gaming UI overlays, and generate styled animated subtitles that sync to audio cadence.',
    keyHighlight: 'Includes dynamic facecam reframing and synced animated subtitles.'
  },
  {
    id: 'faq-9',
    category: 'services',
    question: 'How do you handle photo retouching? Will skin look artificial or plastic?',
    answer: 'Never. Novo Production follows editorial frequency separation and micro-dodge & burn techniques. We meticulously correct blemishes, balance skin discoloration, and smooth tonal transitions while preserving 100% of natural skin pores and textures. The result is magazine-quality realism without that uncanny blur.',
    keyHighlight: 'Natural pore preservation with high-end frequency separation.'
  },
  {
    id: 'faq-10',
    category: 'rights',
    question: 'Do I own all rights to the finished videos and edited assets?',
    answer: 'Yes, 100%. Upon final project delivery and balance settlement, full intellectual property and commercial copyright transfer to you or your company. You are free to monetize across YouTube, Twitch, TikTok, Meta, and broadcast without paying ongoing creator royalties.',
    keyHighlight: 'Complete commercial copyright and ownership transfer upon delivery.'
  }
];

interface FAQSectionProps {
  onOpenBooking?: () => void;
}

export const FAQSection: React.FC<FAQSectionProps> = ({ onOpenBooking }) => {
  const [openIds, setOpenIds] = useState<string[]>(['faq-1', 'faq-4']);
  const [activeCategory, setActiveCategory] = useState<'all' | 'pricing' | 'workflow' | 'services' | 'rights'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const baseId = useId();

  // Filter items based on category and search query
  const filteredFaqs = FAQS.filter((item) => {
    const matchesCategory = activeCategory === 'all' || item.category === activeCategory;
    const matchesSearch = searchQuery.trim() === '' || 
      item.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.answer.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (item.keyHighlight && item.keyHighlight.toLowerCase().includes(searchQuery.toLowerCase()));
    return matchesCategory && matchesSearch;
  });

  const toggleAccordion = (id: string) => {
    setOpenIds((prev) => 
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleExpandAll = () => {
    setOpenIds(filteredFaqs.map((f) => f.id));
  };

  const handleCollapseAll = () => {
    setOpenIds([]);
  };

  return (
    <section id="faq" className="py-20 lg:py-24 bg-white dark:bg-[#090D14] border-b border-slate-200 dark:border-slate-800 relative">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        {/* Section Header */}
        <div className="flex flex-col lg:flex-row lg:items-end justify-between mb-12 gap-6">
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-[0.2em] text-[#2A8080] mb-2.5 bg-[#E6F4F1] px-3 py-1 rounded-full border border-[#2A8080]/20">
              <HelpCircle className="w-3.5 h-3.5" />
              <span>Transparent Agency Answers</span>
            </div>
            <h2 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold text-[#1A2E30] tracking-tight leading-tight">
              Frequently Asked Questions
            </h2>
            <p className="text-base sm:text-lg text-[#536060] mt-3 leading-relaxed">
              Clear, honest answers about our post-production timelines, pricing structures, footage transfers, and creative retention workflows.
            </p>
          </div>

          {/* Quick Action Buttons */}
          <div className="shrink-0 flex items-center gap-2">
            <button
              type="button"
              onClick={handleExpandAll}
              className="px-3 py-1.5 text-xs font-semibold text-stone-600 hover:text-[#1A2E30] bg-white rounded-lg border border-[#E5DCD5] hover:border-stone-400 transition-colors cursor-pointer"
            >
              Expand All
            </button>
            <button
              type="button"
              onClick={handleCollapseAll}
              className="px-3 py-1.5 text-xs font-semibold text-stone-600 hover:text-[#1A2E30] bg-white rounded-lg border border-[#E5DCD5] hover:border-stone-400 transition-colors cursor-pointer"
            >
              Collapse All
            </button>
          </div>
        </div>

        {/* Search & Category Filter Bar */}
        <div className="bg-white p-4 rounded-2xl border border-[#E5DCD5] shadow-xs mb-8 flex flex-col md:flex-row items-center justify-between gap-4">
          
          {/* Category Filter Pills */}
          <div className="flex flex-wrap items-center gap-1.5 w-full md:w-auto">
            <button
              type="button"
              onClick={() => setActiveCategory('all')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
                activeCategory === 'all'
                  ? 'bg-[#1A2E30] text-white shadow-2xs'
                  : 'text-[#536060] hover:bg-stone-100 hover:text-[#1A2E30]'
              }`}
            >
              All Questions ({FAQS.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('pricing')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                activeCategory === 'pricing'
                  ? 'bg-[#2A8080] text-white shadow-2xs'
                  : 'text-[#536060] hover:bg-stone-100 hover:text-[#1A2E30]'
              }`}
            >
              <DollarSign className="w-3.5 h-3.5" />
              <span>Pricing &amp; Retainers</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('workflow')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                activeCategory === 'workflow'
                  ? 'bg-[#C04020] text-white shadow-2xs'
                  : 'text-[#536060] hover:bg-stone-100 hover:text-[#1A2E30]'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>Workflow &amp; Turnaround</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('services')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                activeCategory === 'services'
                  ? 'bg-[#D97706] text-white shadow-2xs'
                  : 'text-[#536060] hover:bg-stone-100 hover:text-[#1A2E30]'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>Gaming, Dating &amp; Photo</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveCategory('rights')}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer inline-flex items-center gap-1.5 ${
                activeCategory === 'rights'
                  ? 'bg-[#1A2E30] text-white shadow-2xs'
                  : 'text-[#536060] hover:bg-stone-100 hover:text-[#1A2E30]'
              }`}
            >
              <ShieldCheck className="w-3.5 h-3.5" />
              <span>Copyright &amp; Rights</span>
            </button>
          </div>

          {/* Quick Search Input */}
          <div className="relative w-full md:w-64">
            <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search questions or keywords..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-stone-50 hover:bg-stone-100/80 focus:bg-white rounded-lg border border-[#E5DCD5] focus:outline-[#2A8080] transition-colors"
            />
          </div>

        </div>

        {/* ------------------------------------------------------------- */}
        {/* ACCORDION FAQ CONTAINER */}
        {/* ------------------------------------------------------------- */}
        {filteredFaqs.length === 0 ? (
          <div className="p-12 text-center bg-white rounded-2xl border border-[#E5DCD5]">
            <HelpCircle className="w-8 h-8 text-stone-400 mx-auto mb-3" />
            <p className="font-display text-lg font-bold text-[#1A2E30]">No matching questions found</p>
            <p className="text-xs text-[#536060] mt-1">Try clearing your search query or selecting another category.</p>
            <button
              type="button"
              onClick={() => { setSearchQuery(''); setActiveCategory('all'); }}
              className="mt-4 px-4 py-2 text-xs font-bold uppercase tracking-wider text-[#2A8080] bg-[#E6F4F1] hover:bg-[#d5eee9] rounded-lg transition-colors cursor-pointer"
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="space-y-3.5">
            {filteredFaqs.map((faq, index) => {
              const isOpen = openIds.includes(faq.id);
              const headerId = `${baseId}-header-${faq.id}`;
              const panelId = `${baseId}-panel-${faq.id}`;

              return (
                <div
                  key={faq.id}
                  className={`bg-white rounded-xl border transition-all duration-200 overflow-hidden ${
                    isOpen 
                      ? 'border-[#2A8080] shadow-sm' 
                      : 'border-[#E5DCD5] hover:border-stone-400'
                  }`}
                >
                  {/* Accordion Header / Button */}
                  <button
                    type="button"
                    id={headerId}
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    onClick={() => toggleAccordion(faq.id)}
                    className="w-full p-5 sm:p-6 text-left flex items-start justify-between gap-4 cursor-pointer select-none focus:outline-none focus-visible:bg-stone-50"
                  >
                    <div className="flex items-start gap-3.5 sm:gap-4 flex-1">
                      <span className="font-mono text-xs font-bold text-[#2A8080] bg-[#E6F4F1] w-6 h-6 rounded-md flex items-center justify-center shrink-0 mt-0.5">
                        {String(index + 1).padStart(2, '0')}
                      </span>
                      <span className="font-display text-base sm:text-lg font-bold text-[#1A2E30] leading-snug">
                        {faq.question}
                      </span>
                    </div>

                    <div className={`p-1 rounded-full text-stone-500 transition-transform duration-200 shrink-0 ${isOpen ? 'rotate-180 text-[#2A8080]' : ''}`}>
                      <ChevronDown className="w-5 h-5" />
                    </div>
                  </button>

                  {/* Accordion Panel Content */}
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={headerId}
                    className={`transition-all duration-300 ease-in-out ${
                      isOpen ? 'max-h-[600px] opacity-100' : 'max-h-0 opacity-0 pointer-events-none'
                    }`}
                  >
                    <div className="px-5 sm:px-6 pb-6 pt-1 text-xs sm:text-sm text-[#536060] leading-relaxed border-t border-stone-100 mt-1">
                      <p className="mt-3 text-[#536060]">
                        {faq.answer}
                      </p>

                      {faq.keyHighlight && (
                        <div className="mt-4 p-3 bg-[#FFF5F0] rounded-lg border border-[#FFE8DC] flex items-center gap-2.5 text-xs font-semibold text-[#1A2E30]">
                          <CheckCircle2 className="w-4 h-4 text-[#2A8080] shrink-0" />
                          <span>{faq.keyHighlight}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* BOTTOM HELP BANNER & DIRECT CONTACT CALLOUT */}
        {/* ------------------------------------------------------------- */}
        <div className="mt-12 bg-white rounded-2xl p-6 sm:p-8 border border-[#E5DCD5] shadow-xs flex flex-col sm:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 rounded-xl bg-[#E6F4F1] text-[#2A8080] flex items-center justify-center shrink-0">
              <MessageSquare className="w-6 h-6" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-[#1A2E30]">
                Still have questions regarding your project?
              </h3>
              <p className="text-xs text-[#536060] mt-0.5">
                Share your footage details or scope requirements to receive a tailored quote.
              </p>
            </div>
          </div>

          {onOpenBooking && (
            <button
              type="button"
              onClick={onOpenBooking}
              className="px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white bg-[#C04020] hover:bg-[#9e3217] rounded-lg shadow-sm hover:shadow transition-all inline-flex items-center gap-2 cursor-pointer shrink-0"
            >
              <span>Ask a Specific Question</span>
              <ArrowUpRight className="w-4 h-4" />
            </button>
          )}
        </div>

      </div>
    </section>
  );
};
