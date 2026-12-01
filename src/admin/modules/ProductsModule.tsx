import React, { useEffect, useState } from 'react';
import { Plus, Search, Copy, Edit3, Trash2, Layers, X, Check } from 'lucide-react';
import { adminApi } from '../../lib/adminApi';

interface Props {
  canWrite: boolean;
  canDelete: boolean;
}

const PAGE_SIZE = 20;

export function ProductsModule({ canWrite, canDelete }: Props) {
  const [products, setProducts] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState('active');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<any | null>(null);
  const [variantModalProduct, setVariantModalProduct] = useState<any | null>(null);
  const [variantForm, setVariantForm] = useState({ title: '', sku: '', size: '', color: '', regularPrice: '', salePrice: '', stockQuantity: '10' });
  const [error, setError] = useState('');
  const [listError, setListError] = useState('');
  const [variantError, setVariantError] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [form, setForm] = useState({
    name: '',
    productCode: '',
    sku: '',
    barcode: '',
    regularPrice: '',
    salePrice: '',
    categoryId: '',
    brand: 'Novo Production',
    status: 'published',
    stockQuantity: '25',
    lowStockThreshold: '5',
    shortDescription: '',
    detailedDescription: '',
    tagsText: '',
    isService: true,
  });

  const load = async () => {
    setLoading(true);
    setListError('');
    try {
      const [prodRes, catRes] = await Promise.all([adminApi.getProducts(statusFilter, search), adminApi.getCategories()]);
      setProducts(prodRes.products || []);
      setCategories(catRes.categories || []);
      setPage(1);
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Unable to load products.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [statusFilter]);

  const openNew = () => {
    setEditing('new');
    setError('');
    setForm({
      name: '',
      productCode: `NV${Date.now().toString().slice(-5)}`,
      sku: `SKU-${Date.now().toString().slice(-5)}`,
      barcode: '',
      regularPrice: '1999',
      salePrice: '1499',
      categoryId: categories[0]?.id || '',
      brand: 'Novo Production',
      status: 'published',
      stockQuantity: '25',
      lowStockThreshold: '5',
      shortDescription: '',
      detailedDescription: '',
      tagsText: '',
      isService: true,
    });
  };

  const openEdit = (p: any) => {
    setEditing(p);
    setError('');
    setForm({
      name: p.name,
      productCode: p.product_code,
      sku: p.sku,
      barcode: p.barcode || '',
      regularPrice: String(p.regular_price),
      salePrice: String(p.sale_price),
      categoryId: p.category_id || '',
      brand: p.brand || 'Novo Production',
      status: p.status,
      stockQuantity: String(p.base_stock || 0),
      lowStockThreshold: String(p.low_stock_threshold || 5),
      shortDescription: p.short_description || '',
      detailedDescription: p.detailed_description || '',
      tagsText: Array.isArray(p.tags) ? p.tags.join(', ') : '',
      isService: Number(p.is_service) === 1,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const payload = {
        ...form,
        regularPrice: Number(form.regularPrice),
        salePrice: Number(form.salePrice),
        stockQuantity: Number(form.stockQuantity),
        lowStockThreshold: Number(form.lowStockThreshold),
        tags: form.tagsText.split(',').map((t) => t.trim()).filter(Boolean),
      };
      if (editing === 'new') {
        await adminApi.createProduct(payload);
      } else {
        await adminApi.updateProduct(editing.id, {
          ...payload,
          ...(editing.version != null ? { expectedVersion: editing.version } : {}),
        });
      }
      setEditing(null);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save product.');
    }
  };

  const handleDuplicate = async (id: string) => {
    setListError('');
    try {
      await adminApi.duplicateProduct(id);
      load();
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Failed to duplicate product.');
    }
  };

  const handleDelete = async (id: string) => {
    setListError('');
    try {
      await adminApi.deleteProduct(id);
      setConfirmDeleteId(null);
      load();
    } catch (err) {
      setListError(err instanceof Error ? err.message : 'Failed to delete product.');
    }
  };

  const handleAddVariant = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!variantModalProduct) return;
    setVariantError('');
    try {
      await adminApi.addVariant(variantModalProduct.id, {
        ...variantForm,
        regularPrice: Number(variantForm.regularPrice || variantModalProduct.regular_price),
        salePrice: Number(variantForm.salePrice || variantModalProduct.sale_price),
        stockQuantity: Number(variantForm.stockQuantity || 10),
      });
      setVariantModalProduct(null);
      load();
    } catch (err) {
      setVariantError(err instanceof Error ? err.message : 'Failed to add variant.');
    }
  };

  const totalPages = Math.max(1, Math.ceil(products.length / PAGE_SIZE));
  const pagedProducts = products.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-slate-900 dark:text-white">Product & Service Catalog</h2>
          <p className="text-xs text-slate-500">Manage SKUs, regular/sale pricing, variants, publishing status, and tags.</p>
        </div>
        {canWrite && (
          <button
            type="button"
            onClick={openNew}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold shadow-md cursor-pointer"
          >
            <Plus className="w-4 h-4" /> Add New Product
          </button>
        )}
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
            placeholder="Search by product name, SKU, or product code..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs outline-none focus:border-teal-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 text-xs font-semibold outline-none"
        >
          <option value="active">Active (Excluding Archived)</option>
          <option value="all">All Statuses</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
          <option value="unpublished">Unpublished</option>
          <option value="archived">Archived</option>
        </select>
        <button
          type="button"
          onClick={load}
          className="px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-800 text-white text-xs font-bold cursor-pointer"
        >
          Filter
        </button>
      </div>

      {listError && (
        <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 flex items-center justify-between text-xs text-red-500">
          <span>{listError}</span>
          <button type="button" onClick={load} className="font-bold underline cursor-pointer">
            Retry
          </button>
        </div>
      )}

      {/* Product Table */}
      <div className="rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 dark:bg-slate-900/70 text-slate-500 uppercase border-b border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4">Product & Code</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Pricing</th>
                <th className="py-3 px-4">Stock</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {loading ? (
                <tr><td colSpan={6} className="p-6 text-center text-slate-500">Loading catalog...</td></tr>
              ) : pagedProducts.length === 0 ? (
                <tr><td colSpan={6} className="p-6 text-center text-slate-500">No products found.</td></tr>
              ) : (
                pagedProducts.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-900/40">
                    <td className="py-3 px-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-bold text-slate-900 dark:text-white">{p.name}</span>
                        {p.attributes?.pricingRule === 'photo_per_4' && (
                          <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 text-[10px] font-bold">
                            Per 4 Images
                          </span>
                        )}
                        {p.attributes?.pricingRule === 'video_over_300s' && (
                          <span className="px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 text-[10px] font-bold">
                            &gt;300s 2x Rate
                          </span>
                        )}
                        {p.attributes?.storefrontVisible === false && (
                          <span className="px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 text-[10px] font-bold">
                            Admin / Billing Only
                          </span>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {p.sku} · Code: {p.product_code}
                        {p.variants?.length > 0 && (
                          <span className="ml-2 text-teal-600 font-bold">({p.variants.length} variants)</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{p.category_name || 'Uncategorized'}</td>
                    <td className="py-3 px-4">
                      {(() => {
                        const isPriceNotSet = Boolean(
                          p.attributes?.priceNotSet || p.attributes?.pricingRule === 'price_not_set'
                        );
                        const reg = Number(p.regular_price || 0);
                        const sale = Number(p.sale_price || 0);
                        const isPhotoRule = p.attributes?.pricingRule === 'photo_per_4';
                        const isMissingPrice = !isPriceNotSet && (reg <= 0 || (!isPhotoRule && sale <= 0));

                        if (isPriceNotSet) {
                          return (
                            <span className="font-semibold text-amber-600 dark:text-amber-400">
                              Price on request
                            </span>
                          );
                        }
                        if (isMissingPrice) {
                          return (
                            <span className="px-2 py-0.5 rounded bg-rose-500/15 text-rose-600 dark:text-rose-400 font-bold text-[10px]">
                              Price missing
                            </span>
                          );
                        }
                        return (
                          <>
                            <span className="font-mono font-bold text-teal-600">Rs {sale.toFixed(2)}</span>
                            {reg > sale && (
                              <span className="ml-1.5 line-through text-slate-400 font-mono">
                                Rs {reg.toFixed(2)}
                              </span>
                            )}
                          </>
                        );
                      })()}
                    </td>
                    <td className="py-3 px-4 font-mono font-bold">
                      <span className={p.totalStock <= 5 ? 'text-amber-600' : 'text-slate-700 dark:text-slate-200'}>
                        {p.totalStock}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-md font-bold uppercase text-[10px] ${
                          p.status === 'published'
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : p.status === 'draft'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                            : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                        }`}
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1 whitespace-nowrap">
                      {canWrite && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            title="Edit Product"
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setVariantError('');
                              setVariantModalProduct(p);
                              setVariantForm({ title: '', sku: `${p.sku}-V2`, size: '', color: '', regularPrice: String(p.regular_price), salePrice: String(p.sale_price), stockQuantity: '10' });
                            }}
                            title="Add Variant"
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-teal-600 cursor-pointer"
                          >
                            <Layers className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDuplicate(p.id)}
                            title="Duplicate as Draft"
                            className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-blue-600 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                      {canDelete && (
                        confirmDeleteId === p.id ? (
                          <span className="inline-flex items-center gap-1 ml-1">
                            <button
                              type="button"
                              onClick={() => handleDelete(p.id)}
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
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(p.id)}
                            title="Delete / Archive Product"
                            className="p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 text-red-500 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {products.length > PAGE_SIZE && (
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs text-slate-500">
            <span>Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, products.length)} of {products.length} products</span>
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

      {/* Create / Edit Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 shadow-2xl max-h-[90vh] overflow-y-auto p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-lg font-bold">{editing === 'new' ? 'Create New Product' : `Edit: ${editing.name}`}</h3>
              <button type="button" onClick={() => setEditing(null)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {error && <div className="mt-3 p-3 rounded-lg bg-red-500/10 text-red-500 text-xs">{error}</div>}
            <form onSubmit={handleSave} className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Product Name</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Product Code</label>
                <input required disabled={editing !== 'new'} value={form.productCode} onChange={(e) => setForm({ ...form, productCode: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">SKU</label>
                <input required disabled={editing !== 'new'} value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent font-mono" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Regular Price (INR)</label>
                <input required type="number" min="0" value={form.regularPrice} onChange={(e) => setForm({ ...form, regularPrice: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Sale Price (INR)</label>
                <input required type="number" min="0" value={form.salePrice} onChange={(e) => setForm({ ...form, salePrice: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
              </div>
              <div>
                <label className="block font-semibold mb-1">Category</label>
                <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                  <option value="">None</option>
                  {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1">Publishing Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900">
                  <option value="published">Published (Live on Store)</option>
                  <option value="draft">Draft</option>
                  <option value="unpublished">Unpublished</option>
                  <option value="archived">Archived</option>
                </select>
              </div>
              {editing === 'new' && (
                <div>
                  <label className="block font-semibold mb-1">Initial Stock Quantity</label>
                  <input type="number" min="0" value={form.stockQuantity} onChange={(e) => setForm({ ...form, stockQuantity: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
                </div>
              )}
              <div>
                <label className="block font-semibold mb-1">Tags (comma separated)</label>
                <input value={form.tagsText} onChange={(e) => setForm({ ...form, tagsText: e.target.value })} placeholder="4K, Express, Pro" className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1">Detailed Description</label>
                <textarea rows={3} value={form.detailedDescription} onChange={(e) => setForm({ ...form, detailedDescription: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-transparent" />
              </div>
              <div className="sm:col-span-2 flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditing(null)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">Cancel</button>
                <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white font-bold flex items-center gap-1.5 cursor-pointer">
                  <Check className="w-3.5 h-3.5" /> Save Product
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add Variant Modal */}
      {variantModalProduct && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <form onSubmit={handleAddVariant} className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0F172A] border border-slate-200 dark:border-slate-800 p-6 space-y-3 text-xs">
            <h3 className="text-base font-bold">Add Variant to {variantModalProduct.name}</h3>
            {variantError && <div className="p-2.5 rounded-lg bg-red-500/10 text-red-500 font-semibold">{variantError}</div>}
            <input required placeholder="Variant Title (e.g. Large / Teal)" value={variantForm.title} onChange={(e) => setVariantForm({ ...variantForm, title: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
            <input required placeholder="Variant SKU" value={variantForm.sku} onChange={(e) => setVariantForm({ ...variantForm, sku: e.target.value })} className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 font-mono" />
            <div className="grid grid-cols-2 gap-2">
              <input placeholder="Size" value={variantForm.size} onChange={(e) => setVariantForm({ ...variantForm, size: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
              <input placeholder="Color" value={variantForm.color} onChange={(e) => setVariantForm({ ...variantForm, color: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
              <input type="number" min="0" placeholder="Sale Price" value={variantForm.salePrice} onChange={(e) => setVariantForm({ ...variantForm, salePrice: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
              <input type="number" min="0" placeholder="Stock Qty" value={variantForm.stockQuantity} onChange={(e) => setVariantForm({ ...variantForm, stockQuantity: e.target.value })} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100" />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setVariantModalProduct(null)} className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer">Cancel</button>
              <button type="submit" className="px-4 py-2 rounded-lg bg-teal-600 text-white font-bold cursor-pointer">Create Variant</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
