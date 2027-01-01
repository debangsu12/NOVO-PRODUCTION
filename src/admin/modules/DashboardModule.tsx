import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  ShoppingCart,
  Users,
  IndianRupee,
  AlertTriangle,
  LifeBuoy,
  Eye,
  TrendingDown,
  BarChart3,
  Clock,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';

interface Props {
  onNavigateTab: (tab: string) => void;
}

export function DashboardModule({ onNavigateTab }: Props) {
  const [range, setRange] = useState<'7d' | '30d' | '90d' | '1y' | 'all'>('30d');
  const [granularity, setGranularity] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadAnalytics = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminApi.getAnalytics(range, granularity);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load store analytics.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAnalytics();
  }, [range, granularity]);

  if (loading && !data) {
    return <div className="p-8 text-sm text-slate-500">Loading live SQL store metrics...</div>;
  }

  if (error && !data) {
    return (
      <div className="rounded-2xl bg-red-500/10 border border-red-500/30 p-6 flex items-center justify-between gap-4 text-xs">
        <span className="text-red-500 font-semibold">{error}</span>
        <button
          type="button"
          onClick={loadAnalytics}
          className="px-4 py-2 rounded-xl bg-red-600 text-white font-bold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  const kpis = data?.kpis || {};
  const series: Array<{ period: string; revenue: number; orders: number }> = data?.revenueSeries || [];
  const maxRev = Math.max(1, ...series.map((s) => Number(s.revenue || 0)));

  return (
    <div className="space-y-6">
      {data?.legalReviewDone === false && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-300">
          <span className="font-bold flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
            Privacy notice has not been reviewed by a lawyer yet.
          </span>
          <button
            type="button"
            onClick={() => {
              try {
                window.sessionStorage.setItem('novo_settings_subtab', 'legal');
              } catch {
                // ignore
              }
              onNavigateTab('settings');
            }}
            className="text-xs font-extrabold underline cursor-pointer shrink-0 text-left sm:text-right"
          >
            Review in Settings &gt; Legal
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-500/10 border border-red-500/30 p-3 flex items-center justify-between text-xs text-red-500">
          <span>{error}</span>
          <button type="button" onClick={loadAnalytics} className="font-bold underline cursor-pointer">
            Retry
          </button>
        </div>
      )}
      {/* Header + Date Filters */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white tracking-tight">
            Executive Store Analytics & KPIs
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live transactional aggregations directly from order, inventory, traffic & CRM ledgers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            {(['7d', '30d', '90d', '1y', 'all'] as const).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`px-3 py-1 rounded-lg text-xs font-bold uppercase cursor-pointer transition-colors ${
                  range === r
                    ? 'bg-teal-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {r}
              </button>
            ))}
          </div>

          <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-800 p-1">
            {(['daily', 'weekly', 'monthly'] as const).map((g) => (
              <button
                key={g}
                type="button"
                onClick={() => setGranularity(g)}
                className={`px-3 py-1 rounded-lg text-xs font-bold capitalize cursor-pointer transition-colors ${
                  granularity === g ? 'bg-[#0F172A] dark:bg-teal-500 text-white' : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {g}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 shadow-sm">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Net Revenue (Paid Only)</span>
            <IndianRupee className="w-4 h-4 text-teal-600" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-2">
            ₹{Number(kpis.netRevenue || 0).toLocaleString('en-IN')}
          </div>
          <div className="text-[11px] text-teal-600 dark:text-teal-400 font-semibold mt-1">
            AOV: ₹{Number(kpis.avgOrderValue || 0).toLocaleString('en-IN')}
            {data?.canFinancial && kpis.estimatedProfit != null ? ` · Est. Margin: ₹${Number(kpis.estimatedProfit).toLocaleString('en-IN')}` : ''}
          </div>
          <div className="mt-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-[11px] font-semibold text-amber-600 dark:text-amber-400 flex items-center justify-between">
            <span>Awaiting Payment</span>
            <span className="font-mono font-bold">
              ₹{Number(kpis.awaitingPayment || 0).toLocaleString('en-IN')} ({kpis.awaitingPaymentCount || 0})
            </span>
          </div>
        </div>

        <div
          onClick={() => onNavigateTab('orders')}
          className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 shadow-sm cursor-pointer hover:border-teal-500/50 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Orders Processed</span>
            <ShoppingCart className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-2">{kpis.totalOrders || 0}</div>
          <div className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold mt-1">
            {kpis.pendingOrders || 0} pending · {kpis.exceptionOrders || 0} cancelled/refunded
          </div>
        </div>

        <div
          onClick={() => onNavigateTab('customers')}
          className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 shadow-sm cursor-pointer hover:border-teal-500/50 transition-colors"
        >
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Customers & Conversion</span>
            <Users className="w-4 h-4 text-blue-500" />
          </div>
          <div className="text-2xl font-extrabold text-slate-900 dark:text-white mt-2">{kpis.totalCustomers || 0}</div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold mt-1">
            {kpis.vipCustomers || 0} VIPs · {kpis.conversionRate || 0}% store conversion ({kpis.visits || 0} visits)
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-2.5">
          <button
            type="button"
            onClick={() => onNavigateTab('inventory')}
            className="w-full flex items-center justify-between text-xs p-2 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 font-bold cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5" /> Low Stock Alerts
            </span>
            <span className="font-mono">{kpis.lowStockCount || 0} SKUs</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigateTab('tickets')}
            className="w-full flex items-center justify-between text-xs p-2 rounded-lg bg-teal-50 dark:bg-teal-950/40 text-teal-800 dark:text-teal-300 font-bold cursor-pointer"
          >
            <span className="inline-flex items-center gap-1.5">
              <LifeBuoy className="w-3.5 h-3.5" /> Open Tickets
            </span>
            <span className="font-mono">{kpis.openTicketCount || 0} Active</span>
          </button>
        </div>
      </div>

      {/* Revenue Timeline Chart + Status Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-teal-600" />
              Revenue Trend ({granularity.toUpperCase()})
            </h3>
            <span className="text-xs text-slate-500 font-mono">{series.length} periods</span>
          </div>

          {series.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-slate-400">No order data in selected window.</div>
          ) : (
            <div className="h-56 flex items-end gap-2 pt-6 overflow-x-auto">
              {series.map((pt) => {
                const hPct = Math.max(8, Math.round((Number(pt.revenue) / maxRev) * 100));
                return (
                  <div key={pt.period} className="flex-1 min-w-[36px] flex flex-col items-center gap-1.5 group">
                    <div className="text-[10px] font-mono font-bold text-teal-600 opacity-0 group-hover:opacity-100 transition-opacity">
                      ₹{Number(pt.revenue).toLocaleString('en-IN')}
                    </div>
                    <div
                      style={{ height: `${hPct}%` }}
                      className="w-full max-w-[38px] rounded-t-lg bg-gradient-to-t from-teal-600 to-teal-400 group-hover:from-amber-500 group-hover:to-amber-400 transition-all"
                      title={`${pt.period}: ₹${pt.revenue} (${pt.orders} orders)`}
                    />
                    <div className="text-[10px] font-mono text-slate-500 truncate max-w-full">
                      {pt.period.slice(-5)}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
            <Clock className="w-4 h-4 text-amber-500" />
            Order Status Distribution
          </h3>
          <div className="space-y-3">
            {(data?.statusBreakdown || []).map((st: any) => (
              <div key={st.status} className="flex items-center justify-between text-xs p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60">
                <span className="font-bold capitalize text-slate-800 dark:text-slate-200">
                  {String(st.status).replace(/_/g, ' ')}
                </span>
                <div className="text-right">
                  <span className="font-mono font-bold text-teal-600">{st.count} orders</span>
                  <div className="text-[10px] font-mono text-slate-500">₹{Number(st.amount).toLocaleString('en-IN')}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Product Performance: Top Selling, Most Viewed, Declining, Top Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-4">
            <TrendingUp className="w-4 h-4 text-emerald-600" />
            Best-Selling & Highest Revenue Products
          </h3>
          <div className="space-y-2.5">
            {(data?.topProducts || []).map((p: any, idx: number) => (
              <div key={p.product_id} className="flex items-center justify-between text-xs py-2 border-b border-slate-100 dark:border-slate-800/60 last:border-0">
                <div className="min-w-0 pr-3">
                  <span className="font-mono text-slate-400 mr-2">#{idx + 1}</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{p.product_name}</span>
                  <span className="ml-2 font-mono text-[10px] text-slate-500">{p.product_code}</span>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-mono font-bold text-teal-600">₹{Number(p.revenue).toLocaleString('en-IN')}</div>
                  <div className="text-[10px] text-slate-500">{p.units_sold} sold</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
              <Eye className="w-4 h-4 text-blue-500" />
              Most Viewed Products & Categories
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {(data?.topCategories || []).slice(0, 4).map((c: any) => (
                <div key={c.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-xs">
                  <div className="font-bold text-slate-800 dark:text-slate-200 truncate">{c.name}</div>
                  <div className="text-teal-600 font-mono font-bold mt-1">₹{Number(c.revenue).toLocaleString('en-IN')}</div>
                  <div className="text-[10px] text-slate-500">{c.orders_count} orders</div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2 mb-3">
              <TrendingDown className="w-4 h-4 text-amber-500" />
              Low-Velocity / Attention Needed Products
            </h3>
            <div className="space-y-2">
              {(data?.decliningProducts || []).slice(0, 4).map((p: any) => (
                <div key={p.id} className="flex items-center justify-between text-xs py-1">
                  <span className="text-slate-700 dark:text-slate-300 truncate pr-3">{p.name}</span>
                  <span className="font-mono text-[11px] text-amber-600 shrink-0">{p.total_sold} sold · {p.view_count} views</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
