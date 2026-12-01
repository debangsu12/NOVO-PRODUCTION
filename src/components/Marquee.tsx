import React from 'react';

export const Marquee: React.FC = () => {
  const highlights = [
    'Viral Dating Concepts',
    'Editorial Photo Retouching',
    '4K 60FPS Gaming Edits',
    'High-Retention 3-Sec Hooks',
    'Frame-Accurate Foley & SFX',
    'Licensed Emotion-Matched BMG',
    'Photorealistic 3D Modeling & CGI',
    'CMYK Press-Ready Publishing',
    'Transparent INR Pricing'
  ];

  return (
    <section className="bg-[#111419] dark:bg-[#0f1217] py-3.5 overflow-hidden border-y border-stone-200/80 dark:border-white/10 relative" aria-label="Brand highlights ticker">
      <div className="animate-marquee flex items-center gap-8 whitespace-nowrap">
        {/* First set */}
        {highlights.map((item, idx) => (
          <div key={`h1-${idx}`} className="flex items-center gap-8 text-xs font-bold uppercase tracking-[0.18em] text-[#f3f4f6]">
            <span>{item}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" aria-hidden="true" />
          </div>
        ))}
        {/* Second set for infinite seamless loop */}
        {highlights.map((item, idx) => (
          <div key={`h2-${idx}`} className="flex items-center gap-8 text-xs font-bold uppercase tracking-[0.18em] text-[#f3f4f6]">
            <span>{item}</span>
            <span className="w-1.5 h-1.5 rounded-full bg-red-500 shrink-0" aria-hidden="true" />
          </div>
        ))}
      </div>
      <div className="red-accent-line absolute bottom-0 left-0 w-full opacity-40" />
    </section>
  );
};
