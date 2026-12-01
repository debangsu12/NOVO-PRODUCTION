import React, { useEffect, useState } from 'react';
import { FolderTree, Plus, Trash2, Layers } from 'lucide-react';
import { adminApi } from '../../lib/adminApi';

interface Props {
  canManage: boolean;
}

export function CategoriesModule({ canManage }: Props) {
  const [categories, setCategories] = useState<any[]>([]);
  const [collections, setCollections] = useState<any[]>([]);
  const [catForm, setCatForm] = useState({ name: '', parentId: '', description: '' });
  const [colForm, setColForm] = useState({ name: '', description: '' });
  const [error, setError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const load = async () => {
    setError('');
    try {
      const res = await adminApi.getCategories();
      setCategories(res.categories || []);
      setCollections(res.collections || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load categories.');
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleAddCat = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await adminApi.createCategory(catForm);
      setCatForm({ name: '', parentId: '', description: '' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create category.');
    }
  };

  const handleAddCol = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await adminApi.createCollection(colForm);
      setColForm({ name: '', description: '' });
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create collection.');
    }
  };

  const handleDeleteCat = async (id: string) => {
    setError('');
    try {
      await adminApi.deleteCategory(id);
      setConfirmDeleteId(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete category.');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Categories & Collections Taxonomy</h2>
        <p className="text-xs text-slate-500">Organize parent categories, subcategories, and seasonal collections.</p>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-xs text-red-500">
          <span>{error}</span>
          <button type="button" onClick={load} className="font-bold underline cursor-pointer">
            Retry
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Categories */}
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <FolderTree className="w-4 h-4 text-teal-600" /> Product Categories
          </h3>

          {canManage && (
            <form onSubmit={handleAddCat} className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
              <input
                required
                placeholder="Category Name"
                value={catForm.name}
                onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
              <select
                value={catForm.parentId}
                onChange={(e) => setCatForm({ ...catForm, parentId: e.target.value })}
                className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              >
                <option value="">Top-Level Category</option>
                {categories.filter((c) => !c.parent_id).map((c) => (
                  <option key={c.id} value={c.id}>Sub of: {c.name}</option>
                ))}
              </select>
              <input
                placeholder="Short description"
                value={catForm.description}
                onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
                className="sm:col-span-2 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
              />
              <button type="submit" className="sm:col-span-2 py-2 rounded-lg bg-teal-600 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Add Category
              </button>
            </form>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {categories.map((c) => (
              <div key={c.id} className="py-2.5 flex items-center justify-between text-xs gap-2">
                <div>
                  <div className="font-bold text-slate-900 dark:text-white">
                    {c.parent_name ? <span className="text-slate-400 mr-1">{c.parent_name} /</span> : null}
                    {c.name}
                  </div>
                  <div className="text-[11px] text-slate-500">{c.description} · {c.product_count} products</div>
                </div>
                {canManage && (
                  confirmDeleteId === c.id ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleDeleteCat(c.id)}
                        className="px-2 py-1 rounded bg-red-600 text-white text-[10px] font-bold cursor-pointer"
                      >
                        Confirm
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1 rounded border border-slate-300 dark:border-slate-700 text-[10px] cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(c.id)}
                      className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Collections */}
        <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
          <h3 className="text-sm font-bold flex items-center gap-2">
            <Layers className="w-4 h-4 text-amber-500" /> Curated Collections
          </h3>

          {canManage && (
            <form onSubmit={handleAddCol} className="space-y-2.5 text-xs bg-slate-50 dark:bg-slate-900/60 p-3.5 rounded-xl border border-slate-200 dark:border-slate-800">
              <input
                required
                placeholder="Collection Name"
                value={colForm.name}
                onChange={(e) => setColForm({ ...colForm, name: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <input
                placeholder="Description"
                value={colForm.description}
                onChange={(e) => setColForm({ ...colForm, description: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
              <button type="submit" className="w-full py-2 rounded-lg bg-[#0F172A] dark:bg-teal-600 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer">
                <Plus className="w-3.5 h-3.5" /> Create Collection
              </button>
            </form>
          )}

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {collections.map((col) => (
              <div key={col.id} className="py-2.5 text-xs">
                <div className="font-bold text-slate-900 dark:text-white">{col.name}</div>
                <div className="text-[11px] text-slate-500">{col.description} · {col.product_count} linked products</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
