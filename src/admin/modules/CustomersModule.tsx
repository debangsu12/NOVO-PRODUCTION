import React, { useEffect, useState } from 'react';
import { Users, Search, Ban, CheckCircle, ShoppingBag } from 'lucide-react';
import { adminApi } from '../../lib/adminApi';

interface Props {
  canManage: boolean;
}

const PAGE_SIZE = 20;

export function CustomersModule({ canManage }: Props) {
  const [customers, setCustomers] = useState<any[]>([]);
  const [segment, setSegment] = useState('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [confirmBlockId, setConfirmBlockId] = useState<string | null>(null);
  const [selectedCustOrders, setSelectedCustOrders] = useState<{ customer: any; orders: any[] } | null>(null);

  const load = async () => {
    setError('');
    try {
      const res = await adminApi.getCustomers(segment, search);
      setCustomers(res.customers || []);
      setPage(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load customers.');
    }
  };

  useEffect(() => {
    load();
  }, [segment]);

  const handleToggleBlock = async (c: any) => {
    setError('');
    try {
      const nextStatus = c.status === 'blocked' ? 'active' : 'blocked';
      await adminApi.updateCustomer(c.id, { status: nextStatus });
      setConfirmBlockId(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update customer status.');
    }
  };

  const handleChangeSegment = async (c: any, seg: string) => {
    setError('');
    try {
      await adminApi.updateCustomer(c.id, { segment: seg });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update customer segment.');
    }
  };

  const viewOrders = async (c: any) => {
    setError('');
    try {
      const res = await adminApi.getCustomerOrders(c.id);
      setSelectedCustOrders({ customer: c, orders: res.orders || [] });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load customer order history.');
    }
  };

  const totalPages = Math.max(1, Math.ceil(customers.length / PAGE_SIZE));
  const pagedCustomers = customers.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Customer CRM & LTV Segmentation</h2>
        <p className="text-xs text-slate-500">Manage New, Repeat, VIP, High-Value, and Inactive customer segments and account statuses.</p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-xs text-red-500">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-bold underline cursor-pointer">
            Retry
          </button>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {['all', 'vip', 'high_value', 'repeat', 'new', 'inactive'].map((seg) => (
          <button
            key={seg}
            type="button"
            onClick={() => setSegment(seg)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold uppercase cursor-pointer ${
              segment === seg ? 'bg-teal-600 text-white' : 'bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            {seg.replace('_', ' ')}
          </button>
        ))}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load()}
            placeholder="Search customer name, email, INT-PA code, or CUST code..."
            className="w-full pl-9 pr-3 py-1.5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs text-slate-900 dark:text-slate-100"
          />
        </div>
      </div>

      <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 uppercase border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4">Customer</th>
                <th className="py-3 px-4">Segment</th>
                <th className="py-3 px-4">Orders</th>
                <th className="py-3 px-4">Lifetime Value (LTV)</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {pagedCustomers.map((c) => (
                <tr key={c.id}>
                  <td className="py-3 px-4">
                    <div className="font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                      <span>{c.full_name}</span>
                      {c.intl_customer_code && (
                        <span className="px-1.5 py-0.5 rounded bg-teal-500/15 text-teal-700 dark:text-teal-300 font-mono text-[10px] font-bold">
                          {c.intl_customer_code}
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {c.email}
                      {c.customer_code && c.customer_code !== c.intl_customer_code ? ` · ${c.customer_code}` : ''}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    {canManage ? (
                      <select
                        value={c.segment}
                        onChange={(e) => handleChangeSegment(c, e.target.value)}
                        className="px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-bold uppercase text-[10px]"
                      >
                        <option value="new">New</option>
                        <option value="repeat">Repeat</option>
                        <option value="high_value">High Value</option>
                        <option value="vip">VIP</option>
                        <option value="inactive">Inactive</option>
                      </select>
                    ) : (
                      <span className="uppercase font-bold text-teal-600">{c.segment}</span>
                    )}
                  </td>
                  <td className="py-3 px-4 font-mono font-bold">{c.total_orders}</td>
                  <td className="py-3 px-4 font-mono font-bold text-teal-600">₹{Number(c.ltv).toLocaleString('en-IN')}</td>
                  <td className="py-3 px-4">
                    <span className={`px-2 py-0.5 rounded-md font-bold uppercase text-[10px] ${c.status === 'active' ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300' : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'}`}>
                      {c.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right space-x-1.5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => viewOrders(c)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold cursor-pointer"
                    >
                      <ShoppingBag className="w-3 h-3" /> Orders
                    </button>
                    {canManage && (
                      c.status !== 'blocked' && confirmBlockId === c.id ? (
                        <span className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => handleToggleBlock(c)}
                            className="px-2 py-1 rounded bg-red-600 text-white text-[10px] font-bold cursor-pointer"
                          >
                            Confirm Block
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmBlockId(null)}
                            className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[10px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => (c.status === 'blocked' ? handleToggleBlock(c) : setConfirmBlockId(c.id))}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-bold cursor-pointer ${
                            c.status === 'blocked' ? 'bg-emerald-600 text-white' : 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                          }`}
                        >
                          {c.status === 'blocked' ? <><CheckCircle className="w-3 h-3" /> Activate</> : <><Ban className="w-3 h-3" /> Block</>}
                        </button>
                      )
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {customers.length > PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, customers.length)} of {customers.length} customers</span>
            <div className="flex gap-2">
              <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer">Prev</button>
              <span className="font-mono self-center">{page} / {totalPages}</span>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer">Next</button>
            </div>
          </div>
        )}
      </div>

      {selectedCustOrders && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#0F172A] border p-6 space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <h3 className="text-base font-bold flex items-center gap-2"><Users className="w-4 h-4 text-teal-600" /> {selectedCustOrders.customer.full_name} — Order History</h3>
              <button type="button" onClick={() => setSelectedCustOrders(null)} className="font-bold text-slate-500 cursor-pointer">Close</button>
            </div>
            {selectedCustOrders.orders.length === 0 ? (
              <p className="text-slate-500">No orders placed yet.</p>
            ) : (
              selectedCustOrders.orders.map((o) => (
                <div key={o.id} className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/60 flex justify-between">
                  <div>
                    <div className="font-mono font-bold">{o.order_number}</div>
                    <div className="text-[11px] text-slate-500">{String(o.created_at).slice(0, 16)}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono font-bold text-teal-600">₹{o.final_total}</div>
                    <div className="uppercase text-[10px] font-bold">{o.status}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
