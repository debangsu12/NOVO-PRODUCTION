import React, { useEffect, useState } from 'react';
import { Truck, Globe2, Plus, Save } from 'lucide-react';
import { adminApi } from '../../lib/adminApi';

export function ShippingModule() {
  const [zones, setZones] = useState<any[]>([]);
  const [shipments, setShipments] = useState<any[]>([]);
  const [zoneForm, setZoneForm] = useState({ name: '', regionsText: '', baseRate: '99', perKgRate: '40', freeShippingThreshold: '2500', carriersText: 'BlueDart, DHL Express' });
  const [editingShipment, setEditingShipment] = useState<Record<string, { carrier: string; trackingNumber: string; status: string }>>({});
  const [error, setError] = useState('');
  const [statusMsg, setStatusMsg] = useState('');

  const load = async () => {
    setError('');
    try {
      const res = await adminApi.getShipping();
      setZones(res.zones || []);
      setShipments(res.shipments || []);
      const map: Record<string, any> = {};
      for (const s of res.shipments || []) {
        map[s.id] = { carrier: s.carrier, trackingNumber: s.tracking_number, status: s.status };
      }
      setEditingShipment(map);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load shipping configuration.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAddZone = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setStatusMsg('');
    try {
      await adminApi.createShippingZone({
        name: zoneForm.name,
        regions: zoneForm.regionsText.split(',').map((s) => s.trim()).filter(Boolean),
        baseRate: Number(zoneForm.baseRate),
        perKgRate: Number(zoneForm.perKgRate),
        freeShippingThreshold: Number(zoneForm.freeShippingThreshold),
        carriers: zoneForm.carriersText.split(',').map((s) => s.trim()).filter(Boolean),
      });
      setZoneForm({ name: '', regionsText: '', baseRate: '99', perKgRate: '40', freeShippingThreshold: '2500', carriersText: 'BlueDart, DHL Express' });
      setStatusMsg('Shipping zone added.');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to add shipping zone.');
    }
  };

  const handleSaveShipment = async (id: string) => {
    const patch = editingShipment[id];
    if (!patch) return;
    setError('');
    setStatusMsg('');
    try {
      await adminApi.updateShipment(id, patch);
      setStatusMsg('Shipment tracking updated.');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update shipment.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Shipping Zones, Carriers & Live Tracking</h2>
        <p className="text-xs text-slate-500">Configure regional shipping zones, free-shipping thresholds, and assign carrier tracking numbers.</p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-xs text-red-500">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-bold underline cursor-pointer">
            Retry
          </button>
        </div>
      )}
      {statusMsg && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-600 font-semibold">
          {statusMsg}
        </div>
      )}

      {/* Shipping Zones */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <form onSubmit={handleAddZone} className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 space-y-3 text-xs">
          <h3 className="text-sm font-bold flex items-center gap-2"><Globe2 className="w-4 h-4 text-teal-600" /> Add Shipping Zone</h3>
          <input required placeholder="Zone Name (e.g. APAC Express)" value={zoneForm.name} onChange={(e) => setZoneForm({ ...zoneForm, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
          <input required placeholder="Regions (comma separated)" value={zoneForm.regionsText} onChange={(e) => setZoneForm({ ...zoneForm, regionsText: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
          <div className="grid grid-cols-2 gap-2">
            <input type="number" min="0" placeholder="Base ₹" value={zoneForm.baseRate} onChange={(e) => setZoneForm({ ...zoneForm, baseRate: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
            <input type="number" min="0" placeholder="Free > ₹" value={zoneForm.freeShippingThreshold} onChange={(e) => setZoneForm({ ...zoneForm, freeShippingThreshold: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
          </div>
          <input placeholder="Carriers (DHL, FedEx...)" value={zoneForm.carriersText} onChange={(e) => setZoneForm({ ...zoneForm, carriersText: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
          <button type="submit" className="w-full py-2 rounded-lg bg-teal-600 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer">
            <Plus className="w-3.5 h-3.5" /> Create Zone
          </button>
        </form>

        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
          {zones.map((z) => (
            <div key={z.id} className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 text-xs space-y-2">
              <div className="font-bold text-sm text-slate-900 dark:text-white">{z.name}</div>
              <div className="text-slate-500">Regions: {(z.regions || []).join(', ')}</div>
              <div className="font-mono text-teal-600 font-bold">
                Base: ₹{z.base_rate} + ₹{z.per_kg_rate}/kg · Free &gt; ₹{z.free_shipping_threshold}
              </div>
              <div className="flex flex-wrap gap-1.5 pt-1">
                {(z.carriers || []).map((c: string) => (
                  <span key={c} className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-bold">{c}</span>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Live Shipments Updater */}
      <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
        <h3 className="text-sm font-bold flex items-center gap-2"><Truck className="w-4 h-4 text-amber-500" /> Active Order Shipments</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 uppercase border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-2.5 px-3">Order #</th>
                <th className="py-2.5 px-3">Carrier</th>
                <th className="py-2.5 px-3">Tracking #</th>
                <th className="py-2.5 px-3">Shipment Status</th>
                <th className="py-2.5 px-3 text-right">Update</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {shipments.map((s) => {
                const ed = editingShipment[s.id] || { carrier: s.carrier, trackingNumber: s.tracking_number, status: s.status };
                return (
                  <tr key={s.id}>
                    <td className="py-2.5 px-3">
                      <div className="font-mono font-bold">{s.order_number}</div>
                      <div className="text-[10px] text-slate-500">{s.customer_name}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        value={ed.carrier}
                        onChange={(e) => setEditingShipment({ ...editingShipment, [s.id]: { ...ed, carrier: e.target.value } })}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 w-36"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <input
                        value={ed.trackingNumber}
                        onChange={(e) => setEditingShipment({ ...editingShipment, [s.id]: { ...ed, trackingNumber: e.target.value } })}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono w-32"
                      />
                    </td>
                    <td className="py-2.5 px-3">
                      <select
                        value={ed.status}
                        onChange={(e) => setEditingShipment({ ...editingShipment, [s.id]: { ...ed, status: e.target.value } })}
                        className="px-2 py-1 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
                      >
                        <option value="label_created">Label Created</option>
                        <option value="picked_up">Picked Up</option>
                        <option value="in_transit">In Transit</option>
                        <option value="out_for_delivery">Out For Delivery</option>
                        <option value="delivered">Delivered</option>
                        <option value="failed_attempt">Failed Attempt</option>
                        <option value="returned">Returned</option>
                      </select>
                    </td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        type="button"
                        onClick={() => handleSaveShipment(s.id)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-600 text-white font-bold cursor-pointer"
                      >
                        <Save className="w-3 h-3" /> Save
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
