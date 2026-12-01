import React, { useEffect, useState } from 'react';
import { CreditCard, FileCheck, RotateCcw, Check } from 'lucide-react';
import { adminApi } from '../../lib/adminApi';

interface Props {
  canManage: boolean;
}

export function PaymentsModule({ canManage }: Props) {
  const [data, setData] = useState<{ payments: any[]; refunds: any[]; invoices: any[]; gatewaySettings: any[] }>({
    payments: [],
    refunds: [],
    invoices: [],
    gatewaySettings: [],
  });
  const [gwMap, setGwMap] = useState<Record<string, string>>({});
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    setError('');
    try {
      const res = await adminApi.getPayments();
      setData(res);
      const map: Record<string, string> = {};
      for (const s of res.gatewaySettings || []) {
        map[s.setting_key] = s.setting_value;
      }
      setGwMap(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load payment records.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSaveGateways = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await adminApi.updateGatewaySettings(gwMap);
      setSavedMsg('Payment gateway configurations updated.');
      setTimeout(() => setSavedMsg(''), 3000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update payment gateways.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Payments, Gateways, Refunds & Tax Invoices</h2>
        <p className="text-xs text-slate-500">Monitor transaction reconciliation across UPI, Razorpay, Stripe, PayPal, and review GST invoices.</p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-xs text-red-500">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-bold underline cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* Gateway Configuration Cards */}
      <form onSubmit={handleSaveGateways} className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-teal-600" /> Payment Gateway Integrations
          </h3>
          {canManage && (
            <button type="submit" className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer">
              <Check className="w-3.5 h-3.5" /> Save Gateways
            </button>
          )}
        </div>
        {savedMsg && <div className="text-xs text-emerald-600 font-bold">{savedMsg}</div>}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            { key: 'gateway_upi_enabled', label: 'UPI / QR Instant Pay' },
            { key: 'gateway_razorpay_enabled', label: 'Razorpay Checkout' },
            { key: 'gateway_stripe_enabled', label: 'Stripe Global Cards' },
            { key: 'gateway_paypal_enabled', label: 'PayPal Express' },
          ].map((gw) => {
            const enabled = gwMap[gw.key] === 'true';
            return (
              <div key={gw.key} className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <div>
                  <div className="font-bold">{gw.label}</div>
                  <div className="text-[10px] text-slate-500">{enabled ? 'Active & Verified' : 'Disabled'}</div>
                </div>
                <input
                  type="checkbox"
                  disabled={!canManage}
                  checked={enabled}
                  onChange={(e) => setGwMap({ ...gwMap, [gw.key]: e.target.checked ? 'true' : 'false' })}
                />
              </div>
            );
          })}
        </div>
      </form>

      {/* Transactions & Refunds */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
          <h3 className="text-sm font-bold mb-3 flex items-center gap-2"><FileCheck className="w-4 h-4 text-teal-600" /> Payment Transactions</h3>
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {data.payments.map((p) => (
              <div key={p.id} className="py-2.5 flex justify-between">
                <div>
                  <div className="font-mono font-bold">{p.transaction_ref}</div>
                  <div className="text-[11px] text-slate-500">{p.order_number} · {p.customer_name} · {p.gateway}</div>
                </div>
                <div className="text-right">
                  <div className="font-mono font-bold text-teal-600">₹{p.amount}</div>
                  <div className="uppercase text-[10px] font-bold">{p.status}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5">
          <h3 className="text-sm font-bold mb-3 flex items-center gap-2"><RotateCcw className="w-4 h-4 text-red-500" /> Refunds & Tax Invoices</h3>
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 text-xs">
            {data.refunds.map((r) => (
              <div key={r.id} className="py-2.5 flex justify-between bg-red-50/40 dark:bg-red-950/20 px-2 rounded-lg mb-1">
                <div>
                  <div className="font-bold text-red-600">REFUND ({r.refund_type}) · {r.order_number}</div>
                  <div className="text-[11px] text-slate-500">{r.reason}</div>
                </div>
                <div className="font-mono font-bold text-red-600">-₹{r.amount}</div>
              </div>
            ))}
            {data.invoices.slice(0, 12).map((inv) => (
              <div key={inv.id} className="py-2.5 flex justify-between">
                <div>
                  <div className="font-mono font-bold">{inv.invoice_number}</div>
                  <div className="text-[11px] text-slate-500">{inv.order_number} · {inv.customer_name}</div>
                </div>
                <div className="text-right">
                  <div className="font-mono font-bold">₹{inv.total_amount}</div>
                  <div className="text-[10px] text-slate-500">Tax: ₹{inv.tax_amount}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
