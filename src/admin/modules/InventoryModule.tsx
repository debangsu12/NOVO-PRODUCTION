import React, { useEffect, useState } from 'react';
import { PackageCheck, AlertTriangle, PlusCircle, SlidersHorizontal, History } from 'lucide-react';
import { adminApi } from '../../lib/adminApi';

interface Props {
  canAdjust: boolean;
}

const PAGE_SIZE = 20;

export function InventoryModule({ canAdjust }: Props) {
  const [items, setItems] = useState<any[]>([]);
  const [movements, setMovements] = useState<any[]>([]);
  const [purchases, setPurchases] = useState<any[]>([]);
  const [tab, setTab] = useState<'stock' | 'low' | 'movements' | 'purchases'>('stock');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [adjustError, setAdjustError] = useState('');
  const [purchaseError, setPurchaseError] = useState('');
  const [adjustItem, setAdjustItem] = useState<any | null>(null);
  const [adjustForm, setAdjustForm] = useState({ changeAmount: '0', reasonType: 'manual_adjustment', lowStockThreshold: '5', allowBackorder: false, isPreorder: false, notes: '' });
  const [purchaseModal, setPurchaseModal] = useState(false);
  const [purchaseForm, setPurchaseForm] = useState({ inventoryId: '', supplierName: '', invoiceRef: '', quantity: '20', unitCost: '400' });

  const load = async () => {
    setError('');
    try {
      const res = await adminApi.getInventory();
      setItems(res.items || []);
      setMovements(res.movements || []);
      setPurchases(res.purchases || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load inventory data.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const lowStockItems = items.filter((i) => Number(i.stock_quantity) <= Number(i.low_stock_threshold));

  const openAdjust = (item: any) => {
    setAdjustError('');
    setAdjustItem(item);
    setAdjustForm({
      changeAmount: '0',
      reasonType: 'manual_adjustment',
      lowStockThreshold: String(item.low_stock_threshold || 5),
      allowBackorder: Number(item.allow_backorder) === 1,
      isPreorder: Number(item.is_preorder) === 1,
      notes: '',
    });
  };

  const handleSaveAdjust = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustItem) return;
    setAdjustError('');
    try {
      await adminApi.adjustInventory(adjustItem.id, {
        ...adjustForm,
        changeAmount: Number(adjustForm.changeAmount),
        lowStockThreshold: Number(adjustForm.lowStockThreshold),
        ...(adjustItem.version != null ? { expectedVersion: adjustItem.version } : {}),
      });
      setAdjustItem(null);
      load();
    } catch (err) {
      setAdjustError(err instanceof Error ? err.message : 'Unable to adjust inventory.');
      if (err instanceof Error && err.message.toLowerCase().includes('conflict')) {
        load();
      }
    }
  };

  const handleSavePurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setPurchaseError('');
    try {
      await adminApi.createPurchaseRestock({
        ...purchaseForm,
        quantity: Number(purchaseForm.quantity),
        unitCost: Number(purchaseForm.unitCost),
      });
      setPurchaseModal(false);
      load();
    } catch (err) {
      setPurchaseError(err instanceof Error ? err.message : 'Unable to record supplier restock.');
    }
  };

  const displayedItems = tab === 'low' ? lowStockItems : items;
  const activeList = tab === 'movements' ? movements : tab === 'purchases' ? purchases : displayedItems;
  const totalPages = Math.max(1, Math.ceil(activeList.length / PAGE_SIZE));
  const pagedItems = displayedItems.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pagedMovements = movements.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Inventory & Supply Operations</h2>
          <p className="text-xs text-slate-500">Real-time SKU stock levels, low-stock alerts, manual adjustments, and supplier restocks.</p>
        </div>
        {canAdjust && (
          <button
            type="button"
            onClick={() => {
              setPurchaseForm({ inventoryId: items[0]?.id || '', supplierName: 'Novo Studio Supply', invoiceRef: `PO-${Date.now().toString().slice(-5)}`, quantity: '20', unitCost: '450' });
              setPurchaseModal(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-md cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" /> Record Supplier Restock
          </button>
        )}
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-xs text-red-500">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-bold underline cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'stock', label: `All SKUs (${items.length})`, icon: PackageCheck },
          { id: 'low', label: `Low / Out of Stock (${lowStockItems.length})`, icon: AlertTriangle },
          { id: 'movements', label: `Movement Ledger (${movements.length})`, icon: History },
          { id: 'purchases', label: `Supplier Purchases (${purchases.length})`, icon: PlusCircle },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => { setTab(t.id as any); setPage(1); }}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
              tab === t.id
                ? 'bg-[#0F172A] dark:bg-teal-600 text-white'
                : 'bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
            }`}
          >
            <t.icon className="w-3.5 h-3.5" />
            {t.label}
          </button>
        ))}
      </div>

      {(tab === 'stock' || tab === 'low') && (
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 uppercase border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">SKU & Product</th>
                  <th className="py-3 px-4">Stock Qty</th>
                  <th className="py-3 px-4">Alert Threshold</th>
                  <th className="py-3 px-4">Supplier & Mode</th>
                  <th className="py-3 px-4 text-right">Adjust</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {pagedItems.map((i) => {
                  const isOut = Number(i.stock_quantity) === 0;
                  const isLow = Number(i.stock_quantity) <= Number(i.low_stock_threshold);
                  return (
                    <tr key={i.id}>
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-900 dark:text-white">
                          {i.product_name} {i.variant_title ? <span className="text-teal-600">({i.variant_title})</span> : null}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">{i.sku}</div>
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2.5 py-1 rounded-md font-mono font-bold ${
                            isOut
                              ? 'bg-red-100 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                              : isLow
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          }`}
                        >
                          {i.stock_quantity} {isOut ? 'OUT' : isLow ? 'LOW' : 'OK'}
                        </span>
                      </td>
                      <td className="py-3 px-4 font-mono">{i.low_stock_threshold}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">
                        <div>{i.supplier_name}</div>
                        <div className="text-[10px] text-slate-400">
                          {Number(i.allow_backorder) === 1 ? 'Backorder Enabled' : 'Strict Stock'} · {Number(i.is_preorder) === 1 ? 'Pre-Order' : 'Ready'}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {canAdjust && (
                          <button
                            type="button"
                            onClick={() => openAdjust(i)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-teal-600 hover:text-white font-bold cursor-pointer"
                          >
                            <SlidersHorizontal className="w-3 h-3" /> Adjust
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {displayedItems.length > PAGE_SIZE && (
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span>Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, displayedItems.length)} of {displayedItems.length} SKUs</span>
              <div className="flex gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer">Prev</button>
                <span className="font-mono self-center">{page} / {totalPages}</span>
                <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer">Next</button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'movements' && (
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 uppercase border-b border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">SKU / Product</th>
                  <th className="py-3 px-4">Reason</th>
                  <th className="py-3 px-4">Change</th>
                  <th className="py-3 px-4">Qty Flow</th>
                  <th className="py-3 px-4">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {pagedMovements.map((m) => (
                  <tr key={m.id}>
                    <td className="py-2.5 px-4 font-mono text-slate-500">{String(m.created_at).slice(0, 16)}</td>
                    <td className="py-2.5 px-4">
                      <div className="font-semibold">{m.product_name}</div>
                      <div className="font-mono text-[10px] text-slate-500">{m.sku}</div>
                    </td>
                    <td className="py-2.5 px-4 font-mono">{m.reason_type}</td>
                    <td className={`py-2.5 px-4 font-mono font-bold ${Number(m.change_amount) >= 0 ? 'text-emerald-600' : 'text-red-500'}`}>
                      {Number(m.change_amount) >= 0 ? `+${m.change_amount}` : m.change_amount}
                    </td>
                    <td className="py-2.5 px-4 font-mono">{m.previous_qty} → {m.new_qty}</td>
                    <td className="py-2.5 px-4 text-slate-500">{m.employee_code || 'CHECKOUT'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {movements.length > PAGE_SIZE && (
            <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
              <span>Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, movements.length)} of {movements.length} movements</span>
              <div className="flex gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))} className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer">Prev</button>
                <span className="font-mono self-center">{page} / {totalPages}</span>
                <button type="button" disabled={page >= totalPages} onClick={() => setPage((p) => Math.min(totalPages, p + 1))} className="px-3 py-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 cursor-pointer">Next</button>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'purchases' && (
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 uppercase border-b">
              <tr>
                <th className="py-3 px-4">Invoice Ref</th>
                <th className="py-3 px-4">Supplier</th>
                <th className="py-3 px-4">Product</th>
                <th className="py-3 px-4">Qty</th>
                <th className="py-3 px-4">Total Cost</th>
                <th className="py-3 px-4">Received By</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {purchases.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 px-4 font-mono font-bold">{p.invoice_ref}</td>
                  <td className="py-2.5 px-4">{p.supplier_name}</td>
                  <td className="py-2.5 px-4">{p.product_name}</td>
                  <td className="py-2.5 px-4 font-mono">+{p.quantity}</td>
                  <td className="py-2.5 px-4 font-mono font-bold">₹{p.total_cost}</td>
                  <td className="py-2.5 px-4">{p.received_by_name}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Adjust Stock Modal */}
      {adjustItem && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleSaveAdjust} className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-3 text-xs">
            <h3 className="text-base font-bold">Adjust Stock: {adjustItem.sku}</h3>
            <p className="text-slate-500">Current Stock: <span className="font-mono font-bold text-teal-600">{adjustItem.stock_quantity}</span></p>
            {adjustError && <div className="p-2.5 rounded-lg bg-red-500/10 text-red-500 font-semibold">{adjustError}</div>}
            <div>
              <label className="block font-semibold mb-1">Quantity Delta (+ to add, - to write off)</label>
              <input type="number" step="1" required value={adjustForm.changeAmount} onChange={(e) => setAdjustForm({ ...adjustForm, changeAmount: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono" />
            </div>
            <div>
              <label className="block font-semibold mb-1">Reason Type</label>
              <select value={adjustForm.reasonType} onChange={(e) => setAdjustForm({ ...adjustForm, reasonType: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
                <option value="manual_adjustment">Manual Audit Correction</option>
                <option value="purchase_restock">Purchase Restock</option>
                <option value="return_restock">Return Restock</option>
                <option value="damage_writeoff">Damage / Loss Write-Off</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1">Low-Stock Alert Threshold</label>
              <input type="number" min="0" value={adjustForm.lowStockThreshold} onChange={(e) => setAdjustForm({ ...adjustForm, lowStockThreshold: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
            </div>
            <div className="flex gap-4 pt-1">
              <label className="inline-flex items-center gap-1.5 font-semibold">
                <input type="checkbox" checked={adjustForm.allowBackorder} onChange={(e) => setAdjustForm({ ...adjustForm, allowBackorder: e.target.checked })} />
                Allow Backorder
              </label>
              <label className="inline-flex items-center gap-1.5 font-semibold">
                <input type="checkbox" checked={adjustForm.isPreorder} onChange={(e) => setAdjustForm({ ...adjustForm, isPreorder: e.target.checked })} />
                Pre-Order Mode
              </label>
            </div>
            <input placeholder="Audit note..." value={adjustForm.notes} onChange={(e) => setAdjustForm({ ...adjustForm, notes: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setAdjustItem(null)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white font-bold cursor-pointer">Apply Adjustment</button>
            </div>
          </form>
        </div>
      )}

      {/* Supplier Purchase Modal */}
      {purchaseModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleSavePurchase} className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-3 text-xs">
            <h3 className="text-base font-bold">Record Supplier Purchase Restock</h3>
            {purchaseError && <div className="p-2.5 rounded-lg bg-red-500/10 text-red-500 font-semibold">{purchaseError}</div>}
            <select value={purchaseForm.inventoryId} onChange={(e) => setPurchaseForm({ ...purchaseForm, inventoryId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100">
              {items.map((i) => <option key={i.id} value={i.id}>{i.sku} — {i.product_name}</option>)}
            </select>
            <input required placeholder="Supplier Name" value={purchaseForm.supplierName} onChange={(e) => setPurchaseForm({ ...purchaseForm, supplierName: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
            <input required placeholder="Supplier Invoice Ref" value={purchaseForm.invoiceRef} onChange={(e) => setPurchaseForm({ ...purchaseForm, invoiceRef: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono" />
            <div className="grid grid-cols-2 gap-2">
              <input required type="number" min="1" placeholder="Quantity" value={purchaseForm.quantity} onChange={(e) => setPurchaseForm({ ...purchaseForm, quantity: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
              <input required type="number" min="0" placeholder="Unit Cost (INR)" value={purchaseForm.unitCost} onChange={(e) => setPurchaseForm({ ...purchaseForm, unitCost: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => { setPurchaseError(''); setPurchaseModal(false); }} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white font-bold cursor-pointer">Receive Stock</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
