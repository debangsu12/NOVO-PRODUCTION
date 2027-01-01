import React, { useState } from 'react';
import { Logo } from './Logo';
import { ThemeSwitcher } from './ThemeSwitcher';
import { ShieldCheck, Lock, Film } from 'lucide-react';
import { NoticeModal } from './NoticeModal';

interface FooterProps {
  onSelectServiceLink: (serviceId: string) => void;
  onOpenCustomerPortal?: () => void;
  onOpenAdminPortal?: () => void;
}

export const Footer: React.FC<FooterProps> = ({
  onSelectServiceLink,
  onOpenCustomerPortal,
  onOpenAdminPortal,
}) => {
  const [noticeOpen, setNoticeOpen] = useState(false);
  return (
    <footer className="bg-[#0F172A] text-slate-300 border-t border-slate-800 py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-white/10">
          
          {/* Brand Col */}
          <div className="md:col-span-5">
            <a href="#top" className="inline-block text-white mb-5 focus-visible:outline-teal-500 group transition-transform hover:scale-[1.02]">
              <Logo variant="horizontal" theme="dark" iconSize={44} />
            </a>
            <p className="text-sm text-gray-400 max-w-sm leading-relaxed mb-4">
              High-impact media agency founded by Debangsu Chakraborty. Specialized post-production, viral dating concepts, photo retouching, and gaming video editing engineered for algorithmic retention.
            </p>
            <div className="space-y-1 text-xs text-gray-400 mb-4">
              <p className="text-white/90 font-medium">Telco Colony Outer Road, K2/53, Jamshedpur, Jharkhand - 831004</p>
              <p>Direct: <a href="mailto:debangsuchakraborty382@gmail.com" className="hover:text-teal-300 transition-colors text-slate-300">debangsuchakraborty382@gmail.com</a> · <a href="tel:+918986729644" className="hover:text-teal-300 transition-colors text-slate-300">+91 8986729644</a></p>
            </div>

            {/* Official 'Verified Secure' Trust Badge */}
            <div className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-xl bg-slate-900/90 border border-emerald-500/40 text-emerald-300 text-xs shadow-inner">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="flex items-center gap-1.5 font-bold tracking-wide">
                <span>Verified Secure</span>
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              </div>
              <span className="text-[11px] text-slate-400 border-l border-slate-700 pl-2 font-mono">
                TLS 1.3 · Zero-Trust Privacy
              </span>
            </div>
          </div>

          {/* Quick Links */}
          <div className="md:col-span-3">
            <h4 className="text-xs font-bold uppercase tracking-widest text-white mb-4">
              Navigation
            </h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <a href="#services" className="hover:text-teal-300 transition-colors">
                  Core 3 Pillars
                </a>
              </li>
              <li>
                <a href="#impact" className="hover:text-teal-300 transition-colors text-amber-400 font-semibold">
                  Key Impact &amp; Growth Metrics
                </a>
              </li>
              <li>
                <a href="#services" className="hover:text-teal-300 transition-colors">
                  Complete Catalog (17+ Services)
                </a>
              </li>
              <li>
                <a href="#about" className="hover:text-teal-300 transition-colors">
                  Founder &amp; Story
                </a>
              </li>
              <li>
                <a href="#standards" className="hover:text-teal-300 transition-colors">
                  Agency Commitments
                </a>
              </li>
              <li>
                <a href="#testimonials" className="hover:text-teal-300 transition-colors">
                  Client Testimonials
                </a>
              </li>
              <li>
                <a href="#faq" className="hover:text-teal-300 transition-colors">
                  Common Questions (FAQ)
                </a>
              </li>
              <li>
                <a href="#contact" className="hover:text-teal-300 transition-colors">
                  Book Consultation
                </a>
              </li>
              {onOpenCustomerPortal && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenCustomerPortal}
                    className="hover:text-teal-300 transition-colors text-teal-400 font-semibold text-left cursor-pointer"
                  >
                    Customer Account &amp; Support
                  </button>
                </li>
              )}
              {onOpenAdminPortal && (
                <li>
                  <button
                    type="button"
                    onClick={onOpenAdminPortal}
                    className="hover:text-amber-300 transition-colors text-amber-400/90 font-semibold text-left cursor-pointer"
                  >
                    Staff &amp; Admin Portal (/admin)
                  </button>
                </li>
              )}
            </ul>
          </div>

          {/* Key Offerings Quick Jump */}
          <div className="md:col-span-4">
            <h4 className="text-xs font-bold uppercase tracking-widest text-white mb-4">
              Featured Pillars
            </h4>
            <ul className="space-y-2.5 text-xs">
              <li>
                <button
                  onClick={() => onSelectServiceLink('content-suggestion')}
                  className="hover:text-teal-300 transition-colors text-left"
                >
                  Content Suggestion (Dating Focus)
                </button>
              </li>
              <li>
                <button
                  onClick={() => onSelectServiceLink('photo-editing')}
                  className="hover:text-teal-300 transition-colors text-left"
                >
                  Photo Editing &amp; Skin Retouching
                </button>
              </li>
              <li>
                <button
                  onClick={() => onSelectServiceLink('gaming-video-editing')}
                  className="hover:text-teal-300 transition-colors text-left"
                >
                  Gaming Video Editing (4K 60FPS)
                </button>
              </li>
              <li>
                <button
                  onClick={() => onSelectServiceLink('3d-animation')}
                  className="hover:text-teal-300 transition-colors text-left"
                >
                  3D Animation &amp; CGI Motion
                </button>
              </li>
              <li>
                <button
                  onClick={() => onSelectServiceLink('sfx-editing')}
                  className="hover:text-teal-300 transition-colors text-left"
                >
                  SFX &amp; Foley Sound Design
                </button>
              </li>
            </ul>
          </div>

        </div>

        {/* Bottom Legal Row & Theme Switcher */}
        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-gray-500">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4 text-center sm:text-left">
            <p>© 2026 Novo Production. All rights reserved. Designed for Debangsu Chakraborty.</p>
            <span className="hidden sm:inline text-gray-700">·</span>
            <span className="inline-flex items-center gap-1.5 text-emerald-400 font-mono text-[11px]">
              <Lock className="w-3 h-3" />
              Verified Secure Architecture
            </span>
          </div>
          
          <div className="flex flex-wrap items-center gap-4 sm:gap-6">
            <button
              type="button"
              onClick={() => {
                sessionStorage.removeItem('novo_preloader_seen');
                window.dispatchEvent(new CustomEvent('novo-replay-preloader'));
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-800/80 hover:bg-[#FF3B30] text-slate-300 hover:text-white border border-slate-700 hover:border-[#FF3B30] font-mono text-[11px] font-semibold transition-all cursor-pointer shadow-sm group active:scale-95"
              title="Replay 10 to 15-second intro video showcase"
            >
              <Film className="w-3 h-3 text-[#FF3B30] group-hover:text-white transition-colors" />
              <span>Replay Intro Video (12s)</span>
            </button>
            <div className="flex items-center gap-2">
              <span className="text-gray-400 font-medium">Theme:</span>
              <ThemeSwitcher variant="segmented" />
            </div>
            <button
              type="button"
              onClick={() => setNoticeOpen(true)}
              className="hover:text-teal-300 text-slate-300 underline underline-offset-4 transition-colors cursor-pointer"
            >
              Terms &amp; Privacy
            </button>
          </div>
        </div>

      </div>
      <NoticeModal isOpen={noticeOpen} onClose={() => setNoticeOpen(false)} />
    </footer>
  );
};
