import React from 'react';
import {
  Check,
  Copy,
  Download,
  FileText,
  Mail,
  Sparkles,
  Tag,
  Truck,
} from 'lucide-react';
import { formatNoCommaRupees, formatSignedRoundOff } from '../../data/productsData';

export interface SummaryQuote {
  grossSubtotal: number;
  catalogDiscount: number;
  saleSubtotal: number;
  couponCode: string;
  couponDiscount: number;
  netAfterCoupon: number;
  transactionAmount?: number;
  serviceFee: number;
  serviceFeeCode?: string;
  serviceChargeEnabled?: boolean;
  serviceChargePercent?: number;
  serviceChargeCap?: number;
  serviceChargeNotice?: string;
  shippingCharge: number;
  deliveryMethodName?: string;
  deliveryOptionLabel?: string;
  roundOff: number;
  finalTotal: number;
  novoCredits: number;
}

interface Props {
  quote: SummaryQuote;
  hasConfirmedOrder: boolean;
  couponInput: string;
  onCouponInputChange: (v: string) => void;
  appliedCouponCode: string;
  couponError: string;
  onApplyCoupon: () => void;
  onRemoveCoupon: () => void;
  summaryCopied: boolean;
  onCopySummary: () => void;
  onDownloadInvoice: () => void;
  onOpenInvoiceDetails: () => void;
  actionNotice: string;
  emailInput: string;
  onEmailInputChange: (v: string) => void;
  emailStatus: { state: 'idle' | 'sending' | 'sent' | 'error'; message: string };
  onSendEmail: () => void;
  onSelectAllActions: () => void;
  allActionsChecked: boolean;
}

