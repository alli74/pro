import React, { useEffect, useState } from 'react';
import { Edit2, Plus, Trash2, X } from 'lucide-react';
import { useAdminApi, useAdminLiveSync, useAdminPermissions } from './adminApi';
import { useStore } from '../context/StoreContext';
import { getLocalizedCategoryText, getLocalizedProductText, translateServerError } from '../i18n';
import type { Category, Coupon, Product } from '../types';

interface CouponFormState {
  id?: number;
  code: string;
  discount_type: 'percentage' | 'fixed';
  discount_value: string;
  min_order_amount: string;
  max_uses: string;
  starts_at: string;
  expires_at: string;
  category_id: number | null;
  product_id: number | null;
  is_active: number;
}

function parseCouponDateBoundary(raw: string, bound: 'start' | 'end'): number {
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return new Date(`${trimmed}T${bound === 'start' ? '00:00:00.000' : '23:59:59.999'}`).getTime();
  }
  return new Date(trimmed).getTime();
}

export function AdminCoupons() {
  const { adminFetch } = useAdminApi();
  const { can } = useAdminPermissions();
  const canCreate = can('coupons.create');
  const canEdit = can('coupons.edit');
  const canDelete = can('coupons.delete');
  const canViewCategories = can('categories.view');
  const canViewProducts = can('products.view');
  const { showToast, refreshStore, categories: storeCategories, products: storeProducts, lang, t } = useStore();
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [categories, setCategories] = useState<Category[]>(storeCategories);
  const [products, setProducts] = useState<Product[]>(storeProducts);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [editing, setEditing] = useState<CouponFormState | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Coupon | null>(null);

  const getCouponComputedState = (c: Coupon): { code: string; label: string; tone: string } => {
    if (!c.is_active) {
      return { code: 'disabled', label: t('admin.coupons.statusDisabled'), tone: 'text-zinc-500 dark:text-zinc-400' };
    }
    const now = Date.now();
    if (c.starts_at && parseCouponDateBoundary(c.starts_at, 'start') > now) {
      return { code: 'scheduled', label: t('admin.coupons.statusScheduled'), tone: 'text-amber-600 dark:text-amber-400' };
    }
    if (c.expires_at && parseCouponDateBoundary(c.expires_at, 'end') < now) {
      return { code: 'expired', label: t('admin.coupons.statusExpired'), tone: 'text-red-600 dark:text-red-400' };
    }
    if (c.max_uses !== null && c.used_count >= c.max_uses) {
      return { code: 'limit', label: t('admin.coupons.statusLimitReached'), tone: 'text-amber-600 dark:text-amber-400' };
    }
    return { code: 'valid', label: t('admin.coupons.statusActive'), tone: 'text-emerald-600 dark:text-emerald-400' };
  };

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [cp, cats, prods] = await Promise.all([
        adminFetch<Coupon[]>('/api/admin/coupons'),
        canViewCategories ? adminFetch<Category[]>('/api/admin/categories') : Promise.resolve(storeCategories),
        canViewProducts ? adminFetch<Product[]>('/api/admin/products') : Promise.resolve(storeProducts),
      ]);
      setCoupons(cp);
      setCategories(cats);
      setProducts(prods);
    } catch (err) {
      if (!silent) {
        showToast(translateServerError(err instanceof Error ? err.message : t('admin.coupons.loadFailed'), lang), 'error');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void load(false);
  }, [canViewCategories, canViewProducts]);

  useAdminLiveSync(() => {
    if (!saving) {
      void load(true);
    }
  });

  const openCreate = () => {
    setEditing({
      code: '',
      discount_type: 'percentage',
      discount_value: '10',
      min_order_amount: '0',
      max_uses: '',
      starts_at: '',
      expires_at: '',
      category_id: null,
      product_id: null,
      is_active: 1,
    });
  };

  const openEdit = (c: Coupon) => {
    setEditing({
      id: c.id,
      code: c.code,
      discount_type: c.discount_type,
      discount_value: String(c.discount_value),
      min_order_amount: String(c.min_order_amount ?? 0),
      max_uses: c.max_uses !== null && c.max_uses !== undefined ? String(c.max_uses) : '',
      starts_at: (c.starts_at || '').slice(0, 10),
      expires_at: (c.expires_at || '').slice(0, 10),
      category_id: c.category_id ?? null,
      product_id: c.product_id ?? null,
      is_active: c.is_active ? 1 : 0,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || saving) return;

    const code = editing.code.trim().toUpperCase();
    if (!code) {
      showToast(t('admin.coupons.codeRequired'), 'error');
      return;
    }

    const discountValue = Number(editing.discount_value);
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      showToast(t('admin.coupons.valuePositive'), 'error');
      return;
    }
    if (editing.discount_type === 'percentage' && discountValue > 100) {
      showToast(t('admin.coupons.pctMax100'), 'error');
      return;
    }

    const minOrder = editing.min_order_amount.trim() === '' ? 0 : Number(editing.min_order_amount);
    if (!Number.isFinite(minOrder) || minOrder < 0) {
      showToast(t('admin.coupons.minOrderNonNeg'), 'error');
      return;
    }

    const maxUses = editing.max_uses.trim() === '' ? null : Math.floor(Number(editing.max_uses));
    if (maxUses !== null && (!Number.isFinite(maxUses) || maxUses < 1)) {
      showToast(t('admin.coupons.maxUsesValid'), 'error');
      return;
    }

    if (editing.starts_at && editing.expires_at && editing.expires_at < editing.starts_at) {
      showToast(t('admin.coupons.endAfterStart'), 'error');
      return;
    }

    const payload = {
      code,
      discount_type: editing.discount_type,
      discount_value: discountValue,
      min_order_amount: minOrder,
      max_uses: maxUses,
      starts_at: editing.starts_at.trim() || null,
      expires_at: editing.expires_at.trim() || null,
      category_id: editing.category_id || null,
      product_id: editing.product_id || null,
      is_active: editing.is_active ? 1 : 0,
    };

    setSaving(true);
    try {
      if (editing.id) {
        await adminFetch(`/api/admin/coupons/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast(t('admin.coupons.updated', { code }));
      } else {
        await adminFetch('/api/admin/coupons', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(t('admin.coupons.created', { code }));
      }
      setEditing(null);
      await load();
      await refreshStore(true);
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : t('admin.coupons.saveFailed'), lang), 'error');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (c: Coupon) => {
    if (saving) return;
    setSaving(true);
    try {
      const nextActive = c.is_active ? 0 : 1;
      await adminFetch(`/api/admin/coupons/${c.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_active: nextActive }),
      });
      showToast(
        nextActive
          ? t('admin.coupons.enabledToast', { code: c.code })
          : t('admin.coupons.disabledToast', { code: c.code })
      );
      await load();
      await refreshStore(true);
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : t('admin.coupons.toggleFailed'), lang), 'error');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || saving) return;
    setSaving(true);
    try {
      await adminFetch(`/api/admin/coupons/${deleteTarget.id}`, { method: 'DELETE' });
      showToast(t('admin.coupons.deleted', { code: deleteTarget.code }));
      setDeleteTarget(null);
      await load();
      await refreshStore(true);
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : t('admin.coupons.deleteFailed'), lang), 'error');
    } finally {
      setSaving(false);
    }
  };

  const getScopeLabel = (c: Coupon) => {
    const parts: string[] = [];
    if (c.category_id) {
      const cat = categories.find((x) => x.id === c.category_id);
      const catName = cat
        ? getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang, {
            name_en: cat.name_en,
            description_en: cat.description_en,
          }).name
        : `#${c.category_id}`;
      parts.push(t('admin.coupons.scopeCategory', { name: catName }));
    }
    if (c.product_id) {
      const prod = products.find((x) => x.id === c.product_id);
      const prodName = prod ? getLocalizedProductText(prod, lang).name : `#${c.product_id}`;
      parts.push(t('admin.coupons.scopeProduct', { name: prodName }));
    }
    return parts.length > 0 ? parts.join(' + ') : t('admin.coupons.entireStore');
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white">
            {t('admin.coupons.title')}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('admin.coupons.subtitle')}
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={openCreate}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-display font-bold text-xs text-white cursor-pointer shrink-0"
            style={{ backgroundColor: 'var(--brand-accent)' }}
          >
            <Plus className="w-4 h-4" />
            <span>{t('admin.coupons.createBtn')}</span>
          </button>
        )}
      </div>

      {/* Mobile Coupon Cards */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="p-8 text-center rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
            {t('admin.coupons.loading')}
          </div>
        ) : coupons.length === 0 ? (
          <div className="p-8 text-center rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3 text-xs">
            <p className="text-zinc-500">{t('admin.coupons.emptyTitle')}</p>
            {canCreate && (
              <button
                type="button"
                onClick={openCreate}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-display font-bold text-xs text-white cursor-pointer"
                style={{ backgroundColor: 'var(--brand-accent)' }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{t('admin.coupons.createFirstBtn')}</span>
              </button>
            )}
          </div>
        ) : (
          coupons.map((c) => {
            const computed = getCouponComputedState(c);
            return (
              <div
                key={c.id}
                className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3 text-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-sm font-bold text-zinc-950 dark:text-white">{c.code}</span>
                    <p className="text-[11px] text-zinc-500 mt-0.5 truncate max-w-[200px]">{getScopeLabel(c)}</p>
                  </div>
                  <span className="px-2.5 py-1 rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 font-extrabold tabular-nums shrink-0">
                    {c.discount_type === 'percentage'
                      ? `${c.discount_value}%`
                      : `${c.discount_value.toLocaleString()} ${t('currency')}`}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-500 pt-2 border-t border-zinc-100 dark:border-zinc-800 tabular-nums">
                  <span>
                    {t('admin.coupons.colMinOrder')}: {c.min_order_amount.toLocaleString()} {t('currency')}
                  </span>
                  <span>
                    {t('admin.coupons.colUsage')}: {c.used_count} / {c.max_uses ?? '∞'}
                  </span>
                  {computed.code !== 'valid' && computed.code !== 'disabled' && (
                    <span className={`font-semibold ${computed.tone}`}>{computed.label}</span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {canEdit ? (
                    <button
                      type="button"
                      onClick={() => toggleActive(c)}
                      className={`flex-1 h-9 rounded-lg text-xs font-semibold cursor-pointer ${
                        c.is_active
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      {c.is_active ? t('admin.coupons.statusActive') : t('admin.coupons.statusDisabled')}
                    </button>
                  ) : (
                    <span
                      className={`flex-1 h-9 rounded-lg text-xs font-semibold inline-flex items-center justify-center ${
                        c.is_active
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      {c.is_active ? t('admin.coupons.statusActive') : t('admin.coupons.statusDisabled')}
                    </span>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEdit(c)}
                      className="min-h-[42px] px-3.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 flex items-center gap-1 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>{t('common.edit')}</span>
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(c)}
                      aria-label={t('admin.coupons.deleteTitle')}
                      className="min-h-[42px] min-w-[42px] px-3 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 inline-flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
              <tr>
                <th className="p-3.5 text-start">{t('admin.coupons.colCode')}</th>
                <th className="p-3.5 text-start">{t('admin.coupons.colDiscount')}</th>
                <th className="p-3.5 text-start">{t('admin.coupons.colScope')}</th>
                <th className="p-3.5 text-end">{t('admin.coupons.colMinOrder')}</th>
                <th className="p-3.5 text-end">{t('admin.coupons.colUsage')}</th>
                <th className="p-3.5 text-start">{t('admin.coupons.colSchedule')}</th>
                <th className="p-3.5 text-start">{t('admin.coupons.colStatus')}</th>
                <th className="p-3.5 text-end">{t('admin.coupons.colActions')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-zinc-500">
                    {t('admin.coupons.loading')}
                  </td>
                </tr>
              ) : coupons.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center space-y-3">
                    <p className="text-zinc-500">{t('admin.coupons.emptyTitle')}</p>
                    {canCreate && (
                      <button
                        type="button"
                        onClick={openCreate}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg font-display font-bold text-xs text-white cursor-pointer"
                        style={{ backgroundColor: 'var(--brand-accent)' }}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>{t('admin.coupons.createFirstBtn')}</span>
                      </button>
                    )}
                  </td>
                </tr>
              ) : (
                coupons.map((c) => {
                  const computed = getCouponComputedState(c);
                  return (
                    <tr key={c.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                      <td className="p-3.5 font-mono font-bold text-zinc-950 dark:text-white">{c.code}</td>
                      <td className="p-3.5 tabular-nums font-semibold text-zinc-800 dark:text-zinc-200">
                        {c.discount_type === 'percentage'
                          ? `${c.discount_value}%`
                          : `${c.discount_value.toLocaleString()} ${t('currency')}`}
                      </td>
                      <td className="p-3.5 text-zinc-600 dark:text-zinc-300 max-w-[180px] truncate">{getScopeLabel(c)}</td>
                      <td className="p-3.5 text-end tabular-nums text-zinc-600 dark:text-zinc-300">
                        {c.min_order_amount.toLocaleString()} {t('currency')}
                      </td>
                      <td className="p-3.5 text-end tabular-nums text-zinc-600 dark:text-zinc-300">
                        {c.used_count} / {c.max_uses ?? '∞'}
                      </td>
                      <td className="p-3.5 font-mono text-zinc-500">
                        {c.starts_at || c.expires_at
                          ? `${(c.starts_at || '...').slice(0, 10)} → ${(c.expires_at || '...').slice(0, 10)}`
                          : t('admin.coupons.alwaysOn')}
                      </td>
                      <td className="p-3.5">
                        <div className="flex items-center gap-2">
                          {canEdit ? (
                            <button
                              type="button"
                              onClick={() => toggleActive(c)}
                              className={`px-2.5 py-1 rounded text-[11px] font-semibold cursor-pointer ${
                                c.is_active
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                              }`}
                            >
                              {c.is_active ? t('admin.coupons.statusActive') : t('admin.coupons.statusDisabled')}
                            </button>
                          ) : (
                            <span
                              className={`px-2.5 py-1 rounded text-[11px] font-semibold ${
                                c.is_active
                                  ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400'
                                  : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                              }`}
                            >
                              {c.is_active ? t('admin.coupons.statusActive') : t('admin.coupons.statusDisabled')}
                            </span>
                          )}
                          {computed.code !== 'valid' && computed.code !== 'disabled' && (
                            <span className={`text-[11px] font-semibold ${computed.tone}`}>{computed.label}</span>
                          )}
                        </div>
                      </td>
                      <td className="p-3.5 text-end">
                        <div className="inline-flex items-center gap-1.5">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEdit(c)}
                              title={t('admin.coupons.editTitle')}
                              className="p-1.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(c)}
                              title={t('admin.coupons.deleteTitle')}
                              className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (editing.id ? canEdit : canCreate) && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSave}
            noValidate
            className="w-full max-w-lg max-h-[94dvh] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden text-xs"
          >
            <div className="px-4 sm:px-6 py-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-2 shrink-0">
              <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-white truncate">
                {editing.id ? `${t('admin.coupons.editTitle')}: ${editing.code}` : t('admin.coupons.newTitle')}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label={t('aria.close')}
                className="w-10 h-10 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950 dark:hover:text-white cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 overflow-y-auto overscroll-contain space-y-4">
              <div className="grid grid-cols-1 min-[375px]:grid-cols-2 gap-3">
                <div className="min-[375px]:col-span-2">
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('admin.coupons.codeLabel')}
                  </label>
                  <input
                    type="text"
                    required
                    dir="ltr"
                    value={editing.code}
                    onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })}
                    placeholder={t('admin.coupons.codePlaceholder')}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono uppercase text-zinc-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('admin.coupons.typeLabel')}
                  </label>
                  <select
                    value={editing.discount_type}
                    onChange={(e) =>
                      setEditing({ ...editing, discount_type: e.target.value as 'percentage' | 'fixed' })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                  >
                    <option value="percentage">{t('admin.coupons.typePercentage')}</option>
                    <option value="fixed">{t('admin.coupons.typeFixed')}</option>
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {editing.discount_type === 'percentage'
                      ? t('admin.coupons.valueLabelPct')
                      : t('admin.coupons.valueLabelFixed')}
                  </label>
                  <input
                    type="number"
                    required
                    step="any"
                    min={0.01}
                    max={editing.discount_type === 'percentage' ? 100 : undefined}
                    value={editing.discount_value}
                    onChange={(e) => setEditing({ ...editing, discount_value: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 tabular-nums text-zinc-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('admin.coupons.minOrderLabel')}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editing.min_order_amount}
                    onChange={(e) => setEditing({ ...editing, min_order_amount: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 tabular-nums text-zinc-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('admin.coupons.maxUsesLabel')}
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={editing.max_uses}
                    onChange={(e) => setEditing({ ...editing, max_uses: e.target.value })}
                    placeholder={t('admin.coupons.maxUsesPlaceholder')}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 tabular-nums text-zinc-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('admin.coupons.startDateLabel')}
                  </label>
                  <input
                    type="date"
                    value={editing.starts_at}
                    onChange={(e) => setEditing({ ...editing, starts_at: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('admin.coupons.endDateLabel')}
                  </label>
                  <input
                    type="date"
                    value={editing.expires_at}
                    onChange={(e) => setEditing({ ...editing, expires_at: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('admin.coupons.categoryScopeLabel')}
                  </label>
                  <select
                    value={editing.category_id ?? ''}
                    onChange={(e) =>
                      setEditing({ ...editing, category_id: e.target.value ? Number(e.target.value) : null })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                  >
                    <option value="">{t('admin.coupons.allCategories')}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {getLocalizedCategoryText(c.slug, c.name, c.description, lang, {
                          name_en: c.name_en,
                          description_en: c.description_en,
                        }).name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('admin.coupons.productScopeLabel')}
                  </label>
                  <select
                    value={editing.product_id ?? ''}
                    onChange={(e) =>
                      setEditing({ ...editing, product_id: e.target.value ? Number(e.target.value) : null })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                  >
                    <option value="">{t('admin.coupons.allProducts')}</option>
                    {products.map((p) => (
                      <option key={p.id} value={p.id}>
                        {getLocalizedProductText(p, lang).name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <label className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 pt-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editing.is_active)}
                  onChange={(e) => setEditing({ ...editing, is_active: e.target.checked ? 1 : 0 })}
                />
                <span className="font-semibold">{t('admin.coupons.activeCheckbox')}</span>
              </label>
            </div>

            <div className="px-4 sm:px-6 py-4 pb-safe-lg sm:pb-4 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-4 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 sm:flex-none min-h-[44px] sm:min-h-0 px-5 py-2 rounded-lg font-display font-bold text-white cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--brand-accent)' }}
              >
                {saving ? t('common.saving') : t('common.save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && canDelete && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
              {t('admin.coupons.deleteTitle')}
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {t('admin.coupons.deleteConfirm', { code: deleteTarget.code })}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                {t('common.confirmDelete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
