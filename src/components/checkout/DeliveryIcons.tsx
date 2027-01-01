import React from 'react';
import { Camera, Film, Gamepad2, Package, Sparkles } from 'lucide-react';

export function DeliveryMethodSvg({ code, className = 'w-8 h-8' }: { code: string; className?: string }) {
  switch (code) {
    case 'pendrive':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <rect x="11" y="4" width="14" height="9" rx="2" stroke="currentColor" strokeWidth="2" />
          <path d="M15 7.5V9.5M21 7.5V9.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          <rect x="9" y="13" width="18" height="19" rx="4" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2" />
          <circle cx="18" cy="22.5" r="2.5" fill="currentColor" />
        </svg>
      );
    case 'google_drive':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path d="M14 6H22L31 21L27 29H9L5 21L14 6Z" fill="currentColor" fillOpacity="0.14" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M14 6L22 21H31M9 29L18 14L27 29" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
        </svg>
      );
    case 'terabox':
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <path
            d="M11 27H25.5C28.5 27 31 24.6 31 21.6C31 18.9 29 16.6 26.3 16.2C25.4 11.5 21.3 8 16.4 8C11.1 8 6.8 12.1 6.5 17.3C4.5 18.2 3.5 20.1 3.5 22.2C3.5 24.9 6.8 27 11 27Z"
            fill="currentColor"
            fillOpacity="0.14"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <path d="M15 17H21M18 17V24" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'normal_sharing':
    default:
      return (
        <svg viewBox="0 0 36 36" fill="none" className={className} aria-hidden="true">
          <circle cx="9.5" cy="18" r="3.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="2" />
          <circle cx="25.5" cy="9.5" r="3.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="2" />
          <circle cx="25.5" cy="26.5" r="3.5" fill="currentColor" fillOpacity="0.16" stroke="currentColor" strokeWidth="2" />
          <path d="M12.7 16.3L22.3 11.2M12.7 19.7L22.3 24.8" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
}

export function CartCategoryIcon({ category, pricingRule }: { category?: string; pricingRule?: string }) {
  const c = String(category || '').toLowerCase();
  if (pricingRule === 'photo_per_4' || c.includes('photo')) {
    return <Camera className="w-4 h-4 text-teal-400" />;
  }
  if (pricingRule === 'video_over_300s' || c.includes('gaming')) {
    return <Gamepad2 className="w-4 h-4 text-amber-400" />;
  }
  if (c.includes('video') || c.includes('edit') || c.includes('production')) {
    return <Film className="w-4 h-4 text-sky-400" />;
  }
  if (c.includes('bundle') || c.includes('offer') || c.includes('pack')) {
    return <Package className="w-4 h-4 text-orange-400" />;
  }
  return <Sparkles className="w-4 h-4 text-teal-400" />;
}
