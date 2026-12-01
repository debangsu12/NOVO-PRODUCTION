import React, { useEffect, useState } from 'react';
import { Tag, Megaphone, Plus, Power } from 'lucide-react';
import { adminApi } from '../../lib/adminApi';

interface Props {
  canManageCoupons: boolean;
  canManageCampaigns: boolean;
}

export function MarketingModule({ canManageCoupons, canManageCampaigns }: Props) {
  const [coupons, setCoupons] = useState<any[]>([]);
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [cpnForm, setCpnForm] = useState({ code: '', discountType: 'percentage', discountValue: '15', minOrderAmount: '500', maxDiscountAmount: '2000', usageLimit: '500' });
  const [cmpForm, setCmpForm] = useState({ name: '', campaignType: 'banner', headline: '', targetSegment: 'all', discountCode: 'NOVO20' });
  const [error, setError] = useState('');

  const load = async () => {
    setError('');
    try {
      const res = await adminApi.getMarketing();
      setCoupons(res.coupons || []);
      setCampaigns(res.campaigns || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load marketing data.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAddCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await adminApi.createCoupon({
        ...cpnForm,
        discountValue: Number(cpnForm.discountValue),
        minOrderAmount: Number(cpnForm.minOrderAmount),
        maxDiscountAmount: Number(cpnForm.maxDiscountAmount),
        usageLimit: Number(cpnForm.usageLimit),
      });
      setCpnForm({ code: '', discountType: 'percentage', discountValue: '15', minOrderAmount: '500', maxDiscountAmount: '2000', usageLimit: '500' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create coupon.');
    }
  };

  const handleAddCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await adminApi.createCampaign(cmpForm);
      setCmpForm({ name: '', campaignType: 'banner', headline: '', targetSegment: 'all', discountCode: 'NOVO20' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to launch campaign.');
    }
  };

  const handleToggleCoupon = async (id: string) => {
    setError('');
    try {
      await adminApi.toggleCoupon(id);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update coupon status.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Marketing, Coupons & Campaigns</h2>
        <p className="text-xs text-slate-500">Launch percentage, fixed, BOGO, and free-shipping coupons plus tracked storefront campaigns.</p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-xs text-red-500">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-bold underline cursor-pointer">
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Coupons */}
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Tag className="w-4 h-4 text-teal-600" /> Promotional Coupon Codes
          </h3>

          {canManageCoupons && (
            <form onSubmit={handleAddCoupon} className="grid grid-cols-2 gap-2.5 text-xs bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
              <input required placeholder="CODE (e.g. LAUNCH25)" value={cpnForm.code} onChange={(e) => setCpnForm({ ...cpnForm, code: e.target.value.toUpperCase() })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono font-bold" />
              <select value={cpnForm.discountType} onChange={(e) => setCpnForm({ ...cpnForm, discountType: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                <option value="percentage">% Discount</option>
                <option value="fixed">Fixed ₹ Off</option>
                <option value="bogo">BOGO %</option>
                <option value="free_shipping">Free Shipping</option>
              </select>
              <input type="number" min="0" placeholder="Value" value={cpnForm.discountValue} onChange={(e) => setCpnForm({ ...cpnForm, discountValue: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
              <input type="number" min="0" placeholder="Min Order ₹" value={cpnForm.minOrderAmount} onChange={(e) => setCpnForm({ ...cpnForm, minOrderAmount: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
              <button type="submit" className="col-span-2 py-2 rounded-lg bg-teal-600 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Create Active Coupon
              </button>
            </form>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {coupons.map((c) => (
              <div key={c.id} className="py-3 flex items-center justify-between text-xs">
                <div>
                  <span className="font-mono font-extrabold text-teal-600 text-sm">{c.code}</span>
                  <span className="ml-2 px-2 py-0.5 rounded bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300 font-bold text-[10px] uppercase">
                    {c.discount_type === 'percentage' ? `${c.discount_value}% OFF` : c.discount_type === 'fixed' ? `₹${c.discount_value} OFF` : c.discount_type}
                  </span>
                  <div className="text-[11px] text-slate-500 mt-0.5">
                    Min ₹{c.min_order_amount} · Used {c.times_used} {c.usage_limit > 0 ? `/ ${c.usage_limit}` : ''} times
                  </div>
                </div>
                {canManageCoupons && (
                  <button
                    type="button"
                    onClick={() => handleToggleCoupon(c.id)}
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold text-[11px] cursor-pointer ${
                      c.is_active === 1 ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                    }`}
                  >
                    <Power className="w-3 h-3" /> {c.is_active === 1 ? 'Active' : 'Paused'}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Campaigns */}
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-amber-500" /> Promotional Campaigns & Banners
          </h3>

          {canManageCampaigns && (
            <form onSubmit={handleAddCampaign} className="space-y-2.5 text-xs bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
              <div className="grid grid-cols-2 gap-2">
                <input required placeholder="Campaign Name" value={cmpForm.name} onChange={(e) => setCmpForm({ ...cmpForm, name: e.target.value })} className="px-3 py-2 rounded-lg border bg-white dark:bg-slate-900" />
                <select value={cmpForm.campaignType} onChange={(e) => setCmpForm({ ...cmpForm, campaignType: e.target.value })} className="px-3 py-2 rounded-lg border bg-white dark:bg-slate-900">
                  <option value="banner">Hero Banner</option>
                  <option value="newsletter">Newsletter</option>
                  <option value="abandoned_cart">Abandoned Cart Flow</option>
                  <option value="promotional_email">Promotional Email</option>
                </select>
              </div>
              <input required placeholder="Banner Headline / Offer Copy" value={cmpForm.headline} onChange={(e) => setCmpForm({ ...cmpForm, headline: e.target.value })} className="w-full px-3 py-2 rounded-lg border bg-white dark:bg-slate-900" />
              <button type="submit" className="w-full py-2 rounded-lg bg-[#0F172A] dark:bg-teal-600 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Launch Campaign
              </button>
            </form>
          )}

          <div className="space-y-3">
            {campaigns.map((cmp) => (
              <div key={cmp.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs">
                <div className="flex justify-between items-center">
                  <span className="font-bold text-slate-900 dark:text-white">{cmp.name}</span>
                  <span className="px-2 py-0.5 rounded bg-teal-100 text-teal-800 font-bold uppercase text-[10px]">{cmp.campaign_type}</span>
                </div>
                <p className="text-slate-600 dark:text-slate-400 mt-1">{cmp.headline}</p>
                <div className="mt-2 font-mono text-[11px] text-teal-600 flex gap-4">
                  <span>{cmp.impressions} impr.</span>
                  <span>{cmp.clicks} clicks</span>
                  <span>{cmp.conversions} conv.</span>
                  <span>₹{Number(cmp.revenue_attributed).toLocaleString('en-IN')}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