export const CheckoutSummaryPanel: React.FC<Props> = ({
  quote,
  hasConfirmedOrder,
  couponInput,
  onCouponInputChange,
  appliedCouponCode,
  couponError,
  onApplyCoupon,
  onRemoveCoupon,
  summaryCopied,
  onCopySummary,
  onDownloadInvoice,
  onOpenInvoiceDetails,
  actionNotice,
  emailInput,
  onEmailInputChange,
  emailStatus,
  onSendEmail,
  onSelectAllActions,
  allActionsChecked,
}) => {
  return (
    <div className="space-y-4">
      <div className="rounded-2xl bg-[#141418] border border-white/10 p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="font-display font-bold text-lg text-white leading-snug">
            Invoice summary
          </h3>
          <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/25">
            INR · Paise verified
          </span>
        </div>

        {/* Line Totals */}
        <div className="space-y-2 text-[13px]">
          <div className="flex items-center justify-between gap-3">
            <span className="text-stone-300">Original Items Subtotal</span>
            <span className="font-mono font-bold text-white tabular-nums shrink-0">
              {formatNoCommaRupees(quote.grossSubtotal)}
            </span>
          </div>

          <div className="flex items-center justify-between gap-3">
            <span className="text-emerald-400 font-semibold">Catalogue Discount</span>
            <span className="font-mono font-bold text-emerald-400 tabular-nums shrink-0">
              -{formatNoCommaRupees(quote.catalogDiscount)}
            </span>
          </div>

          {quote.couponDiscount > 0 && (
            <div className="flex items-center justify-between gap-3">
              <span className="text-teal-300 font-semibold">
                Coupon ({quote.couponCode})
              </span>
              <span className="font-mono font-bold text-teal-300 tabular-nums shrink-0">
                -{formatNoCommaRupees(quote.couponDiscount)}
              </span>
            </div>
          )}

          {/* Coupon Form (before order confirmation) */}
          {!hasConfirmedOrder && (
            <div className="pt-1.5">
              <div className="flex gap-1.5">
                <div className="relative flex-1 min-w-0">
                  <Tag className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={couponInput}
                    onChange={(e) => onCouponInputChange(e.target.value)}
                    placeholder="Coupon code..."
                    className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[#1c1c22] border border-white/15 text-xs text-white font-mono uppercase focus:outline-none focus:border-teal-400"
                  />
                </div>
                {appliedCouponCode ? (
                  <button
                    type="button"
                    onClick={onRemoveCoupon}
                    className="px-3 py-1.5 rounded-lg border border-white/20 text-xs font-bold text-stone-200 hover:bg-white/10 cursor-pointer shrink-0"
                  >
                    Remove
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onApplyCoupon}
                    className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 text-xs font-bold text-white cursor-pointer shrink-0"
                  >
                    Apply
                  </button>
                )}
              </div>
              {couponError && (
                <p className="text-[11px] text-amber-400 mt-1">{couponError}</p>
              )}
            </div>
          )}

          <div className="border-t border-white/10 my-2 pt-2 space-y-2">
            <div className="flex items-center justify-between gap-3">
              <span className="text-stone-300">Transaction Amount (After Discounts)</span>
              <span className="font-mono text-stone-100 tabular-nums shrink-0">
                {formatNoCommaRupees(quote.transactionAmount ?? quote.netAfterCoupon)}
              </span>
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center justify-between gap-3">
                <span className="text-stone-300">
                  Service Charge
                  {quote.serviceChargeEnabled === false ? ' (Off)' : ''}
                </span>
                <span className="font-mono text-stone-100 tabular-nums shrink-0">
                  {quote.serviceChargeEnabled === false
                    ? '₹0.00'
                    : `+${formatNoCommaRupees(quote.serviceFee)}`}
                </span>
              </div>
              {quote.serviceChargeNotice && (
                <p className="text-[11px] text-stone-400 leading-snug">
                  {quote.serviceChargeNotice}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-stone-300 flex items-center gap-1.5 min-w-0">
                <Truck className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                <span className="truncate">
                  Delivery
                  {quote.deliveryMethodName
                    ? ` (${quote.deliveryMethodName}${quote.deliveryOptionLabel ? ` · ${quote.deliveryOptionLabel}` : ''})`
                    : ''}
                </span>
              </span>
              <span className="font-mono text-stone-100 tabular-nums shrink-0">
                {quote.deliveryMethodName
                  ? quote.shippingCharge === 0
                    ? 'FREE'
                    : `+${formatNoCommaRupees(quote.shippingCharge)}`
                  : 'Select in Step 2'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-stone-300">Round-Off</span>
              <span className="font-mono text-stone-200 tabular-nums shrink-0">
                {formatSignedRoundOff(quote.roundOff)}
              </span>
            </div>
          </div>

          <div className="border-t border-white/15 pt-3 flex items-center justify-between gap-3">
            <span className="font-bold text-[15px] text-white">Final Total</span>
            <span className="font-mono font-black text-2xl text-[#ff5a1f] tabular-nums shrink-0 leading-none">
              {formatNoCommaRupees(quote.finalTotal)}
            </span>
          </div>
        </div>

        {/* Novo Points Pre-Payment Note */}
        <div className="px-3.5 py-2.5 rounded-xl bg-[#21190c] border border-amber-500/35 text-xs flex items-start gap-2">
          <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
          <div className="text-amber-100 leading-snug">
            You will earn{' '}
            <strong className="text-amber-300 font-mono">
              {quote.novoCredits} Novo Points
            </strong>{' '}
            (₹{quote.novoCredits} value) once your payment is confirmed.
          </div>
        </div>

        {/* Invoice Actions & Email Send */}
        <div className="border-t border-white/10 pt-3.5 space-y-2.5 text-xs">
          <div className="text-[11px] uppercase tracking-wider font-bold text-stone-400">
            Invoice actions
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer select-none text-stone-200">
            <input
              type="checkbox"
              checked={summaryCopied}
              onChange={onCopySummary}
              className="rounded border-white/30 bg-[#1c1c22] text-teal-500 focus:ring-teal-500"
            />
            <Copy className="w-3.5 h-3.5 text-teal-400 shrink-0" />
            <span>Copy summary of invoice</span>
            {summaryCopied && (
              <span className="ml-auto text-[10px] font-bold text-emerald-400 inline-flex items-center gap-0.5">
                <Check className="w-3 h-3" /> Copied
              </span>
            )}
          </label>

          <label
            className={`flex items-center gap-2.5 select-none ${
              hasConfirmedOrder ? 'cursor-pointer text-stone-200' : 'cursor-not-allowed text-stone-500'
            }`}
          >
            <input
              type="checkbox"
              disabled={!hasConfirmedOrder}
              checked={false}
              onChange={onDownloadInvoice}
              className="rounded border-white/30 bg-[#1c1c22] text-teal-500 disabled:opacity-40"
            />
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>
              Download invoice
              {!hasConfirmedOrder && ' (available after order placed)'}
            </span>
          </label>

          <label
            className={`flex items-center gap-2.5 select-none ${
              hasConfirmedOrder ? 'cursor-pointer text-stone-200' : 'cursor-not-allowed text-stone-500'
            }`}
          >
            <input
              type="checkbox"
              disabled={!hasConfirmedOrder}
              checked={false}
              onChange={onOpenInvoiceDetails}
              className="rounded border-white/30 bg-[#1c1c22] text-teal-500 disabled:opacity-40"
            />
            <FileText className="w-3.5 h-3.5 shrink-0" />
            <span>
              Get invoice details
              {!hasConfirmedOrder && ' (available after order placed)'}
            </span>
          </label>

          <label className="flex items-center gap-2.5 cursor-pointer select-none text-stone-200">
            <input
              type="checkbox"
              checked={allActionsChecked}
              onChange={onSelectAllActions}
              className="rounded border-white/30 bg-[#1c1c22] text-teal-500 focus:ring-teal-500"
            />
            <span className="font-semibold text-teal-300">All of them</span>
          </label>

          {actionNotice && (
            <div className="p-2 rounded-lg bg-teal-500/10 border border-teal-500/30 text-[11px] text-teal-200">
              {actionNotice}
            </div>
          )}

          {/* Email copy input + Send */}
          <div className="pt-2 space-y-1.5">
            <label className="block text-[11px] text-stone-400">
              Send invoice copy by email
            </label>
            <div className="flex gap-1.5">
              <div className="relative flex-1 min-w-0">
                <Mail className="w-3.5 h-3.5 text-stone-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  value={emailInput}
                  onChange={(e) => onEmailInputChange(e.target.value)}
                  placeholder="your@email.com"
                  className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[#1c1c22] border border-white/15 text-xs text-white focus:outline-none focus:border-teal-400"
                />
              </div>
              <button
                type="button"
                disabled={emailStatus.state === 'sending'}
                onClick={onSendEmail}
                className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-500 disabled:opacity-50 text-xs font-bold text-white cursor-pointer shrink-0"
              >
                {emailStatus.state === 'sending' ? 'Sending...' : emailStatus.state === 'error' ? 'Retry' : 'Send'}
              </button>
            </div>
            {emailStatus.state === 'sent' && (
              <p className="text-[11px] font-bold text-emerald-400">Sent</p>
            )}
            {emailStatus.state === 'error' && (
              <p className="text-[11px] text-amber-400">{emailStatus.message}</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
