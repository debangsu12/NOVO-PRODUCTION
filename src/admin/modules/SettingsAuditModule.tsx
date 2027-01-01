import React, { useEffect, useState } from 'react';
import { Settings, Shield, Search, Check, Truck, Scale, AlertTriangle, CheckCircle2, Percent, RotateCcw } from 'lucide-react';
import { adminApi } from '../../lib/adminApi';

interface DeliveryOptionForm {
  id: string;
  optionCode: string;
  label: string;
  priceRupees: string;
  isActive: boolean;
}

interface DeliveryMethodForm {
  id: string;
  code: string;
  name: string;
  description: string;
  conditionsText: string;
  badgeText: string;
  priceRupees: string;
  isActive: boolean;
  requiresAddress: boolean;
  options: DeliveryOptionForm[];
}

export function SettingsModule() {
  const [subTab, setSubTab] = useState<'general' | 'delivery' | 'service-charge' | 'legal'>(() => {
    try {
      const requested = window.sessionStorage.getItem('novo_settings_subtab');
      if (requested === 'delivery' || requested === 'legal' || requested === 'general' || requested === 'service-charge') {
        window.sessionStorage.removeItem('novo_settings_subtab');
        return requested;
      }
    } catch {
      // ignore
    }
    return 'general';
  });

  // General state
  const [map, setMap] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  // Delivery state
  const [deliveryMethods, setDeliveryMethods] = useState<DeliveryMethodForm[]>([]);
  const [deliveryLoading, setDeliveryLoading] = useState(false);
  const [deliverySaving, setDeliverySaving] = useState(false);
  const [deliverySaved, setDeliverySaved] = useState(false);
  const [deliveryError, setDeliveryError] = useState('');

  // Legal state
  const [legalForm, setLegalForm] = useState({
    version: '1.0',
    legalReviewDone: false,
    grievanceEmail: '',
    retentionContact: '',
    retentionOrders: '',
  });
  const [legalLoading, setLegalLoading] = useState(false);
  const [legalSaving, setLegalSaving] = useState(false);
  const [legalSaved, setLegalSaved] = useState(false);
  const [legalError, setLegalError] = useState('');

  // Service charge state
  const [svcForm, setSvcForm] = useState({
    enabled: true,
    percent: '20',
    capRupees: '60',
    noticeText: 'A 20% service fee applies to all orders, capped at a maximum of ₹60.',
    noticeIsCustom: false,
    defaultNoticeText: 'A 20% service fee applies to all orders, capped at a maximum of ₹60.',
  });
  const [svcLoading, setSvcLoading] = useState(false);
  const [svcSaving, setSvcSaving] = useState(false);
  const [svcSaved, setSvcSaved] = useState(false);
  const [svcError, setSvcError] = useState('');

  const loadSettings = () => {
    setError('');
    adminApi
      .getSettings()
      .then((res) => {
        const m: Record<string, string> = {};
        for (const s of res.settings || []) m[s.setting_key] = s.setting_value;
        setMap(m);
      })
      .catch((err) => {
        setError(err instanceof Error ? err.message : 'Unable to load system settings.');
      });
  };

  const loadDelivery = async () => {
    setDeliveryLoading(true);
    setDeliveryError('');
    try {
      const res = await adminApi.getDeliverySettings();
      const mapped: DeliveryMethodForm[] = (res.methods || []).map((m: any) => ({
        id: String(m.id),
        code: String(m.code),
        name: String(m.name),
        description: String(m.description || ''),
        conditionsText: String(m.conditionsText || ''),
        badgeText: String(m.badgeText || ''),
        priceRupees: m.priceRupees !== null && m.priceRupees !== undefined ? String(m.priceRupees) : '',
        isActive: Boolean(m.isActive),
        requiresAddress: Boolean(m.requiresAddress),
        options: Array.isArray(m.options)
          ? m.options.map((o: any) => ({
              id: String(o.id),
              optionCode: String(o.optionCode),
              label: String(o.label),
              priceRupees: o.priceRupees !== null && o.priceRupees !== undefined ? String(o.priceRupees) : '',
              isActive: Boolean(o.isActive),
            }))
          : [],
      }));
      setDeliveryMethods(mapped);
    } catch (err) {
      setDeliveryError(err instanceof Error ? err.message : 'Unable to load delivery methods.');
    } finally {
      setDeliveryLoading(false);
    }
  };

  const loadLegal = async () => {
    setLegalLoading(true);
    setLegalError('');
    try {
      const res = await adminApi.getLegalSettings();
      setLegalForm({
        version: String(res.version || '1.0'),
        legalReviewDone: Boolean(res.legalReviewDone),
        grievanceEmail: String(res.grievanceEmail || ''),
        retentionContact: String(res.retentionContact || ''),
        retentionOrders: String(res.retentionOrders || ''),
      });
    } catch (err) {
      setLegalError(err instanceof Error ? err.message : 'Unable to load legal & privacy settings.');
    } finally {
      setLegalLoading(false);
    }
  };

  const loadServiceCharge = async () => {
    setSvcLoading(true);
    setSvcError('');
    try {
      const res = await adminApi.getServiceChargeSettings();
      setSvcForm({
        enabled: Boolean(res.enabled),
        percent: String(res.percent ?? 20),
        capRupees: String(res.capRupees ?? 60),
        noticeText: String(res.noticeText || ''),
        noticeIsCustom: Boolean(res.noticeIsCustom),
        defaultNoticeText: String(res.defaultNoticeText || ''),
      });
    } catch (err) {
      setSvcError(err instanceof Error ? err.message : 'Unable to load service charge settings.');
    } finally {
      setSvcLoading(false);
    }
  };

  useEffect(() => {
    loadSettings();
    loadDelivery();
    loadLegal();
    loadServiceCharge();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await adminApi.updateSettings(map);
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save system settings.');
    }
  };

  const handleSaveDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    setDeliveryError('');
    setDeliverySaving(true);
    setDeliverySaved(false);
    try {
      const payload = deliveryMethods.map((m) => ({
        code: m.code,
        priceRupees: m.options.length > 0 ? null : m.priceRupees.trim() === '' ? null : Number(m.priceRupees),
        isActive: m.isActive,
        conditionsText: m.conditionsText,
        badgeText: m.badgeText,
        options: m.options.map((o) => ({
          optionCode: o.optionCode,
          priceRupees: o.priceRupees.trim() === '' ? null : Number(o.priceRupees),
          isActive: o.isActive,
        })),
      }));
      await adminApi.updateDeliverySettings(payload);
      await loadDelivery();
      setDeliverySaved(true);
      setTimeout(() => setDeliverySaved(false), 3500);
    } catch (err) {
      setDeliveryError(err instanceof Error ? err.message : 'Unable to save delivery settings.');
    } finally {
      setDeliverySaving(false);
    }
  };

  const handleSaveLegal = async (e: React.FormEvent) => {
    e.preventDefault();
    setLegalError('');
    setLegalSaving(true);
    setLegalSaved(false);
    try {
      const updated = await adminApi.updateLegalSettings({
        legalReviewDone: legalForm.legalReviewDone,
        grievanceEmail: legalForm.grievanceEmail,
        retentionContact: legalForm.retentionContact,
        retentionOrders: legalForm.retentionOrders,
      });
      setLegalForm((prev) => ({
        ...prev,
        legalReviewDone: Boolean(updated.legalReviewDone),
        grievanceEmail: String(updated.grievanceEmail || prev.grievanceEmail),
        retentionContact: String(updated.retentionContact || prev.retentionContact),
        retentionOrders: String(updated.retentionOrders || prev.retentionOrders),
      }));
      setLegalSaved(true);
      setTimeout(() => setLegalSaved(false), 3500);
    } catch (err) {
      setLegalError(err instanceof Error ? err.message : 'Unable to save legal settings.');
    } finally {
      setLegalSaving(false);
    }
  };

  const handleSaveServiceCharge = async (e: React.FormEvent, resetNotice = false) => {
    e.preventDefault();
    setSvcError('');
    setSvcSaving(true);
    setSvcSaved(false);
    try {
      const updated = await adminApi.updateServiceChargeSettings({
        enabled: svcForm.enabled,
        percent: Number(svcForm.percent),
        capRupees: Number(svcForm.capRupees),
        noticeText: resetNotice ? undefined : svcForm.noticeText,
        resetNoticeToDefault: resetNotice,
      });
      setSvcForm({
        enabled: Boolean(updated.enabled),
        percent: String(updated.percent),
        capRupees: String(updated.capRupees),
        noticeText: String(updated.noticeText),
        noticeIsCustom: Boolean(updated.noticeIsCustom),
        defaultNoticeText: String(updated.defaultNoticeText),
      });
      setSvcSaved(true);
      setTimeout(() => setSvcSaved(false), 3500);
    } catch (err) {
      setSvcError(err instanceof Error ? err.message : 'Unable to save service charge settings.');
    } finally {
      setSvcSaving(false);
    }
  };

  const calcPreviewFee = (amount: number) => {
    if (!svcForm.enabled) return 0;
    const pct = Math.max(0, Number(svcForm.percent) || 0);
    const cap = Math.max(0, Number(svcForm.capRupees) || 0);
    if (amount <= 0) return 0;
    const raw = (amount * pct) / 100;
    return Math.min(Math.round(raw * 100) / 100, cap);
  };

  const formatPriceBadge = (val: string) => {
    if (val.trim() === '') return { text: 'Not set (hidden)', cls: 'bg-amber-500/15 text-amber-700 dark:text-amber-300' };
    const n = Number(val);
    if (!Number.isFinite(n) || n < 0) return { text: 'Invalid price', cls: 'bg-red-500/15 text-red-600' };
    if (n === 0) return { text: 'Free', cls: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300' };
    return { text: `₹${n.toLocaleString('en-IN')}`, cls: 'bg-teal-500/15 text-teal-700 dark:text-teal-300' };
  };

  const fields = [
    { key: 'site_name', label: 'Storefront Brand Name', numeric: false },
    { key: 'site_tagline', label: 'Studio Tagline', numeric: false },
    { key: 'support_email', label: 'Official Support Email', numeric: false },
    { key: 'support_phone', label: 'Support Hotline', numeric: false },
    { key: 'business_address', label: 'Registered Business Address', numeric: false },
    { key: 'default_currency', label: 'Currency Code', numeric: false },
    { key: 'timezone', label: 'Default Timezone', numeric: false },
    { key: 'max_login_attempts', label: 'Security: Max Failed Login Attempts Before Lockout', numeric: true, min: 3, max: 20 },
    { key: 'lockout_minutes', label: 'Security: Lockout Duration (Minutes)', numeric: true, min: 1, max: 1440 },
    { key: 'session_timeout_minutes', label: 'Security: Admin Session Expiry (Minutes)', numeric: true, min: 15, max: 1440 },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">System Settings, Delivery & Legal</h2>
          <p className="text-xs text-slate-500">Govern store policies, storefront delivery pricing, and DPDP privacy notice settings.</p>
        </div>

        <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-bold self-start">
          {[
            { id: 'general', label: 'General & Security', icon: Settings },
            { id: 'delivery', label: 'Delivery Methods', icon: Truck },
            { id: 'service-charge', label: 'Service charge', icon: Percent },
            { id: 'legal', label: 'Legal & Privacy Notice', icon: Scale },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setSubTab(t.id as 'general' | 'delivery' | 'service-charge' | 'legal')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg cursor-pointer transition-colors ${
                subTab === t.id
                  ? 'bg-teal-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <t.icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {subTab === 'general' && (
        <>
          {error && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-xs text-red-500">
              <span>{error}</span>
              <button type="button" onClick={loadSettings} className="font-bold underline cursor-pointer">
                Retry
              </button>
            </div>
          )}

          <form onSubmit={handleSave} className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <span className="text-sm font-bold flex items-center gap-2">
                <Settings className="w-4 h-4 text-teal-600" /> Configuration Parameters
              </span>
              <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer">
                <Check className="w-3.5 h-3.5" /> Save Settings
              </button>
            </div>
            {saved && <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-600 text-xs font-bold">System configuration updated and audited.</div>}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {fields.map((f) => (
                <div key={f.key}>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">{f.label}</label>
                  <input
                    type={f.numeric ? 'number' : 'text'}
                    min={f.min}
                    max={f.max}
                    value={map[f.key] || ''}
                    onChange={(e) => setMap({ ...map, [f.key]: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
              ))}
            </div>
          </form>
        </>
      )}

      {subTab === 'delivery' && (
        <form onSubmit={handleSaveDelivery} className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <span className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                <Truck className="w-4 h-4 text-teal-600" /> Checkout Delivery Methods & Pricing
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Leave price blank for &quot;Not set&quot; (unavailable at checkout), enter 0 for Free, or enter amount in ₹.
              </p>
            </div>
            <button
              type="submit"
              disabled={deliverySaving || deliveryLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer self-start"
            >
              <Check className="w-3.5 h-3.5" /> {deliverySaving ? 'Saving...' : 'Save Delivery Settings'}
            </button>
          </div>

          {deliveryError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-xs text-red-500">
              <span>{deliveryError}</span>
              <button type="button" onClick={loadDelivery} className="font-bold underline cursor-pointer">
                Retry
              </button>
            </div>
          )}

          {deliverySaved && (
            <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
              Delivery methods and prices updated and audited. Storefront checkout now reflects these rates.
            </div>
          )}

          {deliveryLoading && deliveryMethods.length === 0 ? (
            <div className="text-xs text-slate-500">Loading delivery methods...</div>
          ) : (
            <div className="space-y-4">
              {deliveryMethods.map((method, idx) => {
                const badge = formatPriceBadge(method.priceRupees);
                return (
                  <div
                    key={method.code}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-3 bg-slate-50/70 dark:bg-slate-900/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-bold text-slate-900 dark:text-white">{method.name}</span>
                          <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                            {method.code}
                          </span>
                          {method.requiresAddress && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-300">
                              Address Required
                            </span>
                          )}
                          {method.options.length === 0 && (
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${badge.cls}`}>{badge.text}</span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">{method.description}</p>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={method.isActive}
                          onChange={(e) => {
                            const next = [...deliveryMethods];
                            next[idx] = { ...next[idx], isActive: e.target.checked };
                            setDeliveryMethods(next);
                          }}
                          className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                        />
                        Active
                      </label>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      {method.options.length === 0 ? (
                        <div>
                          <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                            Price (₹) — blank = Not set, 0 = Free
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            placeholder="Not set"
                            value={method.priceRupees}
                            onChange={(e) => {
                              const next = [...deliveryMethods];
                              next[idx] = { ...next[idx], priceRupees: e.target.value };
                              setDeliveryMethods(next);
                            }}
                            className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                          />
                        </div>
                      ) : (
                        <div className="flex items-end">
                          <div className="w-full px-3 py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-[11px] text-slate-500">
                            Priced per plan option below ({method.options.length} plans)
                          </div>
                        </div>
                      )}

                      <div>
                        <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Badge Label</label>
                        <input
                          type="text"
                          value={method.badgeText}
                          placeholder="e.g. Fast & Free, Cloud Backup"
                          onChange={(e) => {
                            const next = [...deliveryMethods];
                            next[idx] = { ...next[idx], badgeText: e.target.value };
                            setDeliveryMethods(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Delivery Time / Conditions</label>
                        <input
                          type="text"
                          value={method.conditionsText}
                          placeholder="e.g. Dispatched within 2-4 business days"
                          onChange={(e) => {
                            const next = [...deliveryMethods];
                            next[idx] = { ...next[idx], conditionsText: e.target.value };
                            setDeliveryMethods(next);
                          }}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>

                    {method.options.length > 0 && (
                      <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                        <div className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                          Duration / Storage Options
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          {method.options.map((opt, optIdx) => {
                            const optBadge = formatPriceBadge(opt.priceRupees);
                            return (
                              <div
                                key={opt.optionCode}
                                className="p-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-2 text-xs"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-slate-900 dark:text-white">{opt.label}</span>
                                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded ${optBadge.cls}`}>{optBadge.text}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                  <input
                                    type="number"
                                    min={0}
                                    step="0.01"
                                    placeholder="Price (₹)"
                                    value={opt.priceRupees}
                                    onChange={(e) => {
                                      const next = [...deliveryMethods];
                                      const nextOpts = [...next[idx].options];
                                      nextOpts[optIdx] = { ...nextOpts[optIdx], priceRupees: e.target.value };
                                      next[idx] = { ...next[idx], options: nextOpts };
                                      setDeliveryMethods(next);
                                    }}
                                    className="flex-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100"
                                  />
                                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer">
                                    <input
                                      type="checkbox"
                                      checked={opt.isActive}
                                      onChange={(e) => {
                                        const next = [...deliveryMethods];
                                        const nextOpts = [...next[idx].options];
                                        nextOpts[optIdx] = { ...nextOpts[optIdx], isActive: e.target.checked };
                                        next[idx] = { ...next[idx], options: nextOpts };
                                        setDeliveryMethods(next);
                                      }}
                                      className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                                    />
                                    Active
                                  </label>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </form>
      )}

      {subTab === 'service-charge' && (
        <form onSubmit={(e) => handleSaveServiceCharge(e, false)} className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <span className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                <Percent className="w-4 h-4 text-teal-600" /> Storefront &amp; Subscription Service Charge
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Applies to new storefront and subscription orders only (never old orders or Invoice Studio). Charged on item total after discounts and coupon, before delivery.
              </p>
            </div>
            <button
              type="submit"
              disabled={svcSaving || svcLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer self-start"
            >
              <Check className="w-3.5 h-3.5" /> {svcSaving ? 'Saving...' : 'Save Service Charge'}
            </button>
          </div>

          {svcError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-xs text-red-500">
              <span>{svcError}</span>
              <button type="button" onClick={loadServiceCharge} className="font-bold underline cursor-pointer">
                Retry
              </button>
            </div>
          )}

          {svcSaved && (
            <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
              Service charge settings updated and audited.
            </div>
          )}

          <label className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 cursor-pointer text-xs">
            <input
              type="checkbox"
              checked={svcForm.enabled}
              onChange={(e) => setSvcForm({ ...svcForm, enabled: e.target.checked })}
              className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            <div>
              <div className="font-bold text-slate-900 dark:text-white">
                Service charge {svcForm.enabled ? 'ON' : 'OFF'}
              </div>
              <div className="text-slate-500 mt-0.5">
                When switched OFF, new storefront and subscription orders have a ₹0 service charge.
              </div>
            </div>
          </label>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Percentage (%)
              </label>
              <input
                type="number"
                min={0}
                max={100}
                step="0.01"
                value={svcForm.percent}
                onChange={(e) => setSvcForm({ ...svcForm, percent: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Maximum Cap (₹)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={svcForm.capRupees}
                onChange={(e) => setSvcForm({ ...svcForm, capRupees: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>

          <div className="space-y-1.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="font-semibold text-slate-600 dark:text-slate-300">
                Customer Notice Text {svcForm.noticeIsCustom ? '(Custom)' : '(Auto-generated)'}
              </label>
              <button
                type="button"
                disabled={svcSaving}
                onClick={(e) => handleSaveServiceCharge(e, true)}
                className="inline-flex items-center gap-1 text-[11px] font-bold text-teal-600 hover:underline cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Reset to default
              </button>
            </div>
            <input
              type="text"
              value={svcForm.noticeText}
              onChange={(e) => setSvcForm({ ...svcForm, noticeText: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
            <p className="text-[11px] text-slate-500">
              Automatically regenerates when percentage or cap changes unless you customize the message above.
            </p>
          </div>

          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-2 text-xs">
            <div className="font-bold text-slate-700 dark:text-slate-200">Live Fee Preview (before delivery)</div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 font-mono">
              {[30, 200, 300, 400, 0].map((amt) => {
                const fee = calcPreviewFee(amt);
                return (
                  <div key={amt} className="p-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
                    <div className="text-slate-500 text-[10px]">Amount ₹{amt}</div>
                    <div className="font-bold text-teal-600">Fee ₹{fee}</div>
                    <div className="text-slate-800 dark:text-slate-200 text-[11px]">Total ₹{amt + fee}</div>
                  </div>
                );
              })}
            </div>
          </div>
        </form>
      )}

      {subTab === 'legal' && (
        <form onSubmit={handleSaveLegal} className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <span className="text-sm font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                <Scale className="w-4 h-4 text-teal-600" /> Privacy Notice &amp; Legal Compliance (v{legalForm.version})
              </span>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Controls the public Terms &amp; Privacy Notice displayed at checkout and in the storefront footer.
              </p>
            </div>
            <button
              type="submit"
              disabled={legalSaving || legalLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer self-start"
            >
              <Check className="w-3.5 h-3.5" /> {legalSaving ? 'Saving...' : 'Save Legal Settings'}
            </button>
          </div>

          {legalError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-xs text-red-500">
              <span>{legalError}</span>
              <button type="button" onClick={loadLegal} className="font-bold underline cursor-pointer">
                Retry
              </button>
            </div>
          )}

          {legalSaved && (
            <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold">
              Legal &amp; Privacy settings updated and audited.
            </div>
          )}

          {legalForm.legalReviewDone ? (
            <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-2.5 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-500" />
              Privacy Notice &amp; Order Terms are marked as lawyer-reviewed. The draft warning banner is cleared.
            </div>
          ) : (
            <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/35 flex items-center gap-2.5 text-xs text-amber-800 dark:text-amber-300 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
              Privacy notice has not been reviewed by a lawyer yet. Have a lawyer/accountant review the draft, then check the box below.
            </div>
          )}

          <label className="flex items-start gap-3 p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 cursor-pointer text-xs">
            <input
              type="checkbox"
              checked={legalForm.legalReviewDone}
              onChange={(e) => setLegalForm({ ...legalForm, legalReviewDone: e.target.checked })}
              className="mt-0.5 rounded border-slate-300 text-teal-600 focus:ring-teal-500"
            />
            <div>
              <div className="font-bold text-slate-900 dark:text-white">Lawyer legal review completed</div>
              <div className="text-slate-500 mt-0.5">
                Removes the unreviewed-draft notice badge from the customer notice popup and clears the Dashboard / Orders alert banner.
              </div>
            </div>
          </label>

          <div className="grid grid-cols-1 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Grievance / Privacy Contact Email
              </label>
              <input
                type="email"
                value={legalForm.grievanceEmail}
                onChange={(e) => setLegalForm({ ...legalForm, grievanceEmail: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Contact &amp; Project Inquiry Retention Clause
              </label>
              <input
                type="text"
                value={legalForm.retentionContact}
                onChange={(e) => setLegalForm({ ...legalForm, retentionContact: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Order, Payment &amp; Invoice Retention Clause
              </label>
              <input
                type="text"
                value={legalForm.retentionOrders}
                onChange={(e) => setLegalForm({ ...legalForm, retentionOrders: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
            </div>
          </div>
        </form>
      )}
    </div>
  );
}

const AUDIT_PAGE_SIZE = 20;

export function AuditLogsModule() {
  const [logs, setLogs] = useState<any[]>([]);
  const [mod, setMod] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');

  const load = async () => {
    setError('');
    try {
      const res = await adminApi.getAuditLogs(mod, search);
      setLogs(res.logs || []);
      setPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to query audit logs.');
    }
  };

  useEffect(() => {
    load();
  }, [mod]);

  const totalPages = Math.max(1, Math.ceil(logs.length / AUDIT_PAGE_SIZE));
  const pagedLogs = logs.slice((page - 1) * AUDIT_PAGE_SIZE, page * AUDIT_PAGE_SIZE);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <Shield className="w-5 h-5 text-teal-600" /> Immutable Security & Activity Audit Logs
        </h2>
        <p className="text-xs text-slate-500">Cryptographically logged trail of logins, unauthorized attempts, RBAC updates, refunds & inventory changes.</p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-xs text-red-500">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-bold underline cursor-pointer">
            Retry
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-3">
        <select value={mod} onChange={(e) => setMod(e.target.value)} className="px-3 py-2 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-900 dark:text-slate-100">
          <option value="all">All Modules</option>
          <option value="Authentication">Authentication</option>
          <option value="Security">Security & RBAC</option>
          <option value="HR & Staff">HR & Staff</option>
          <option value="Catalog">Catalog</option>
          <option value="Inventory">Inventory</option>
          <option value="Orders">Orders</option>
          <option value="Finance">Finance</option>
          <option value="CRM">CRM</option>
          <option value="Support">Support</option>
          <option value="Marketing">Marketing</option>
          <option value="System">System</option>
        </select>

        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="Filter by action or Employee Code..."
            className="w-full pl-9 pr-3 py-2 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100"
          />
        </div>
        <button type="button" onClick={load} className="px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer">
          Query Logs
        </button>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 uppercase border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Actor (Emp Code)</th>
                <th className="py-3 px-4">Module</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {pagedLogs.map((l) => (
                <tr key={l.id}>
                  <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">{String(l.created_at).slice(0, 19)}</td>
                  <td className="py-2.5 px-4">
                    <span className="font-mono font-bold text-teal-600">{l.employee_code}</span>
                    {l.employee_name ? <span className="ml-1.5 text-slate-600 dark:text-slate-300">({l.employee_name})</span> : null}
                  </td>
                  <td className="py-2.5 px-4 font-semibold">{l.module}</td>
                  <td className="py-2.5 px-4 font-mono font-bold text-slate-900 dark:text-white">{l.action}</td>
                  <td className="py-2.5 px-4 font-mono text-[11px] text-slate-500 max-w-md truncate">{l.details_json}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {logs.length > AUDIT_PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>Showing {(page - 1) * AUDIT_PAGE_SIZE + 1}–{Math.min(page * AUDIT_PAGE_SIZE, logs.length)} of {logs.length} logs</span>
            <div className="flex gap-2">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer">Prev</button>
              <span className="font-mono self-center">{page} / {totalPages}</span>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer">Next</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
