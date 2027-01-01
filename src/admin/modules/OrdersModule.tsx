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
  AlertTriangle,
  Download,
  IndianRupee,
  ShieldCheck,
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
  canManagePayments: boolean;
}

const ORDER_STATUSES = [
  'all', 'pending', 'processing', 'partially_shipped', 'shipped',
  'delivered', 'cancelled', 'returned', 'partially_refunded', 'refunded', 'failed_delivery',
];

const PAGE_SIZE = 20;

function PaymentBadge({ status }: { status: string }) {
  const s = String(status || 'pending').toLowerCase();
  if (s === 'paid') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
        Paid
      </span>
    );
  }
  if (s === 'refunded' || s === 'partially_refunded') {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-red-500/15 text-red-600 dark:text-red-400">
        {s.replace(/_/g, ' ')}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-amber-500/15 text-amber-700 dark:text-amber-300">
      Payment Pending
    </span>
  );
}

export function OrdersModule({ canProcess, canRefund, canManagePayments }: Props) {
  const [orders, setOrders] = useState<any[]>([]);
  const [legalReviewDone, setLegalReviewDone] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [drawerError, setDrawerError] = useState('');
  const [paymentMessage, setPaymentMessage] = useState('');
  const [refundError, setRefundError] = useState('');
  const [pendingDestructiveStatus, setPendingDestructiveStatus] = useState<string | null>(null);
  const [detail, setDetail] = useState<any | null>(null);
  const [refundOpen, setRefundOpen] = useState(false);
  const [refundForm, setRefundForm] = useState({ refundType: 'full' as 'full' | 'partial', amount: '0', reason: 'Client requested refund' });
  const [statusNote, setStatusNote] = useState('');

  // Manual Payment state
  const [payForm, setPayForm] = useState({
    method: 'UPI' as 'UPI' | 'Bank transfer' | 'Cash' | 'Other',
    amount: '',
    reference: '',
    note: '',
  });
  const [paySubmitting, setPaySubmitting] = useState(false);

  // Legacy Auto-Paid inspection state
  const [legacyOpen, setLegacyOpen] = useState(false);
  const [legacyOrders, setLegacyOrders] = useState<any[]>([]);
  const [legacyLoading, setLegacyLoading] = useState(false);
  const [legacyError, setLegacyError] = useState('');
  const [reversalTargetId, setReversalTargetId] = useState<string | null>(null);
  const [reversalReason, setReversalReason] = useState('');
  const [reversalSubmitting, setReversalSubmitting] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await adminApi.getOrders(statusFilter, search);
      setOrders(res.orders || []);
      if (typeof res.legalReviewDone === 'boolean') {
        setLegalReviewDone(res.legalReviewDone);
      }
      setPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load orders.');
    } finally {
      setLoading(false);
    }
  };

  const loadLegacyOrders = async () => {
    setLegacyLoading(true);
    setLegacyError('');
    try {
      const res = await adminApi.getLegacyAutoPaidOrders();
      setLegacyOrders(res.orders || []);
    } catch (err) {
      setLegacyError(err instanceof Error ? err.message : 'Unable to load legacy auto-paid orders.');
    } finally {
      setLegacyLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  useEffect(() => {
    loadLegacyOrders();
  }, []);

  const openOrder = async (id: string) => {
    setDrawerError('');
    setPaymentMessage('');
    setPendingDestructiveStatus(null);
    try {
      const d = await adminApi.getOrderDetail(id);
      setDetail(d);
      setStatusNote('');
      setPayForm({
        method: 'UPI',
        amount: d.balanceDue > 0 ? String(d.balanceDue) : '',
        reference: '',
        note: '',
      });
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

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setDrawerError('');
    setPaymentMessage('');
    const amt = Number(payForm.amount);
    if (!Number.isFinite(amt) || amt <= 0) {
      setDrawerError('Enter a valid positive payment amount.');
      return;
    }
    if ((payForm.method === 'UPI' || payForm.method === 'Bank transfer') && !payForm.reference.trim()) {
      setDrawerError(`A payment reference number is required for ${payForm.method}.`);
      return;
    }
    setPaySubmitting(true);
    try {
      const res = await adminApi.recordOrderPayment(detail.order.id, {
        amount: amt,
        method: payForm.method,
        reference: payForm.reference.trim() || undefined,
        note: payForm.note.trim() || undefined,
      });
      const activatedCount = Array.isArray(res.activatedSubscriptions) ? res.activatedSubscriptions.length : 0;
      setPaymentMessage(
        res.orderPaymentStatus === 'paid'
          ? `Payment recorded. Order marked PAID.${res.pointsCredited > 0 ? ` ${res.pointsCredited} Novo Points credited.` : ''}${activatedCount > 0 ? ` ${activatedCount} subscription${activatedCount > 1 ? 's' : ''} activated.` : ''}`
          : `Partial payment recorded. Remaining due: ₹${Number(res.balanceDue || 0).toLocaleString('en-IN')}.`
      );
      await openOrder(detail.order.id);
      load();
      loadLegacyOrders();
    } catch (err) {
      setDrawerError(err instanceof Error ? err.message : 'Failed to record payment.');
    } finally {
      setPaySubmitting(false);
    }
  };

  const handleExportLegacyCsv = () => {
    const headers = ['order_number', 'created_at', 'customer_name', 'customer_email', 'final_total', 'payment_method', 'latest_txn_ref'];
    const rows = legacyOrders.map((o) =>
      headers
        .map((h) => {
          const val = String(o[h] ?? '');
          return `"${val.replace(/"/g, '""')}"`;
        })
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `legacy-auto-paid-orders-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleMarkNotReceived = async (orderId: string) => {
    if (!reversalReason.trim()) {
      setLegacyError('Please enter a reason before marking payment as not received.');
      return;
    }
    setReversalSubmitting(true);
    setLegacyError('');
    try {
      await adminApi.markOrderNotReceived(orderId, reversalReason.trim());
      setReversalTargetId(null);
      setReversalReason('');
      await Promise.all([loadLegacyOrders(), load()]);
      if (detail && detail.order.id === orderId) {
        await openOrder(orderId);
      }
    } catch (err) {
      setLegacyError(err instanceof Error ? err.message : 'Failed to reverse order payment status.');
    } finally {
      setReversalSubmitting(false);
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
      {!legalReviewDone && (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/35 px-4 py-3 flex items-center gap-2 text-xs text-amber-800 dark:text-amber-300 font-bold">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-500" />
          <span>Privacy notice has not been reviewed by a lawyer yet. Update the review flag in Settings &gt; Legal once reviewed.</span>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Orders & Fulfillment Pipeline</h2>
          <p className="text-xs text-slate-500">Manage order workflows, manual payment confirmation, shipments, refunds, invoices & pick lists.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setLegacyOpen((v) => !v)}
            className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs font-bold cursor-pointer"
          >
            <AlertTriangle className="w-4 h-4" />
            Orders marked paid by the old system ({legacyOrders.length})
          </button>
          <button
            type="button"
            onClick={() => downloadPickListPdf(orders.filter((o) => ['pending', 'processing'].includes(o.status)))}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#0F172A] dark:bg-teal-600 text-white text-xs font-bold shadow-md cursor-pointer"
          >
            <ClipboardList className="w-4 h-4" /> Download Fulfillment Pick List PDF
          </button>
        </div>
      </div>

      {/* Legacy Auto-Paid Inspection Panel */}
      {legacyOpen && (
        <div className="rounded-2xl bg-amber-500/5 border border-amber-500/30 p-4 space-y-3 text-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
                Orders marked paid by the old system
              </h3>
              <p className="text-slate-500">
                Historical orders auto-flagged with legacy gateway references before manual verification was enforced. Reverse safely if funds were never received.
              </p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={loadLegacyOrders}
                className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-bold cursor-pointer"
              >
                Refresh
              </button>
              <button
                type="button"
                onClick={handleExportLegacyCsv}
                disabled={legacyOrders.length === 0}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-800 text-white font-bold disabled:opacity-40 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" /> Export CSV
              </button>
            </div>
          </div>

          {legacyError && (
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-red-500 font-semibold">
              {legacyError}
            </div>
          )}

          {legacyLoading ? (
            <div className="py-4 text-slate-500">Checking historical orders...</div>
          ) : legacyOrders.length === 0 ? (
            <div className="py-4 text-emerald-600 dark:text-emerald-400 font-semibold">
              No legacy auto-paid orders found.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0F172A]">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 uppercase border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">Order #</th>
                    <th className="py-2.5 px-3">Customer</th>
                    <th className="py-2.5 px-3">Amount</th>
                    <th className="py-2.5 px-3">Legacy Ref</th>
                    <th className="py-2.5 px-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {legacyOrders.map((lo) => (
                    <React.Fragment key={lo.id}>
                      <tr>
                        <td className="py-2.5 px-3 font-mono font-bold">{lo.order_number}</td>
                        <td className="py-2.5 px-3">
                          <div className="font-semibold">{lo.customer_name}</div>
                          <div className="text-[10px] text-slate-500">{lo.customer_email}</div>
                        </td>
                        <td className="py-2.5 px-3 font-mono font-bold">₹{Number(lo.final_total).toLocaleString('en-IN')}</td>
                        <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                          {lo.latest_txn_ref || lo.payment_gateway_ref || 'N/A'}
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          {canManagePayments && (
                            <button
                              type="button"
                              onClick={() => {
                                setReversalTargetId(reversalTargetId === lo.id ? null : lo.id);
                                setReversalReason('');
                                setLegacyError('');
                              }}
                              className="px-2.5 py-1 rounded-lg bg-amber-600 text-white font-bold text-[11px] cursor-pointer"
                            >
                              Mark as not received
                            </button>
                          )}
                        </td>
                      </tr>
                      {reversalTargetId === lo.id && (
                        <tr className="bg-amber-500/5">
                          <td colSpan={5} className="p-3">
                            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                              <input
                                type="text"
                                value={reversalReason}
                                onChange={(e) => setReversalReason(e.target.value)}
                                placeholder="Reason (required, e.g. Bank statement shows no credit)..."
                                className="flex-1 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                              />
                              <div className="flex gap-2 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setReversalTargetId(null);
                                    setReversalReason('');
                                  }}
                                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                                >
                                  Cancel
                                </button>
                                <button
                                  type="button"
                                  disabled={reversalSubmitting}
                                  onClick={() => handleMarkNotReceived(lo.id)}
                                  className="px-3 py-1.5 rounded-lg bg-red-600 text-white font-bold disabled:opacity-50 cursor-pointer"
                                >
                                  {reversalSubmitting ? 'Reversing...' : 'Confirm Not Received'}
                                </button>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="Search by Order / Invoice #, INT-PA code, Customer name, or email..."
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
                      {(o.subscription_code || o.token_number) && (
                        <div className="mt-0.5 flex flex-wrap gap-1">
                          {o.subscription_code && (
                            <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 font-mono text-[10px] font-bold">
                              {o.subscription_code}
                            </span>
                          )}
                          {o.token_number && (
                            <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-mono text-[10px] font-bold">
                              Token #{o.token_number}
                            </span>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-semibold">{o.customer_name}</div>
                      <div className="text-[11px] text-slate-500">{o.customer_email}</div>
                      <div className="text-[10px] font-mono text-teal-700 dark:text-teal-300 mt-0.5">
                        {o.intl_customer_code || 'Guest'}
                      </div>
                    </td>
                    <td className="py-3 px-4 space-y-1">
                      <div className="font-bold">{o.payment_method}</div>
                      <PaymentBadge status={o.payment_status} />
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
                <div className="flex items-center gap-2.5">
                  <h3 className="text-lg font-extrabold font-mono">{detail.order.order_number}</h3>
                  <PaymentBadge status={detail.order.payment_status} />
                </div>
                <p className="text-xs text-slate-500 mt-0.5">
                  Customer: {detail.order.customer_name} ({detail.order.customer_email})
                  {detail.order.customer_phone ? ` · ${detail.order.customer_phone}` : ''}
                </p>
                <p className="text-[11px] font-mono text-teal-700 dark:text-teal-300 mt-0.5">
                  Customer Code: <strong>{detail.order.customer_ref_code || detail.order.intl_customer_code || '000000000 (Guest)'}</strong>
                </p>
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

            {paymentMessage && (
              <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
                {paymentMessage}
              </div>
            )}

            {/* Payment Ledger & Manual Payment Recording */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-3 bg-slate-50/70 dark:bg-slate-900/50">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold uppercase text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <IndianRupee className="w-4 h-4 text-teal-600" /> Payment Ledger
                </span>
                <div className="flex flex-wrap gap-3 font-mono text-[11px]">
                  <span>Total: <strong>₹{Number(detail.order.final_total || 0).toLocaleString('en-IN')}</strong></span>
                  <span className="text-emerald-600 dark:text-emerald-400">Paid: <strong>₹{Number(detail.paidTotal || 0).toLocaleString('en-IN')}</strong></span>
                  <span className="text-amber-600 dark:text-amber-400">Due: <strong>₹{Number(detail.balanceDue || 0).toLocaleString('en-IN')}</strong></span>
                  {Number(detail.pointsCredited || 0) > 0 && (
                    <span className="text-teal-600 dark:text-teal-400">+{detail.pointsCredited} pts credited</span>
                  )}
                </div>
              </div>

              {(detail.payments || []).length > 0 && (
                <div className="space-y-1.5">
                  {detail.payments.map((p: any) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold">
                          <span className="font-mono font-bold">{p.transaction_ref}</span> · {p.gateway}
                        </div>
                        <div className="text-[11px] text-slate-500 truncate">{p.gateway_payload_summary}</div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="font-mono font-bold">₹{Number(p.amount || 0).toLocaleString('en-IN')}</div>
                        <div
                          className={`text-[10px] font-bold uppercase ${
                            p.status === 'success'
                              ? 'text-emerald-600'
                              : p.status === 'failed'
                              ? 'text-red-500'
                              : 'text-amber-600'
                          }`}
                        >
                          {p.status}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {canManagePayments &&
                Number(detail.balanceDue || 0) > 0 &&
                !['cancelled', 'refunded'].includes(String(detail.order.status)) && (
                  <form onSubmit={handleRecordPayment} className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="font-bold text-slate-800 dark:text-slate-200">Record payment received</div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">Method</label>
                        <select
                          value={payForm.method}
                          onChange={(e) => setPayForm({ ...payForm, method: e.target.value as any })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        >
                          <option value="UPI">UPI</option>
                          <option value="Bank transfer">Bank transfer</option>
                          <option value="Cash">Cash</option>
                          <option value="Other">Other</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">Amount (₹)</label>
                        <input
                          type="number"
                          step="0.01"
                          min="0.01"
                          max={detail.balanceDue}
                          required
                          value={payForm.amount}
                          onChange={(e) => setPayForm({ ...payForm, amount: e.target.value })}
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Reference {(payForm.method === 'UPI' || payForm.method === 'Bank transfer') ? '(Required)' : '(Optional)'}
                        </label>
                        <input
                          type="text"
                          value={payForm.reference}
                          onChange={(e) => setPayForm({ ...payForm, reference: e.target.value })}
                          required={payForm.method === 'UPI' || payForm.method === 'Bank transfer'}
                          placeholder="UTR / Txn ID..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">Note (Optional)</label>
                        <input
                          type="text"
                          value={payForm.note}
                          onChange={(e) => setPayForm({ ...payForm, note: e.target.value })}
                          placeholder="Verification note..."
                          className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={paySubmitting}
                        className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold cursor-pointer"
                      >
                        {paySubmitting ? 'Saving...' : 'Confirm Payment Received'}
                      </button>
                    </div>
                  </form>
                )}
            </div>

            {/* Delivery & Consent Metadata */}
            {(detail.order.delivery_method_name || detail.consent || Number(detail.order.shipping_charge || 0) > 0) && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-2">
                <div className="font-bold uppercase text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-teal-600" /> Delivery & Privacy Consent
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <span className="text-slate-500">Delivery:</span>{' '}
                    <strong>
                      {detail.order.delivery_method_name || 'Standard'}
                      {detail.order.delivery_option_label ? ` (${detail.order.delivery_option_label})` : ''}
                    </strong>{' '}
                    · <span className="font-mono">₹{Number(detail.order.shipping_charge || 0).toLocaleString('en-IN')}</span>
                  </div>
                  <div>
                    <span className="text-slate-500">Notice Consent:</span>{' '}
                    {detail.consent ? (
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        Accepted (v{detail.consent.notice_version}) · {String(detail.consent.consented_at).slice(0, 16)}
                        {detail.consent.marketing_opt_in ? ' · Promos OK' : ''}
                      </span>
                    ) : (
                      <span className="text-slate-400">Legacy / not captured</span>
                    )}
                  </div>
                </div>
                {detail.order.shippingAddress?.line1 && (
                  <div className="text-slate-600 dark:text-slate-300">
                    Address: {detail.order.shippingAddress.line1}
                    {detail.order.shippingAddress.line2 ? `, ${detail.order.shippingAddress.line2}` : ''},{' '}
                    {detail.order.shippingAddress.city}, {detail.order.shippingAddress.state}{' '}
                    {detail.order.shippingAddress.postalCode}
                  </div>
                )}
              </div>
            )}

            {/* Linked Subscriptions */}
            {Array.isArray(detail.subscriptions) && detail.subscriptions.length > 0 && (
              <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-4 text-xs space-y-2">
                <div className="font-bold uppercase text-indigo-700 dark:text-indigo-300">
                  Linked Subscriptions ({detail.subscriptions.length})
                </div>
                <div className="space-y-2">
                  {detail.subscriptions.map((sub: any) => {
                    const disp = String(sub.displayStatus || sub.status || 'pending').toLowerCase();
                    const badgeCls =
                      disp === 'active'
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : disp === 'expired'
                        ? 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                        : 'bg-amber-500/15 text-amber-700 dark:text-amber-300';
                    return (
                      <div key={sub.id} className="p-3 rounded-lg bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                        <div className="space-y-0.5">
                          <div className="font-bold text-slate-900 dark:text-white">{sub.plan_name}</div>
                          <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300">
                            Code: <strong>{sub.subscription_code}</strong> · Token: <strong>#{sub.token_number}</strong>
                          </div>
                          {(sub.starts_at || sub.ends_at) && (
                            <div className="text-[11px] text-slate-500">
                              {sub.starts_at ? `Start: ${String(sub.starts_at).slice(0, 10)}` : ''}
                              {sub.ends_at ? ` · End: ${String(sub.ends_at).slice(0, 10)}` : ''}
                            </div>
                          )}
                        </div>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${badgeCls}`}>
                          {disp}
                        </span>
                      </div>
                    );
                  })}
                </div>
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
                <div className="text-slate-500">
                  Discount: -₹{detail.order.discount_amount} | Service Fee: ₹{detail.order.service_fee} | Delivery: ₹{detail.order.shipping_charge || 0}
                </div>
                {detail.order.service_charge_notice && (
                  <div className="text-[11px] font-sans text-slate-500">
                    {detail.order.service_charge_notice}
                  </div>
                )}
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
