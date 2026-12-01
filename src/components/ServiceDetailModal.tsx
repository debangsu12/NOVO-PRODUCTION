import React, { useEffect, useState } from 'react';
import { X, Info, Sparkles, ArrowRight, Plus, Check, Lock } from 'lucide-react';
import { ServiceItem } from '../types/service';
import { ClapperboardMark } from './Logo';
import { useCart } from '../context/CartContext';
import { dispatchCartAddAnimation } from './FloatingCartBadgePortal';
import {
  PRODUCT_CATALOG,
  findRenewedCatalogProduct,
  stripCatalogCodePrefix,
  formatINR,
} from '../data/productsData';

interface ServiceDetailModalProps {
  service: ServiceItem | null;
  onClose: () => void;
  onBookPackage: (service: ServiceItem) => void;
}

export const ServiceDetailModal: React.FC<ServiceDetailModalProps> = ({
  service,
  onClose,
  onBookPackage,
}) => {
  const { addToCart } = useCart();
  const [isAdded, setIsAdded] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    if (service) {
      document.body.style.overflow = 'hidden';
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => {
      document.body.style.overflow = 'unset';
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [service, onClose]);

  if (!service) return null;

  const serviceCode = stripCatalogCodePrefix((service as ServiceItem & { code?: string }).code || service.id || '');
  const matchedProduct =
    findRenewedCatalogProduct(serviceCode) ||
    PRODUCT_CATALOG.find(
      (p) =>
        stripCatalogCodePrefix(p.code) === serviceCode ||
        p.name.toLowerCase() === service.title.toLowerCase()
    );

  const isPriceNotSet = Boolean(matchedProduct?.priceNotSet);
  const originalPrice = matchedProduct ? matchedProduct.cost : service.originalPriceINR;
  const finalPrice = matchedProduct ? matchedProduct.sale : service.salePriceINR;
  const isPriceMissing = !isPriceNotSet && (originalPrice <= 0 || finalPrice <= 0);
  const isCartBlocked = isPriceNotSet || isPriceMissing;
  const canAddToCart = Boolean(matchedProduct && matchedProduct.storefrontVisible && !isCartBlocked);
  const discountPct = !isCartBlocked ? (matchedProduct ? matchedProduct.discountPct : service.discountPercentage) : null;
  const savings = !isCartBlocked ? Math.max(0, originalPrice - finalPrice) : 0;

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-xl flex items-center justify-center p-4 sm:p-6 animate-in fade-in duration-200"
      role="dialog"
      aria-modal="true"
      aria-labelledby="modal-service-title"
      onClick={onClose}
    >
      <div
        className="relative bg-white/95 dark:bg-[#0F172A]/95 backdrop-blur-2xl border border-white/60 dark:border-white/10 shadow-[0_20px_60px_0_rgba(31,38,135,0.14)] rounded-3xl max-w-2xl w-full overflow-hidden text-left animate-in zoom-in-95 duration-200 my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Bar */}
        <div className="bg-slate-50/70 dark:bg-slate-900/60 border-b border-slate-200/60 dark:border-slate-800/80 p-6 pr-14 relative">
          <div className="flex items-center gap-2.5 mb-2.5 flex-wrap">
            <ClapperboardMark size={22} />
            {matchedProduct?.code && (
              <span className="font-mono text-[10px] font-bold text-slate-700 dark:text-slate-200 bg-slate-200/70 dark:bg-slate-800 px-2 py-0.5 rounded">
                {matchedProduct.code}
              </span>
            )}
            <span className="text-[10px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-300 bg-teal-500/10 px-2.5 py-0.5 rounded-full border border-teal-500/20">
              {matchedProduct?.category || service.categoryLabel}
            </span>
            {isPriceNotSet ? (
              <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300 bg-amber-500/15 px-2.5 py-0.5 rounded-full">
                Price on request
              </span>
            ) : !isPriceMissing && discountPct && discountPct > 0 ? (
              <span className="text-[10px] font-semibold text-orange-600 dark:text-orange-400 bg-orange-500/15 px-2.5 py-0.5 rounded-full border border-orange-500/25">
                {discountPct}% OFF
              </span>
            ) : null}
          </div>

          <h3 id="modal-service-title" className="font-sans font-bold text-2xl sm:text-3xl text-[#0F172A] dark:text-[#F8FAFC] leading-tight">
            {matchedProduct?.name || service.title}
          </h3>

          <button
            onClick={onClose}
            aria-label="Close dialog"
            className="absolute top-5 right-5 w-8 h-8 rounded-full bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-300 flex items-center justify-center transition-all cursor-pointer shadow-xs hover:scale-105 active:scale-95"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-5 max-h-[65vh] overflow-y-auto">
          {service.image && (
            <div className="rounded-2xl overflow-hidden border border-slate-200/60 dark:border-slate-800/80 aspect-16/9 w-full bg-slate-100 dark:bg-slate-900">
              <img
                src={service.image}
                alt={service.title}
                className="w-full h-full object-cover"
                loading="lazy"
                decoding="async"
                width={800}
                height={450}
                referrerPolicy="no-referrer"
              />
            </div>
          )}

          {/* Price Box */}
          <div className="bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/80 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            {isPriceNotSet ? (
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Pricing</p>
                <p className="font-sans text-xl font-extrabold text-amber-600 dark:text-amber-400 mt-0.5">
                  Price on request
                </p>
              </div>
            ) : isPriceMissing ? (
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Pricing</p>
                <p className="font-sans text-xl font-extrabold text-rose-600 dark:text-rose-400 mt-0.5">
                  Price unavailable
                </p>
              </div>
            ) : (
              <div>
                <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">Catalog Pricing</p>
                <div className="flex items-baseline gap-2.5 mt-0.5 flex-wrap">
                  <span className="font-mono text-2xl sm:text-3xl font-extrabold text-[#1A1D20] dark:text-white tabular-nums">
                    {matchedProduct?.pricingRule === 'photo_per_4'
                      ? `Rs ${Math.round(finalPrice)} per up to 4 images`
                      : formatINR(finalPrice)}
                  </span>
                  {savings > 0 && (
                    <span className="text-sm text-slate-400 line-through tabular-nums font-mono">
                      {formatINR(originalPrice)}
                    </span>
                  )}
                  {savings > 0 && discountPct && discountPct > 0 && (
                    <span className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                      ({discountPct}% OFF)
                    </span>
                  )}
                </div>
              </div>
            )}

            <div className="text-xs text-slate-600 dark:text-slate-300 sm:text-right">
              <span className="font-semibold text-[#1A1D20] dark:text-white block">Category</span>
              <span className="text-slate-500 dark:text-slate-400">
                {matchedProduct?.category || service.categoryLabel}
              </span>
            </div>
          </div>

          {/* About this product */}
          <div className="space-y-2.5">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              About this product
            </h4>
            <div className="space-y-2.5">
              {(matchedProduct?.bio || service.description)
                .split(/\n\n+/)
                .map((para) => para.trim())
                .filter(Boolean)
                .map((para, idx) => (
                  <p key={idx} className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                    {para}
                  </p>
                ))}
            </div>
          </div>

          {/* What you get */}
          {(Boolean(matchedProduct?.whatYouGet?.length) ||
            matchedProduct?.pricingRule === 'photo_per_4' ||
            matchedProduct?.pricingRule === 'video_over_300s') && (
            <div className="p-4 rounded-2xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800/80 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                What you get
              </h4>
              {matchedProduct?.whatYouGet && matchedProduct.whatYouGet.length > 0 && (
                <ul className="space-y-1.5 text-sm text-slate-700 dark:text-slate-300">
                  {matchedProduct.whatYouGet.map((bullet, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-teal-600 dark:bg-teal-400 shrink-0" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              )}
              {matchedProduct?.pricingRule === 'photo_per_4' && (
                <p className="text-xs font-medium text-teal-700 dark:text-teal-300 pt-1">
                  Each unit covers up to 4 images.
                </p>
              )}
              {matchedProduct?.pricingRule === 'video_over_300s' && (
                <p className="text-xs font-medium text-teal-700 dark:text-teal-300 pt-1">
                  Videos longer than 5 minutes in total cost double.
                </p>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="bg-slate-50/70 dark:bg-slate-900/60 border-t border-slate-200/60 dark:border-slate-800/80 p-5 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold rounded-full text-slate-600 dark:text-slate-300 hover:text-[#1A1D20] dark:hover:text-white bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700 transition-all cursor-pointer shadow-xs"
          >
            Close Details
          </button>

          <div className="flex items-center gap-2">
            {canAddToCart && matchedProduct ? (
              <button
                onClick={(e) => {
                  addToCart(matchedProduct, 1);
                  dispatchCartAddAnimation(e, '+1', matchedProduct.code);
                  setIsAdded(true);
                  setTimeout(() => setIsAdded(false), 2000);
                }}
                className={`px-4 py-2 text-xs font-bold rounded-full transition-all inline-flex items-center gap-1.5 cursor-pointer shadow-xs ${
                  isAdded
                    ? 'bg-emerald-600 text-white'
                    : 'bg-teal-50 dark:bg-teal-950/40 text-teal-700 dark:text-teal-300 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-500/30'
                }`}
              >
                {isAdded ? <Check className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
                <span>{isAdded ? 'Added to Cart' : 'Add to Cart'}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled
                className="px-4 py-2 text-xs font-bold rounded-full bg-stone-200 dark:bg-slate-800 text-stone-500 dark:text-slate-400 inline-flex items-center gap-1.5 cursor-not-allowed opacity-70"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>{isPriceNotSet ? 'Price on request' : 'Price unavailable'}</span>
              </button>
            )}

            <button
              onClick={() => onBookPackage(service)}
              className="px-5 py-2 text-xs font-semibold rounded-full text-white bg-teal-600 hover:bg-teal-700 transition-all inline-flex items-center gap-2 shadow-md shadow-teal-600/25 cursor-pointer"
            >
              <span>Request / Book</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
