import React, { useEffect, useState } from 'react';
import {
  Search,
  FileText,
  Printer,
  RotateCcw,
  Eye,
  X,
  Truck,
  CheckCircle2,
  ClipboardList,
} from 'lucide-react';
import { adminApi } from '../../lib/adminApi';
import {
  downloadOrderInvoicePdf,
  downloadPackingSlipPdf,
  downloadPaymentReceiptPdf,
  downloadPickListPdf,
} from '../../utils/adminPdfGenerator';

interface Props {
  canProcess: boolean;
  canRefund: boolean;
}

const ORDER_STATUSES = [
  'all', 'pending', 'processing', 'partially_shipped', 'shipped',
  'delivered', 'cancelled', 'returned', 'partially_refunded', 'refunded', 'failed_delivery',
];

const PAGE_SIZE = 20;

export function OrdersModule({ canProcess, canRefund }: Props) {
  const [orders, setOrders] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [drawerError, setDrawerError] = useState('');
  const [refundError, setRefundError] = useState('');
  const [pendingDestructiveStatus, setPendingDestructiveStatus] = useState<string | null>(null);
  const [detail, setDetail] = useState<any | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundForm, setRefundForm] = useState({ refundType: 'full' as 'full' | 'partial', amount: '0', reason: 'Client requested refund' });
  const [statusNote, setStatusNote] = useState('');

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminApi.getOrders(statusFilter, search);
      setOrders(res.orders || []);
      setPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const openOrder = async (id: string) => {
    setDrawerError('');
    setPendingDestructiveStatus(null);
    try {
      const d = await adminApi.getOrderDetail(id);
      setDetail(d);
      setStatusNote('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to open order details.');
    }
  };

  const handleStatusChange = async (newStatus: string, confirmed = false) => {
    if (!detail) return;
    if ((newStatus === 'cancelled' || newStatus === 'returned') && !confirmed) {
      setPendingDestructiveStatus(newStatus);
      return;
    }
    setDrawerError('');
    setPendingDestructiveStatus(null);
    try {
      await adminApi.updateOrderStatus(detail.order.id, newStatus, statusNote);
      await openOrder(detail.order.id);
      load();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Failed to update order status.');
    }
  };

  const totalRefunded = detail
    ? (detail.refunds || []).reduce((sum: number, r: any) => sum + Number(r.amount || 0), 0)
    : 0;
  const remainingRefundable = detail ? Math.max(0, Number(detail.order.final_total || 0) - totalRefunded) : 0;

  const handleRefund = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setRefundError('');
    try {
      await adminApi.refundOrder(detail.order.id, {
        refundType: refundForm.refundType,
        amount: refundForm.refundType === 'full' ? remainingRefundable : Number(refundForm.amount),
        reason: refundForm.reason,
      });
      setRefundOpen(false);
      await openOrder(detail.order.id);
      load();
    } catch (err) {
      setRefundError(err instanceof Error ? err.message : 'Unable to process refund.');
    }
  };

  const totalPages = Math.max(1, Math.ceil(orders.length / PAGE_SIZE));
  const pagedOrders = orders.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Orders & Fulfillment Pipeline</h2>
          <p className="text-xs text-slate-500">Manage order workflows, shipments, cancellations, returns, refunds, invoices & pick lists.</p>
        </div>
        <button
          type="button"
          onClick={() => downloadPickListPdf(orders.filter((o) => ['pending', 'processing'].includes(o.status)))}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F172A] dark:bg-teal-600 text-white text-xs font-bold shadow-md cursor-pointer"
        >
          <ClipboardList className="w-4 h-4" /> Download Fulfillment Pick List PDF
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="Search by Order #, Customer name, or email..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs font-semibold capitalize"
        >
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>
          ))}
        </select>
        <button type="button" onClick={load} className="px-4 py-2.5 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer">
          Search
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-xs text-red-500">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-bold underline cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* Table */}
      <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 uppercase border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4">Order # & Date</th>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Payment</th>
                <th className="py-3 px-4">Total</th>
                <th className="py-3 px-4">Order Status</th>
                <th className="py-3 px-4 text-right">Inspect</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {loading && orders.length === 0 ? (
                <tr><td colSpan={6} className="p-6 text-center text-slate-500">Loading orders...</td></tr>
              ) : pagedOrders.length === 0 ? (
                <tr><td colSpan={6} className="p-6 text-center text-slate-500">No orders match your filter.</td></tr>
              ) : (
                pagedOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-900/40">
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-slate-900 dark:text-white">{o.order_number}</div>
                      <div className="text-[10px] font-mono text-slate-500">{String(o.created_at).slice(0, 16)}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold">{o.customer_name}</div>
                      <div className="text-[11px] text-slate-500">{o.customer_email}</div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-bold">{o.payment_method}</div>
                      <div className="text-[10px] uppercase text-teal-600 font-bold">{o.payment_status}</div>
                    </td>
                    <td className="py-3 px-4 font-mono font-bold">₹{Number(o.final_total).toLocaleString('en-IN')}</td>
                    <td className="py-3 px-4">
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-bold uppercase bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200">
                        {String(o.status).replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openOrder(o.id)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300 font-bold hover:bg-teal-600 hover:text-white cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" /> Open
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {orders.length > PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, orders.length)} of {orders.length} orders</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Prev
              </button>
              <span className="font-mono self-center">{page} / {totalPages}</span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Order Detail Drawer */}
      {detail && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex justify-end">
          <div className="w-full max-w-2xl bg-white dark:bg-[#0F172A] h-full overflow-y-auto p-6 space-y-5 border-l border-slate-200 dark:border-slate-800 shadow-2xl">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="text-lg font-extrabold font-mono">{detail.order.order_number}</h3>
                <p className="text-xs text-slate-500">Customer: {detail.order.customer_name} ({detail.order.customer_email})</p>
              </div>
              <button type="button" onClick={() => setDetail(null)} className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* PDF Downloads */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => downloadOrderInvoicePdf(detail)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-teal-600 text-white text-xs font-bold cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5" /> Tax Invoice PDF
              </button>
              <button
                type="button"
                onClick={() => downloadPaymentReceiptPdf(detail)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-800 text-white text-xs font-bold cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" /> Payment Receipt PDF
              </button>
              <button
                type="button"
                onClick={() => downloadPackingSlipPdf(detail)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-amber-600 text-white text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" /> Packing Slip PDF
              </button>
              {canRefund && detail.order.payment_status !== 'refunded' && remainingRefundable > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setRefundError('');
                    setRefundForm({ refundType: 'full', amount: String(remainingRefundable), reason: 'Customer refund approved' });
                    setRefundOpen(true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-red-600 text-white text-xs font-bold cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Issue Refund
                </button>
              )}
            </div>

            {drawerError && (
              <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-500 font-semibold">
                {drawerError}
              </div>
            )}

            {/* Status Advancement */}
            {canProcess && (
              <div className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2.5 text-xs">
                <div className="font-bold flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-teal-600" /> Advance Fulfillment Status (Current: <span className="uppercase text-teal-600">{detail.order.status}</span>)
                </div>
                <input
                  placeholder="Optional staff fulfillment note..."
                  value={statusNote}
                  onChange={(e) => setStatusNote(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                />
                <div className="flex flex-wrap gap-1.5">
                  {['processing', 'partially_shipped', 'shipped', 'delivered', 'cancelled', 'returned'].map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => handleStatusChange(st)}
                      className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-teal-600 hover:text-white font-bold uppercase text-[10px] cursor-pointer"
                    >
                      Mark {st.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
                {pendingDestructiveStatus && (
                  <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-amber-700 dark:text-amber-300">
                      Confirm marking order <strong className="uppercase">{pendingDestructiveStatus}</strong> (restores inventory stock)?
                    </span>
                    <div className="flex gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setPendingDestructiveStatus(null)}
                        className="px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatusChange(pendingDestructiveStatus, true)}
                        className="px-2.5 py-1 rounded bg-red-600 text-white font-bold cursor-pointer"
                      >
                        Confirm
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Line Items */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-2">
              <div className="font-bold text-slate-700 dark:text-slate-300 uppercase">Order Line Items</div>
              {detail.items.map((it: any) => (
                <div key={it.id} className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800 last:border-0">
                  <div>
                    <div className="font-bold">{it.product_name} {it.variant_label ? `(${it.variant_label})` : ''}</div>
                    <div className="font-mono text-[10px] text-slate-500">SKU: {it.sku} · Qty: {it.quantity}</div>
                  </div>
                  <div className="font-mono font-bold">₹{Number(it.line_total).toLocaleString('en-IN')}</div>
                </div>
              ))}
              <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1 text-right font-mono">
                <div className="text-slate-500">Discount: -₹{detail.order.discount_amount} | Service Fee: ₹{detail.order.service_fee}</div>
                <div className="text-sm font-extrabold text-teal-600">Final Total: ₹{detail.order.final_total}</div>
              </div>
            </div>

            {/* Order History Timeline */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-2">
              <div className="font-bold uppercase text-slate-600 dark:text-slate-400">Order Timeline & Audit Trail</div>
              {detail.history.map((h: any) => (
                <div key={h.id} className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800/60 last:border-0">
                  <div>
                    <span className="font-bold uppercase text-teal-600">{h.new_status}</span>
                    <span className="text-slate-500 ml-2">{h.note}</span>
                  </div>
                  <span className="font-mono text-[10px] text-slate-400">{String(h.created_at).slice(0, 16)}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Refund Modal */}
      {refundOpen && detail && (
        <div className="fixed inset-0 z-[60] bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleRefund} className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-3 text-xs">
            <h3 className="text-base font-bold text-red-600">Process Financial Refund — {detail.order.order_number}</h3>
            {refundError && <div className="p-2.5 rounded-lg bg-red-500/10 text-red-500 font-semibold">{refundError}</div>}
            <select
              value={refundForm.refundType}
              onChange={(e) => setRefundForm({ ...refundForm, refundType: e.target.value as 'full' | 'partial' })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            >
              <option value="full">Full Remaining Refund (₹{remainingRefundable})</option>
              <option value="partial">Partial Refund</option>
            </select>
            {refundForm.refundType === 'partial' && (
              <input
                type="number"
                min="1"
                max={remainingRefundable}
                value={refundForm.amount}
                onChange={(e) => setRefundForm({ ...refundForm, amount: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                placeholder={`Partial refund amount (max ₹${remainingRefundable})`}
              />
            )}
            <textarea
              required
              rows={2}
              value={refundForm.reason}
              onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              placeholder="Refund justification..."
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRefundOpen(false)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-red-600 text-white font-bold cursor-pointer">Confirm Refund</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
