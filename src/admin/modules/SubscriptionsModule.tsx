import React, { useEffect, useState } from 'react';
import { Repeat, Plus, Download, Search, Check, Edit3, X } from 'lucide-react';
import { adminApi } from '../../lib/adminApi';

interface Props {
  canWrite: boolean;
}

interface PlanRow {
  id: string;
  name: string;
  description: string;
  pricePaise: number;
  priceRupees: number;
  periodDays: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

const EMPTY_PLAN_FORM = {
  name: '',
  description: '',
  priceRupees: '',
  periodDays: '30',
  isActive: true,
};

export function SubscriptionsModule({ canWrite }: Props) {
  const [tab, setTab] = useState<'plans' | 'subscriptions'>('plans');

  // Plans state
  const [plans, setPlans] = useState<PlanRow[]>([]);
  const [plansLoading, setPlansLoading] = useState(false);
  const [plansError, setPlansError] = useState('');
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [planForm, setPlanForm] = useState(EMPTY_PLAN_FORM);
  const [planFormOpen, setPlanFormOpen] = useState(false);
  const [planSaving, setPlanSaving] = useState(false);
  const [planMessage, setPlanMessage] = useState('');

  // Subscriptions list state
  const [subscriptions, setSubscriptions] = useState<any[]>([]);
  const [subStatus, setSubStatus] = useState('all');
  const [subSearch, setSubSearch] = useState('');
  const [subLoading, setSubLoading] = useState(false);
  const [subError, setSubError] = useState('');
  const [exporting, setExporting] = useState(false);

  const loadPlans = async () => {
    setPlansLoading(true);
    setPlansError('');
    try {
      const res = await adminApi.getSubscriptionPlans();
      setPlans(res.plans || []);
    } catch (err) {
      setPlansError(err instanceof Error ? err.message : 'Unable to load subscription plans.');
    } finally {
      setPlansLoading(false);
    }
  };

  const loadSubscriptions = async () => {
    setSubLoading(true);
    setSubError('');
    try {
      const res = await adminApi.getSubscriptions(subStatus, subSearch);
      setSubscriptions(res.subscriptions || []);
    } catch (err) {
      setSubError(err instanceof Error ? err.message : 'Unable to load subscriptions.');
    } finally {
      setSubLoading(false);
    }
  };

  useEffect(() => {
    loadPlans();
  }, []);

  useEffect(() => {
    if (tab === 'subscriptions') {
      loadSubscriptions();
    }
  }, [tab, subStatus]);

  const openCreatePlan = () => {
    setEditingPlanId(null);
    setPlanForm(EMPTY_PLAN_FORM);
    setPlansError('');
    setPlanMessage('');
    setPlanFormOpen(true);
  };

  const openEditPlan = (plan: PlanRow) => {
    setEditingPlanId(plan.id);
    setPlanForm({
      name: plan.name,
      description: plan.description || '',
      priceRupees: String(plan.priceRupees),
      periodDays: String(plan.periodDays),
      isActive: plan.isActive,
    });
    setPlansError('');
    setPlanMessage('');
    setPlanFormOpen(true);
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    setPlansError('');
    setPlanMessage('');
    const priceNum = Number(planForm.priceRupees);
    const daysNum = Number(planForm.periodDays);
    if (!planForm.name.trim()) {
      setPlansError('Plan name is required.');
      return;
    }
    if (!Number.isFinite(priceNum) || priceNum < 0) {
      setPlansError('Enter a valid non-negative price in rupees.');
      return;
    }
    if (!Number.isInteger(daysNum) || daysNum < 1 || daysNum > 3650) {
      setPlansError('Period must be a whole number of days between 1 and 3650.');
      return;
    }
    setPlanSaving(true);
    try {
      if (editingPlanId) {
        await adminApi.updateSubscriptionPlan(editingPlanId, {
          name: planForm.name.trim(),
          description: planForm.description.trim(),
          priceRupees: priceNum,
          periodDays: daysNum,
          isActive: planForm.isActive,
        });
        setPlanMessage('Subscription plan updated.');
      } else {
        await adminApi.createSubscriptionPlan({
          name: planForm.name.trim(),
          description: planForm.description.trim(),
          priceRupees: priceNum,
          periodDays: daysNum,
          isActive: planForm.isActive,
        });
        setPlanMessage('Subscription plan created.');
      }
      setPlanFormOpen(false);
      setEditingPlanId(null);
      setPlanForm(EMPTY_PLAN_FORM);
      await loadPlans();
    } catch (err) {
      setPlansError(err instanceof Error ? err.message : 'Unable to save subscription plan.');
    } finally {
      setPlanSaving(false);
    }
  };

  const handleTogglePlanActive = async (plan: PlanRow) => {
    setPlansError('');
    try {
      await adminApi.updateSubscriptionPlan(plan.id, { isActive: !plan.isActive });
      await loadPlans();
    } catch (err) {
      setPlansError(err instanceof Error ? err.message : 'Unable to toggle plan status.');
    }
  };

  const handleExportCsv = async () => {
    setSubError('');
    setExporting(true);
    try {
      await adminApi.downloadSubscriptionsCsv(subStatus, subSearch);
    } catch (err) {
      setSubError(err instanceof Error ? err.message : 'Unable to export CSV.');
    } finally {
      setExporting(false);
    }
  };

  const statusBadge = (status: string) => {
    const s = String(status || 'pending').toLowerCase();
    if (s === 'active') {
      return 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300';
    }
    if (s === 'expired') {
      return 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400';
    }
    if (s === 'cancelled') {
      return 'bg-red-500/15 text-red-600 dark:text-red-400';
    }
    return 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Repeat className="w-5 h-5 text-teal-600" /> Subscriptions & Plans
          </h2>
          <p className="text-xs text-slate-500">
            Create subscription plans (no auto-renewal) and track customer subscription codes, token numbers, and expiry dates.
          </p>
        </div>

        <div className="inline-flex gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 text-xs font-bold self-start">
          <button
            type="button"
            onClick={() => setTab('plans')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer ${
              tab === 'plans' ? 'bg-teal-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Plans ({plans.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('subscriptions')}
            className={`px-3 py-1.5 rounded-lg cursor-pointer ${
              tab === 'subscriptions' ? 'bg-teal-600 text-white shadow-sm' : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            Subscriptions
          </button>
        </div>
      </div>

      {tab === 'plans' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">
              Active plans appear in the Customer Account Portal. Customers must be signed in to purchase.
            </p>
            {canWrite && (
              <button
                type="button"
                onClick={openCreatePlan}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Create Plan
              </button>
            )}
          </div>

          {plansError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-500 font-semibold">
              {plansError}
            </div>
          )}
          {planMessage && (
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
              {planMessage}
            </div>
          )}

          {plansLoading && plans.length === 0 ? (
            <div className="p-6 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs text-slate-500">
              Loading plans...
            </div>
          ) : plans.length === 0 ? (
            <div className="p-8 rounded-2xl bg-white dark:bg-[#0F172A] border border-dashed border-slate-300 dark:border-slate-700 text-center space-y-2">
              <div className="text-sm font-bold text-slate-800 dark:text-slate-100">No subscription plans yet</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Plans start empty so no invented prices are shown to customers. Click &quot;Create Plan&quot; to add your first real plan.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {plans.map((p) => (
                <div
                  key={p.id}
                  className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-sm text-slate-900 dark:text-white">{p.name}</div>
                      <span
                        className={`px-2 py-0.5 rounded uppercase text-[10px] font-bold shrink-0 ${
                          p.isActive
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {p.isActive ? 'Active' : 'Hidden'}
                      </span>
                    </div>
                    <div className="flex items-baseline gap-2">
                      <span className="text-2xl font-extrabold font-mono text-teal-600">
                        ₹{Number(p.priceRupees).toLocaleString('en-IN')}
                      </span>
                      <span className="text-xs text-slate-500">/ {p.periodDays} days</span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      {p.description || 'No description provided.'}
                    </p>
                  </div>

                  {canWrite && (
                    <div className="flex items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                      <button
                        type="button"
                        onClick={() => openEditPlan(p)}
                        className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleTogglePlanActive(p)}
                        className={`flex-1 py-1.5 rounded-lg font-bold cursor-pointer ${
                          p.isActive
                            ? 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                            : 'bg-emerald-600 text-white'
                        }`}
                      >
                        {p.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'subscriptions' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={subSearch}
                onChange={(e) => setSubSearch(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && loadSubscriptions()}
                placeholder="Filter by INT-PA customer code, subscription code, token, or email..."
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100 outline-none"
              />
            </div>
            <select
              value={subStatus}
              onChange={(e) => setSubStatus(e.target.value)}
              className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs font-semibold capitalize text-slate-900 dark:text-slate-100"
            >
              <option value="all">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="active">Active</option>
              <option value="expired">Expired</option>
              <option value="cancelled">Cancelled</option>
            </select>
            <button
              type="button"
              onClick={loadSubscriptions}
              className="px-4 py-2.5 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer"
            >
              Filter
            </button>
            <button
              type="button"
              disabled={exporting}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> {exporting ? 'Exporting...' : 'Export CSV'}
            </button>
          </div>

          {subError && (
            <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-500 font-semibold">
              {subError}
            </div>
          )}

          <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 uppercase border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Sub Code / Token</th>
                    <th className="py-3 px-4">Customer</th>
                    <th className="py-3 px-4">Plan & Price</th>
                    <th className="py-3 px-4">Invoice #</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Start / End</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {subLoading && subscriptions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-500">
                        Loading subscriptions...
                      </td>
                    </tr>
                  ) : subscriptions.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-6 text-center text-slate-500">
                        No subscriptions found.
                      </td>
                    </tr>
                  ) : (
                    subscriptions.map((s) => (
                      <tr key={s.id}>
                        <td className="py-3 px-4">
                          <div className="font-mono font-bold text-teal-600">{s.subscriptionCode}</div>
                          <div className="font-mono text-[10px] text-slate-500">Token #{s.tokenNumber}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900 dark:text-white">{s.customerName || '—'}</div>
                          <div className="font-mono text-[10px] text-slate-500">{s.customerCode || '—'}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="font-semibold">{s.planName}</div>
                          <div className="font-mono text-[10px] text-slate-500">
                            ₹{Number(s.priceRupees || 0).toLocaleString('en-IN')} · {s.periodDays}d
                          </div>
                        </td>
                        <td className="py-3 px-4 font-mono text-[11px]">{s.invoiceNumber}</td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded uppercase text-[10px] font-bold ${statusBadge(s.displayStatus)}`}>
                            {s.displayStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 font-mono text-[10px] text-slate-500">
                          <div>Start: {s.startsAt ? String(s.startsAt).slice(0, 10) : 'Pending'}</div>
                          <div>End: {s.endsAt ? String(s.endsAt).slice(0, 10) : '—'}</div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {planFormOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePlan}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-xs shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-slate-900 dark:text-white">
                {editingPlanId ? 'Edit Subscription Plan' : 'Create Subscription Plan'}
              </h3>
              <button
                type="button"
                onClick={() => setPlanFormOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Plan Name *</label>
                <input
                  required
                  value={planForm.name}
                  onChange={(e) => setPlanForm({ ...planForm, name: e.target.value })}
                  placeholder="e.g. Monthly Editing Retainer"
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Description</label>
                <textarea
                  rows={2}
                  value={planForm.description}
                  onChange={(e) => setPlanForm({ ...planForm, description: e.target.value })}
                  placeholder="What is included in this plan..."
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Price (₹) *</label>
                  <input
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    value={planForm.priceRupees}
                    onChange={(e) => setPlanForm({ ...planForm, priceRupees: e.target.value })}
                    placeholder="e.g. 999"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-slate-600 dark:text-slate-300 mb-1">Period (days) *</label>
                  <input
                    required
                    type="number"
                    min="1"
                    max="3650"
                    step="1"
                    value={planForm.periodDays}
                    onChange={(e) => setPlanForm({ ...planForm, periodDays: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 cursor-pointer font-semibold text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={planForm.isActive}
                  onChange={(e) => setPlanForm({ ...planForm, isActive: e.target.checked })}
                  className="rounded border-slate-300 text-teal-600 focus:ring-teal-500"
                />
                Active (visible in Customer Portal)
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPlanFormOpen(false)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={planSaving}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-600 hover:bg-teal-700 disabled:opacity-50 text-white font-bold cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" /> {planSaving ? 'Saving...' : 'Save Plan'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
