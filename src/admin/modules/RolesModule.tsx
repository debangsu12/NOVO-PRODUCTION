import React, { useEffect, useState } from 'react';
import { ShieldCheck, Plus, Check } from 'lucide-react';
import { adminApi } from '../../lib/adminApi';

interface Props {
  canManage: boolean;
}

export function RolesModule({ canManage }: Props) {
  const [roles, setRoles] = useState<any[]>([]);
  const [permissions, setPermissions] = useState<any[]>([]);
  const [selectedRoleId, setSelectedRoleId] = useState<string>('');
  const [selectedPerms, setSelectedPerms] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);
  const [newRole, setNewRole] = useState({ name: '', description: '' });
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');

  const load = async () => {
    setError('');
    try {
      const res = await adminApi.getRoles();
      setRoles(res.roles || []);
      setPermissions(res.permissions || []);
      if (!selectedRoleId && res.roles?.length > 0) {
        setSelectedRoleId(res.roles[0].id);
        setSelectedPerms(res.roles[0].permissionCodes || []);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load roles and permissions.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const activeRole = roles.find((r) => r.id === selectedRoleId);

  const handleSelectRole = (r: any) => {
    setSelectedRoleId(r.id);
    setSelectedPerms(r.permissionCodes || []);
    setStatusMsg('');
    setError('');
  };

  const togglePerm = (code: string) => {
    if (!canManage || activeRole?.slug === 'super_admin') return;
    setSelectedPerms((prev) => (prev.includes(code) ? prev.filter((x) => x !== code) : [...prev, code]));
  };

  const handleSaveMatrix = async () => {
    if (!activeRole) return;
    setError('');
    setStatusMsg('');
    try {
      await adminApi.updateRole(activeRole.id, {
        name: activeRole.name,
        description: activeRole.description,
        permissionCodes: selectedPerms,
      });
      setStatusMsg('RBAC permissions saved and enforced immediately.');
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save RBAC matrix.');
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const res = await adminApi.createRole({
        name: newRole.name,
        description: newRole.description,
        permissionCodes: ['dashboard.view'],
      });
      setCreating(false);
      setNewRole({ name: '', description: '' });
      await load();
      setSelectedRoleId(res.id);
      setSelectedPerms(['dashboard.view']);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create custom role.');
    }
  };

  // Group permissions by module
  const grouped = permissions.reduce((acc: Record<string, any[]>, p) => {
    acc[p.module] = acc[p.module] || [];
    acc[p.module].push(p);
    return acc;
  }, {});

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">RBAC Roles & Permission Matrix</h2>
          <p className="text-xs text-slate-500">Define default or custom administrative roles and strictly govern API & UI privileges.</p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => setCreating(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Create Custom Role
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

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Role List */}
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800">
          {roles.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => handleSelectRole(r)}
              className={`w-full text-left p-4 cursor-pointer transition-colors ${
                selectedRoleId === r.id ? 'bg-teal-50/70 dark:bg-teal-950/30 border-l-4 border-teal-600' : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-white">{r.name}</span>
                <span className="text-[10px] font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                  {r.employeeCount} staff
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">{r.description}</p>
            </button>
          ))}
        </div>

        {/* Permission Checkboxes */}
        <div className="lg:col-span-2 rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-5">
          {activeRole && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-200 dark:border-slate-800">
                <div>
                  <h3 className="text-base font-bold flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-teal-600" />
                    {activeRole.name} Permissions ({selectedPerms.length})
                  </h3>
                  <p className="text-xs text-slate-500">{activeRole.description}</p>
                </div>
                {canManage && activeRole.slug !== 'super_admin' && (
                  <button
                    type="button"
                    onClick={handleSaveMatrix}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-teal-600 text-white text-xs font-bold cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" /> Save Permission Matrix
                  </button>
                )}
              </div>

              {statusMsg && <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-600 text-xs font-semibold">{statusMsg}</div>}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Object.entries(grouped).map(([mod, list]) => (
                  <div key={mod} className="p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-2.5">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-teal-600">{mod}</div>
                    {list.map((p) => {
                      const checked = activeRole.slug === 'super_admin' || selectedPerms.includes(p.code);
                      return (
                        <label key={p.id} className="flex items-start gap-2.5 text-xs cursor-pointer">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={!canManage || activeRole.slug === 'super_admin'}
                            onChange={() => togglePerm(p.code)}
                            className="mt-0.5"
                          />
                          <div>
                            <div className="font-bold text-slate-800 dark:text-slate-200">{p.label}</div>
                            <div className="text-[10px] font-mono text-slate-400">{p.code}</div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {creating && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleCreateRole} className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-3 text-xs">
            <h3 className="text-base font-bold">Create Custom RBAC Role</h3>
            <input required placeholder="Role Name (e.g. Junior Video Coordinator)" value={newRole.name} onChange={(e) => setNewRole({ ...newRole, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
            <textarea rows={2} placeholder="Role description & scope..." value={newRole.description} onChange={(e) => setNewRole({ ...newRole, description: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setCreating(false)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white font-bold cursor-pointer">Create Role</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
