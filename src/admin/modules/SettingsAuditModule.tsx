import React, { useEffect, useState } from 'react';
import { Settings, Shield, Search, Check } from 'lucide-react';
import { adminApi } from '../../lib/adminApi';

export function SettingsModule() {
  const [map, setMap] = useState<Record<string, string>>({});
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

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

  useEffect(() => {
    loadSettings();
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
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">System Settings & Security Policies</h2>
        <p className="text-xs text-slate-500">Govern global store metadata, currency formatting, lockout thresholds, and session lifetimes.</p>
      </div>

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
