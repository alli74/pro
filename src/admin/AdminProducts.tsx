import React, { useEffect, useState } from 'react';
import { ChevronDown, Copy, Edit2, Eye, EyeOff, Plus, Search, Trash2, Upload, X } from 'lucide-react';
import { isConflictError, useAdminApi, useAdminLiveSync, useAdminPermissions } from './adminApi';
import { useStore } from '../context/StoreContext';
import { ResilientImage } from '../components/ResilientImage';
import { stripInvisibleUrlChars } from '../utils/urlSafety';
import { hasEnglishTranslation, translateServerError } from '../i18n';
import type { Category, Product, ProductSpec } from '../types';

export function AdminProducts() {
  const { adminFetch } = useAdminApi();
  const { can } = useAdminPermissions();
  const { showToast, refreshStore, lang, t } = useStore();
  const isAr = lang === 'ar';

  const canCreate = can('products.create');
  const canEdit = can('products.edit');
  const canDelete = can('products.delete');
  const canViewCost = can('products.view_cost');
  const canEditCost = can('products.edit_cost');
  const canUploadMedia = can('products.media_upload');
  const canViewCategories = can('categories.view');

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterStatus, setFilterStatus] = useState('all');

  const [selectedIds, setSelectedIds] = useState<number[]>([]);
  const [confirmBulk, setConfirmBulk] = useState<{ action: string; label: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);

  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const editBaselineRef = React.useRef<Partial<Product> | null>(null);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [saving, setSaving] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [galleryUrls, setGalleryUrls] = useState<string[]>([]);
  const [specs, setSpecs] = useState<ProductSpec[]>([]);
  const [variants, setVariants] = useState<
    Array<{ name: string; option_value: string; price_delta: number; stock_quantity: number; sku_suffix: string }>
  >([]);
  const [tagsInput, setTagsInput] = useState('');

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('search', search.trim());
      if (filterCategory !== 'all') qs.set('categoryId', filterCategory);
      if (filterStatus !== 'all') qs.set('status', filterStatus);

      const [prods, cats] = await Promise.all([
        adminFetch<Product[]>(`/api/admin/products?${qs.toString()}`),
        canViewCategories
          ? adminFetch<Category[]>('/api/admin/categories').catch(() => [])
          : Promise.resolve([]),
      ]);
      setProducts(prods);
      setCategories(cats);
    } catch (err) {
      if (!silent) {
        showToast(
          translateServerError(err instanceof Error ? err.message : '', lang) || t('errors.requestFailed'),
          'error'
        );
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void load(false);
  }, [search, filterCategory, filterStatus]);

  useAdminLiveSync(() => {
    if (!saving && !actionBusy) {
      void load(true);
    }
  });

  const openCreate = () => {
    setShowAdvanced(false);
    editBaselineRef.current = null;
    setEditing({
      name: '',
      name_en: '',
      slug: '',
      sku: `2BS-${String(Date.now()).slice(-4)}`,
      category_id: categories[0]?.id || null,
      short_description: '',
      short_description_en: '',
      full_description: '',
      full_description_en: '',
      regular_price: 1500,
      sale_price: null,
      cost_price: 0,
      stock_quantity: 10,
      low_stock_threshold: 5,
      status: 'published',
      is_featured: 0,
      is_new_arrival: 1,
      is_best_seller: 0,
      is_demo: 0,
      main_image: '',
      dimensions: '',
      dimensions_en: '',
      materials: '',
      materials_en: '',
      care_info: '',
      care_info_en: '',
    });
    setGalleryUrls([]);
    setSpecs([]);
    setVariants([]);
    setTagsInput('');
  };

  const openEdit = (p: Product) => {
    setShowAdvanced(false);
    editBaselineRef.current = { ...p };
    setEditing({ ...p });
    setGalleryUrls(p.images.map((im) => im.image_url));
    setSpecs(p.specifications.length > 0 ? p.specifications : []);
    setVariants(
      (p.variants || []).map((v) => ({
        name: v.name,
        option_value: v.option_value,
        price_delta: v.price_delta,
        stock_quantity: v.stock_quantity,
        sku_suffix: v.sku_suffix,
      }))
    );
    setTagsInput(p.tags.join(', '));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, asMain: boolean) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await adminFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd });
      if (asMain) {
        setEditing((prev) => (prev ? { ...prev, main_image: res.url } : prev));
        setGalleryUrls((prev) => (prev.includes(res.url) ? prev : [res.url, ...prev]));
      } else {
        setGalleryUrls((prev) => (prev.includes(res.url) ? prev : [...prev, res.url]));
      }
      showToast(t('admin.products.imageUploaded'));
    } catch (err) {
      showToast(
        translateServerError(err instanceof Error ? err.message : '', lang) || t('admin.products.uploadFailed'),
        'error'
      );
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || saving || uploading) return;
    const trimmedName = String(editing.name || '').trim();
    const trimmedSku = String(editing.sku || '').trim();
    if (!trimmedName) {
      showToast(isAr ? 'يرجى إدخال اسم المنتج.' : 'Product name is required.', 'error');
      return;
    }
    if (!trimmedSku) {
      setShowAdvanced(true);
      showToast(isAr ? 'يرجى إدخال كود المنتج (SKU).' : 'Product SKU is required.', 'error');
      return;
    }
    const regPrice = Number(editing.regular_price ?? 0);
    const salePriceVal =
      editing.sale_price !== null && editing.sale_price !== undefined && String(editing.sale_price) !== ''
        ? Number(editing.sale_price)
        : null;
    if (!Number.isFinite(regPrice) || regPrice < 0) {
      showToast(isAr ? 'يرجى إدخال سعر أساسي صحيح.' : 'Please enter a valid regular price.', 'error');
      return;
    }
    if (salePriceVal !== null && (!Number.isFinite(salePriceVal) || salePriceVal < 0 || salePriceVal > regPrice)) {
      showToast(
        isAr ? 'سعر الخصم لا يمكن أن يكون أكبر من السعر الأساسي.' : 'Sale price cannot exceed regular price.',
        'error'
      );
      return;
    }
    setSaving(true);
    try {
      const cleanMainImage = stripInvisibleUrlChars(editing.main_image);
      const cleanGallery = galleryUrls.map((u) => stripInvisibleUrlChars(u)).filter(Boolean);
      const syncedImages = cleanMainImage
        ? [cleanMainImage, ...cleanGallery.filter((u) => u && u !== cleanMainImage)]
        : cleanGallery;
      const baseline = editBaselineRef.current;
      const resolveEnField = (
        primaryKey: 'name' | 'short_description' | 'full_description' | 'dimensions' | 'materials' | 'care_info',
        enKey: 'name_en' | 'short_description_en' | 'full_description_en' | 'dimensions_en' | 'materials_en' | 'care_info_en'
      ) => {
        const nextPrimary = String(editing[primaryKey] || '').trim();
        const nextEn = String(editing[enKey] || '').trim();
        if (baseline) {
          const prevPrimary = String(baseline[primaryKey] || '').trim();
          const prevEn = String(baseline[enKey] || '').trim();
          // If the admin updated the primary field to English/Latin text without touching *_en,
          // sync *_en automatically so the English storefront reflects the change immediately.
          if (nextPrimary !== prevPrimary && nextEn === prevEn && nextPrimary && !/[\u0600-\u06FF]/.test(nextPrimary)) {
            return nextPrimary;
          }
        }
        return nextEn;
      };

      const payload: Record<string, unknown> = {
        ...editing,
        name: trimmedName,
        name_en: resolveEnField('name', 'name_en'),
        short_description_en: resolveEnField('short_description', 'short_description_en'),
        full_description_en: resolveEnField('full_description', 'full_description_en'),
        dimensions_en: resolveEnField('dimensions', 'dimensions_en'),
        materials_en: resolveEnField('materials', 'materials_en'),
        care_info_en: resolveEnField('care_info', 'care_info_en'),
        sku: trimmedSku,
        main_image: cleanMainImage,
        images: syncedImages,
        specifications: specs.filter((s) => s.label.trim() && s.value.trim()),
        variants: variants
          .filter((v) => v.option_value.trim())
          .map((v) => ({
            name: v.name.trim() || (isAr ? 'خيار' : 'Option'),
            option_value: v.option_value.trim(),
            price_delta: Number(v.price_delta) || 0,
            stock_quantity: Math.max(0, Math.floor(Number(v.stock_quantity) || 0)),
            sku_suffix: v.sku_suffix.trim(),
          })),
        tags: tagsInput
          .split(/[,،]/)
          .map((tg) => tg.trim())
          .filter(Boolean),
      };
      if (!canEditCost) {
        delete payload.cost_price;
      }

      if (editing.id) {
        const expectedUpdatedAt = editing.updated_at || editBaselineRef.current?.updated_at;
        if (expectedUpdatedAt) {
          payload.expected_updated_at = expectedUpdatedAt;
        }
        await adminFetch(`/api/admin/products/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast(t('admin.products.updated'));
      } else {
        await adminFetch('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(t('admin.products.created'));
      }
      setEditing(null);
      await load();
      await refreshStore(true);
    } catch (err) {
      if (isConflictError(err)) {
        const currentProduct = (err.payload as { current?: Product } | undefined)?.current;
        if (currentProduct) {
          openEdit(currentProduct);
        }
        void load(true);
        showToast(
          isAr
            ? 'تم تعديل هذا المنتج من جهاز آخر. تم تحميل أحدث نسخة لمنع فقدان التعديلات — راجعها ثم احفظ مجدداً.'
            : 'This product was updated from another device. Latest version loaded to prevent overwriting — review and save again.',
          'error'
        );
      } else {
        showToast(
          translateServerError(err instanceof Error ? err.message : '', lang) || t('admin.products.saveFailed'),
          'error'
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const handleDuplicate = async (p: Product) => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      await adminFetch(`/api/admin/products/${p.id}/duplicate`, { method: 'POST' });
      showToast(t('admin.products.duplicated', { name: p.name }));
      await load();
      await refreshStore(true);
    } catch (err) {
      showToast(
        translateServerError(err instanceof Error ? err.message : '', lang) || t('admin.products.duplicateFailed'),
        'error'
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleVisibility = async (p: Product) => {
    if (actionBusy) return;
    const nextStatus = p.status === 'published' ? 'hidden' : 'published';
    setActionBusy(true);
    try {
      await adminFetch(`/api/admin/products/${p.id}`, {
        method: 'PUT',
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast(nextStatus === 'published' ? t('admin.products.publishedToast') : t('admin.products.hiddenToast'));
      await load();
      await refreshStore(true);
    } catch (err) {
      showToast(
        translateServerError(err instanceof Error ? err.message : '', lang) || t('admin.products.updateFailed'),
        'error'
      );
    } finally {
      setActionBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget || actionBusy) return;
    setActionBusy(true);
    try {
      await adminFetch(`/api/admin/products/${deleteTarget.id}`, { method: 'DELETE' });
      showToast(t('admin.products.deleted'));
      setDeleteTarget(null);
      await load();
      await refreshStore(true);
    } catch (err) {
      showToast(
        translateServerError(err instanceof Error ? err.message : '', lang) || t('admin.products.deleteFailed'),
        'error'
      );
    } finally {
      setActionBusy(false);
    }
  };

  const executeBulkAction = async () => {
    if (!confirmBulk || selectedIds.length === 0 || actionBusy) return;
    setActionBusy(true);
    try {
      await adminFetch('/api/admin/products/bulk', {
        method: 'POST',
        body: JSON.stringify({ ids: selectedIds, action: confirmBulk.action }),
      });
      showToast(t('admin.products.bulkDone', { count: selectedIds.length }));
      setSelectedIds([]);
      setConfirmBulk(null);
      await load();
      await refreshStore(true);
    } catch (err) {
      showToast(
        translateServerError(err instanceof Error ? err.message : '', lang) || t('admin.products.bulkFailed'),
        'error'
      );
    } finally {
      setActionBusy(false);
    }
  };

  const toggleAll = () => {
    if (selectedIds.length === products.length) setSelectedIds([]);
    else setSelectedIds(products.map((p) => p.id));
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white">
            {isAr ? 'إدارة المنتجات' : 'Products Management'}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {isAr
              ? 'إضافة وتعديل المنتجات والصور والمخزون بسهولة.'
              : 'Add, edit, duplicate, upload imagery, and manage product status.'}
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
            <span>{isAr ? 'إضافة منتج جديد' : 'Add Product'}</span>
          </button>
        )}
      </div>

      {/* Filters & Bulk Actions */}
      <div className="grid grid-cols-2 sm:flex flex-wrap items-center gap-2.5 sm:gap-3 p-3.5 sm:p-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
        <div className="relative col-span-2 sm:flex-1 sm:min-w-[200px]">
          <Search className="w-4 h-4 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={isAr ? 'بحث بالاسم أو الكود...' : 'Search by product name or SKU...'}
            className="w-full h-10 sm:h-9 ps-9 pe-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs text-zinc-950 dark:text-white focus:outline-none"
          />
        </div>

        <select
          value={filterCategory}
          onChange={(e) => setFilterCategory(e.target.value)}
          className="w-full sm:w-auto h-10 sm:h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs text-zinc-900 dark:text-white"
        >
          <option value="all">{isAr ? 'كل التصنيفات' : 'All Categories'}</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="w-full sm:w-auto h-10 sm:h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-xs text-zinc-900 dark:text-white"
        >
          <option value="all">{isAr ? 'كل الحالات' : 'All Statuses'}</option>
          <option value="published">{isAr ? 'منشور' : 'Published'}</option>
          <option value="draft">{isAr ? 'مسودة' : 'Draft'}</option>
          <option value="hidden">{isAr ? 'مخفي' : 'Hidden'}</option>
        </select>

        {selectedIds.length > 0 && (canEdit || canDelete) && (
          <div className="col-span-2 sm:w-full flex flex-wrap items-center gap-2 pt-2 border-t border-zinc-200">
            <span className="text-xs font-semibold text-zinc-600 tabular-nums">
              {isAr ? `تم تحديد ${selectedIds.length}:` : `${selectedIds.length} selected:`}
            </span>
            {canEdit && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmBulk({
                      action: 'publish',
                      label: isAr ? 'نشر المنتجات المحددة' : 'Publish selected products',
                    })
                  }
                  className="px-2.5 py-1.5 rounded bg-zinc-950 text-white text-xs font-semibold cursor-pointer"
                >
                  {isAr ? 'نشر' : 'Publish'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmBulk({
                      action: 'approve_live',
                      label: isAr ? 'اعتماد المنتجات المحددة كمنتجات فعلية' : 'Approve selected as live (remove Demo flag)',
                    })
                  }
                  className="px-2.5 py-1.5 rounded bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                >
                  {isAr ? 'اعتماد فعلي' : 'Approve Live'}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setConfirmBulk({
                      action: 'hide',
                      label: isAr ? 'إخفاء المنتجات المحددة' : 'Hide selected products',
                    })
                  }
                  className="px-2.5 py-1.5 rounded border border-zinc-300 text-xs font-semibold text-zinc-700 cursor-pointer"
                >
                  {isAr ? 'إخفاء' : 'Hide'}
                </button>
              </>
            )}
            {canDelete && (
              <button
                type="button"
                onClick={() =>
                  setConfirmBulk({
                    action: 'delete',
                    label: isAr ? 'حذف المنتجات المحددة نهائياً' : 'Permanently delete selected products',
                  })
                }
                className="px-2.5 py-1.5 rounded bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                {isAr ? 'حذف' : 'Delete'}
              </button>
            )}
          </div>
        )}
      </div>

      {/* Mobile Cards View */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="p-8 text-center rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
            {isAr ? 'جاري تحميل المنتجات...' : 'Loading products...'}
          </div>
        ) : products.length === 0 ? (
          <div className="p-8 text-center rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
            {isAr ? 'لا توجد منتجات مطابقة.' : 'No products match the current filter.'}
          </div>
        ) : (
          products.map((p) => (
            <div
              key={p.id}
              className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3"
            >
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={selectedIds.includes(p.id)}
                  onChange={() =>
                    setSelectedIds((prev) =>
                      prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                    )
                  }
                  className="mt-1 shrink-0"
                />
                <div className="w-14 h-14 rounded-lg bg-zinc-100 dark:bg-zinc-800 overflow-hidden shrink-0">
                  <ResilientImage src={p.main_image} alt={p.name} className="w-full h-full object-cover" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <p className="font-display font-bold text-sm text-zinc-950 dark:text-white leading-snug line-clamp-2">
                      {p.name}
                    </p>
                    <span
                      className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase shrink-0 ${
                        p.status === 'published'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                          : 'bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-300'
                      }`}
                    >
                      {p.status === 'published'
                        ? isAr
                          ? 'منشور'
                          : 'Published'
                        : p.status === 'draft'
                        ? isAr
                          ? 'مسودة'
                          : 'Draft'
                        : isAr
                        ? 'مخفي'
                        : 'Hidden'}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                    <p className="text-[11px] font-mono text-zinc-500 truncate">
                      {p.sku} · {p.category_name || (isAr ? 'عام' : 'Uncategorized')}
                    </p>
                    <span
                      className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                        hasEnglishTranslation('product', p)
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {hasEnglishTranslation('product', p) ? t('admin.translationReady') : t('admin.translationMissing')}
                    </span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 pt-2 border-t border-zinc-100 text-xs tabular-nums">
                <div>
                  <span className="font-extrabold text-sm text-zinc-950">
                    {(p.sale_price ?? p.regular_price).toLocaleString()} {isAr ? 'ج.م' : 'EGP'}
                  </span>
                  {p.sale_price !== null && p.sale_price < p.regular_price && (
                    <span className="ms-2 text-[11px] text-zinc-400 line-through">
                      {p.regular_price.toLocaleString()}
                    </span>
                  )}
                </div>
                <span
                  className={`font-bold ${
                    p.stock_quantity <= 0
                      ? 'text-red-600 dark:text-red-400'
                      : p.stock_quantity <= p.low_stock_threshold
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-700 dark:text-emerald-400'
                  }`}
                >
                  {isAr ? `المخزون: ${p.stock_quantity}` : `Stock: ${p.stock_quantity}`}
                </span>
              </div>

              {(canEdit || canCreate || canDelete) && (
                <div className="grid grid-cols-2 gap-2">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => openEdit(p)}
                      className="min-h-[42px] rounded-lg bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-900 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Edit2 className="w-3.5 h-3.5" />
                      <span>{isAr ? 'تعديل' : 'Edit'}</span>
                    </button>
                  )}
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => handleToggleVisibility(p)}
                      className="min-h-[42px] rounded-lg bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-900 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      {p.status === 'published' ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      <span>{p.status === 'published' ? (isAr ? 'إخفاء' : 'Hide') : isAr ? 'نشر' : 'Show'}</span>
                    </button>
                  )}
                  {canCreate && (
                    <button
                      type="button"
                      onClick={() => handleDuplicate(p)}
                      className="min-h-[42px] rounded-lg bg-white hover:bg-zinc-50 border border-zinc-200 text-xs font-semibold text-zinc-900 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      <span>{isAr ? 'نسخ' : 'Copy'}</span>
                    </button>
                  )}
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(p)}
                      className="min-h-[42px] rounded-lg bg-white hover:bg-red-50 border border-red-200 text-xs font-semibold text-red-600 flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{isAr ? 'حذف' : 'Delete'}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          ))
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500 dark:text-zinc-400">
              <tr>
                <th className="p-3.5 w-10">
                  <input
                    type="checkbox"
                    checked={products.length > 0 && selectedIds.length === products.length}
                    onChange={toggleAll}
                  />
                </th>
                <th className="p-3.5 text-start">{isAr ? 'المنتج' : 'Product'}</th>
                <th className="p-3.5 text-start">{isAr ? 'الكود (SKU)' : 'SKU'}</th>
                <th className="p-3.5 text-start">{isAr ? 'التصنيف' : 'Category'}</th>
                <th className="p-3.5 text-end">
                  {canViewCost ? (isAr ? 'السعر والتكلفة' : 'Price & Cost') : isAr ? 'السعر' : 'Price'}
                </th>
                <th className="p-3.5 text-end">{isAr ? 'المخزون' : 'Stock'}</th>
                <th className="p-3.5 text-start">{isAr ? 'الحالة' : 'Status'}</th>
                {(canEdit || canCreate || canDelete) && (
                  <th className="p-3.5 text-end">{isAr ? 'إجراءات' : 'Actions'}</th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-zinc-500">
                    {isAr ? 'جاري تحميل المنتجات...' : 'Loading products...'}
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-10 text-center text-zinc-500">
                    {isAr ? 'لا توجد منتجات مطابقة للبحث.' : 'No products match the current filter.'}
                  </td>
                </tr>
              ) : (
                products.map((p) => (
                  <tr key={p.id} className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40">
                    <td className="p-3.5">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(p.id)}
                        onChange={() =>
                          setSelectedIds((prev) =>
                            prev.includes(p.id) ? prev.filter((id) => id !== p.id) : [...prev, p.id]
                          )
                        }
                      />
                    </td>
                    <td className="p-3.5">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-lg bg-zinc-100 dark:bg-zinc-800 overflow-hidden shrink-0">
                          <ResilientImage src={p.main_image} alt={p.name} className="w-full h-full object-cover" />
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <p className="font-semibold text-zinc-950 dark:text-white truncate max-w-[200px]">{p.name}</p>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0 ${
                                hasEnglishTranslation('product', p)
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {hasEnglishTranslation('product', p)
                                ? t('admin.translationReady')
                                : t('admin.translationMissing')}
                            </span>
                          </div>
                          <p className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {[
                              p.is_demo ? (isAr ? 'تجريبي' : 'Demo') : null,
                              p.is_featured ? (isAr ? 'مميز' : 'Featured') : null,
                              p.is_best_seller ? (isAr ? 'الأكثر مبيعاً' : 'Best Seller') : null,
                            ]
                              .filter(Boolean)
                              .join(' / ') || (isAr ? 'عادي' : 'Standard')}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="p-3.5 font-mono text-zinc-600 dark:text-zinc-300">{p.sku}</td>
                    <td className="p-3.5 text-zinc-600 dark:text-zinc-300">{p.category_name || '-'}</td>
                    <td className="p-3.5 text-end tabular-nums">
                      <span className="font-bold text-zinc-950">
                        {(p.sale_price ?? p.regular_price).toLocaleString()} {isAr ? 'ج.م' : 'EGP'}
                      </span>
                      {p.sale_price !== null && p.sale_price < p.regular_price && (
                        <span className="block text-[11px] text-zinc-400 line-through">
                          {p.regular_price.toLocaleString()}
                        </span>
                      )}
                      {canViewCost && typeof p.cost_price === 'number' && p.cost_price > 0 && (
                        <span className="block text-[10.5px] text-emerald-700 font-semibold">
                          {isAr ? `تكلفة: ${Number(p.cost_price).toLocaleString()}` : `Cost: ${Number(p.cost_price).toLocaleString()}`}
                        </span>
                      )}
                    </td>
                    <td className="p-3.5 text-end tabular-nums font-semibold">
                      <span
                        className={
                          p.stock_quantity <= 0
                            ? 'text-red-600'
                            : p.stock_quantity <= p.low_stock_threshold
                            ? 'text-amber-600'
                            : 'text-zinc-900'
                        }
                      >
                        {p.stock_quantity}
                      </span>
                    </td>
                    <td className="p-3.5 font-medium text-zinc-700">
                      {p.status === 'published'
                        ? isAr
                          ? 'منشور'
                          : 'Published'
                        : p.status === 'draft'
                        ? isAr
                          ? 'مسودة'
                          : 'Draft'
                        : isAr
                        ? 'مخفي'
                        : 'Hidden'}
                    </td>
                    {(canEdit || canCreate || canDelete) && (
                      <td className="p-3.5">
                        <div className="flex items-center justify-end gap-1">
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              title={isAr ? 'تعديل' : 'Edit'}
                              aria-label={isAr ? 'تعديل' : 'Edit'}
                              className="p-1.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                          )}
                          {canEdit && (
                            <button
                              type="button"
                              onClick={() => handleToggleVisibility(p)}
                              title={p.status === 'published' ? (isAr ? 'إخفاء' : 'Hide') : isAr ? 'نشر' : 'Publish'}
                              aria-label={p.status === 'published' ? (isAr ? 'إخفاء' : 'Hide') : isAr ? 'نشر' : 'Publish'}
                              className="p-1.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                            >
                              {p.status === 'published' ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                            </button>
                          )}
                          {canCreate && (
                            <button
                              type="button"
                              onClick={() => handleDuplicate(p)}
                              title={isAr ? 'نسخ' : 'Duplicate'}
                              aria-label={isAr ? 'نسخ' : 'Duplicate'}
                              className="p-1.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                            >
                              <Copy className="w-4 h-4" />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(p)}
                              title={isAr ? 'حذف' : 'Delete'}
                              aria-label={isAr ? 'حذف' : 'Delete'}
                              className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add/Edit Product Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSave}
            noValidate
            className="w-full max-w-2xl max-h-[94dvh] bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden"
          >
            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-b border-zinc-200 flex items-center justify-between gap-3 shrink-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-zinc-950 truncate">
                {editing.id
                  ? `${isAr ? 'تعديل:' : 'Edit:'} ${editing.name}`
                  : isAr
                  ? 'إضافة منتج جديد'
                  : 'Add New Product'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                aria-label={isAr ? 'إغلاق' : 'Close'}
                className="w-10 h-10 rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-500 hover:text-zinc-950 cursor-pointer shrink-0"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-6 pb-safe-lg overflow-y-auto overscroll-contain space-y-4 text-sm">
              {/* Essential Core Info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {isAr ? 'اسم المنتج (عربي) *' : 'Product Name (AR) *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={editing.name || ''}
                    onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('admin.products.nameEnLabel')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editing.name_en || ''}
                    onChange={(e) => setEditing({ ...editing, name_en: e.target.value })}
                    placeholder="English product title..."
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 min-[375px]:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {isAr ? 'السعر الأساسي (ج.م) *' : 'Regular Price (EGP) *'}
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    step="any"
                    value={editing.regular_price ?? 0}
                    onChange={(e) => setEditing({ ...editing, regular_price: Number(e.target.value) })}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 tabular-nums text-zinc-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {isAr ? 'سعر الخصم (اختياري)' : 'Sale Price (optional)'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={editing.sale_price ?? ''}
                    onChange={(e) =>
                      setEditing({ ...editing, sale_price: e.target.value === '' ? null : Number(e.target.value) })
                    }
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 tabular-nums text-zinc-950 dark:text-white"
                  />
                </div>
                {(canViewCost || canEditCost) && (
                  <div>
                    <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      {isAr ? 'تكلفة القطعة (ج.م) — لحساب صافي الربح' : 'Unit Cost (EGP) — For Net Profit'}
                    </label>
                    <input
                      type="number"
                      min={0}
                      step="any"
                      disabled={!canEditCost}
                      value={editing.cost_price ?? 0}
                      onChange={(e) => setEditing({ ...editing, cost_price: Math.max(0, Number(e.target.value) || 0) })}
                      className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 tabular-nums text-zinc-950 dark:text-white disabled:opacity-60 disabled:bg-zinc-100"
                    />
                    {Number(editing.cost_price || 0) > 0 && (
                      <p className="text-[11px] font-bold text-emerald-700 mt-1 tabular-nums">
                        {isAr
                          ? `ربح القطعة: ${((editing.sale_price ?? editing.regular_price ?? 0) - Number(editing.cost_price || 0)).toLocaleString()} ج.م`
                          : `Unit Profit: ${((editing.sale_price ?? editing.regular_price ?? 0) - Number(editing.cost_price || 0)).toLocaleString()} EGP`}
                      </p>
                    )}
                  </div>
                )}
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {isAr ? 'الكمية بالمخزون' : 'Stock Quantity'}
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={editing.stock_quantity ?? 0}
                    onChange={(e) => setEditing({ ...editing, stock_quantity: Number(e.target.value) })}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 tabular-nums text-zinc-950 dark:text-white"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {isAr ? 'الحالة' : 'Status'}
                  </label>
                  <select
                    value={editing.status || 'published'}
                    onChange={(e) => setEditing({ ...editing, status: e.target.value as Product['status'] })}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                  >
                    <option value="published">{isAr ? 'منشور' : 'Published'}</option>
                    <option value="draft">{isAr ? 'مسودة' : 'Draft'}</option>
                    <option value="hidden">{isAr ? 'مخفي' : 'Hidden'}</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {isAr ? 'التصنيف' : 'Category'}
                </label>
                <select
                  value={editing.category_id ?? ''}
                  onChange={(e) => setEditing({ ...editing, category_id: e.target.value ? Number(e.target.value) : null })}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                >
                  <option value="">{isAr ? 'بدون تصنيف' : 'Uncategorized'}</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              {/* Main Image Upload (Core) */}
              <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                    {isAr ? 'صورة المنتج الرئيسية' : 'Main Product Image'}
                  </span>
                  {canUploadMedia && (
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      <span>{uploading ? (isAr ? 'جاري الرفع...' : 'Uploading...') : isAr ? 'رفع صورة' : 'Upload Image'}</span>
                      <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, true)} />
                    </label>
                  )}
                </div>
                <div className="flex items-center gap-2.5">
                  {editing.main_image && (
                    <img
                      src={editing.main_image}
                      alt=""
                      className="w-10 h-10 rounded-lg object-cover border border-zinc-200 dark:border-zinc-700 shrink-0"
                    />
                  )}
                  <input
                    type="text"
                    value={editing.main_image || ''}
                    onChange={(e) => setEditing({ ...editing, main_image: e.target.value })}
                    placeholder={isAr ? 'رابط الصورة أو ارفع صورة' : 'Image URL or uploaded path'}
                    className="flex-1 h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-mono text-zinc-950 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {isAr ? 'وصف مختصر (عربي)' : 'Short Description (AR)'}
                  </label>
                  <input
                    type="text"
                    value={editing.short_description || ''}
                    onChange={(e) => setEditing({ ...editing, short_description: e.target.value })}
                    placeholder={isAr ? 'وصف سريع يظهر تحت اسم المنتج...' : 'Brief summary line shown under product title...'}
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('admin.products.shortDescEnLabel')}
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editing.short_description_en || ''}
                    onChange={(e) => setEditing({ ...editing, short_description_en: e.target.value })}
                    placeholder="English short summary..."
                    className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                  />
                </div>
              </div>

              {/* Optional Details Accordion */}
              <div className="border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((s) => !s)}
                  className="w-full px-4 py-3 bg-zinc-50 dark:bg-zinc-950 flex items-center justify-between gap-2 text-xs font-bold text-zinc-800 dark:text-zinc-200 cursor-pointer"
                >
                  <span>
                    {isAr
                      ? 'تفاصيل إضافية وخيارات المنتج (اختياري)'
                      : 'Optional Details, Gallery & Variants'}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-zinc-500 transition-transform duration-200 ${showAdvanced ? 'rotate-180' : ''}`}
                  />
                </button>

                {showAdvanced && (
                  <div className="p-4 space-y-4 border-t border-zinc-200 dark:border-zinc-800">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">SKU *</label>
                        <input
                          type="text"
                          required
                          value={editing.sku || ''}
                          onChange={(e) => setEditing({ ...editing, sku: e.target.value })}
                          className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-xs text-zinc-950 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                          {t('admin.products.slugLabel')}
                        </label>
                        <input
                          type="text"
                          dir="ltr"
                          value={editing.slug || ''}
                          onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                          placeholder={t('admin.categories.slugPlaceholder')}
                          className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-xs text-zinc-950 dark:text-white"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                          {isAr ? 'حد تنبيه المخزون' : 'Low Stock Alert'}
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={editing.low_stock_threshold ?? 5}
                          onChange={(e) => setEditing({ ...editing, low_stock_threshold: Number(e.target.value) })}
                          className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 tabular-nums text-xs text-zinc-950 dark:text-white"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        {isAr ? 'الوصف الكامل' : 'Full Description'}
                      </label>
                      <textarea
                        rows={3}
                        value={editing.full_description || ''}
                        onChange={(e) => setEditing({ ...editing, full_description: e.target.value })}
                        className="w-full p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-950 dark:text-white"
                      />
                    </div>

                    {/* Gallery Images */}
                    <div className="p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                          {isAr ? 'صور المعرض الإضافية' : 'Gallery Images'}
                        </span>
                        {canUploadMedia && (
                          <label className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer">
                            <Plus className="w-3.5 h-3.5" />
                            <span>{isAr ? 'إضافة صورة' : 'Add Gallery Image'}</span>
                            <input type="file" accept="image/*" className="hidden" onChange={(e) => handleImageUpload(e, false)} />
                          </label>
                        )}
                      </div>
                      {galleryUrls.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                          {galleryUrls.map((url, idx) => (
                            <div key={idx} className="relative w-14 h-14 rounded-lg overflow-hidden border border-zinc-300 dark:border-zinc-700">
                                <img
                                  src={url}
                                  alt=""
                                  onClick={() => setEditing({ ...editing, main_image: url })}
                                  title={isAr ? 'اضغط لتعيينها كصورة رئيسية' : 'Click to set as main image'}
                                  className="w-full h-full object-cover cursor-pointer"
                                />
                                {editing.main_image === url && (
                                  <span className="absolute bottom-0 inset-x-0 bg-black/75 text-[9px] text-white text-center py-0.5">
                                    {t('admin.products.mainBadge')}
                                  </span>
                                )}
                                <button
                                  type="button"
                                  aria-label={isAr ? 'حذف الصورة' : 'Remove image'}
                                  onClick={() => {
                                    const nextGallery = galleryUrls.filter((_, i) => i !== idx);
                                    setGalleryUrls(nextGallery);
                                    if (editing.main_image === url) {
                                      setEditing({ ...editing, main_image: nextGallery[0] || '' });
                                    }
                                  }}
                                  className="absolute top-0.5 end-0.5 w-5 h-5 rounded bg-black/70 text-white flex items-center justify-center text-[10px] cursor-pointer"
                                >
                                  ×
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                            {t('admin.products.dimensionsLabel')}
                          </label>
                          <input
                            type="text"
                            value={editing.dimensions || ''}
                            onChange={(e) => setEditing({ ...editing, dimensions: e.target.value })}
                            className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-950 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                            {t('admin.products.materialsLabel')}
                          </label>
                          <input
                            type="text"
                            value={editing.materials || ''}
                            onChange={(e) => setEditing({ ...editing, materials: e.target.value })}
                            className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-950 dark:text-white"
                          />
                        </div>
                      </div>

                      <div className="grid sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                            {t('admin.products.careLabel')}
                          </label>
                          <input
                            type="text"
                            value={editing.care_info || ''}
                            onChange={(e) => setEditing({ ...editing, care_info: e.target.value })}
                            className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-950 dark:text-white"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                            {t('admin.products.tagsLabel')}
                          </label>
                          <input
                            type="text"
                            value={tagsInput}
                            onChange={(e) => setTagsInput(e.target.value)}
                            placeholder={isAr ? 'كوميدي، تريند، هدية، ميدالية' : 'comedy, trend, gift, keychain'}
                            className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-950 dark:text-white"
                          />
                        </div>
                      </div>

                      {/* Optional English Translation Fields (Extended) */}
                      <div className="p-3.5 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800 space-y-3">
                        <p className="text-[11px] font-bold text-zinc-700 dark:text-zinc-300">
                          {t('admin.englishFieldsTitle')}
                        </p>
                        <div>
                          <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                            {t('admin.products.fullDescEnLabel')}
                          </label>
                          <textarea
                            rows={2}
                            dir="ltr"
                            value={editing.full_description_en || ''}
                            onChange={(e) => setEditing({ ...editing, full_description_en: e.target.value })}
                            className="w-full p-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-950 dark:text-white"
                          />
                        </div>
                        <div className="grid sm:grid-cols-3 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                              {t('admin.products.dimensionsLabel')} (EN)
                            </label>
                            <input
                              type="text"
                              dir="ltr"
                              value={editing.dimensions_en || ''}
                              onChange={(e) => setEditing({ ...editing, dimensions_en: e.target.value })}
                              className="w-full h-9 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                              {t('admin.products.materialsLabel')} (EN)
                            </label>
                            <input
                              type="text"
                              dir="ltr"
                              value={editing.materials_en || ''}
                              onChange={(e) => setEditing({ ...editing, materials_en: e.target.value })}
                              className="w-full h-9 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-950 dark:text-white"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-zinc-600 mb-1">
                              {t('admin.products.careLabel')} (EN)
                            </label>
                            <input
                              type="text"
                              dir="ltr"
                              value={editing.care_info_en || ''}
                              onChange={(e) => setEditing({ ...editing, care_info_en: e.target.value })}
                              className="w-full h-9 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-950 dark:text-white"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Variants */}
                      <div className="space-y-2 p-3 rounded-xl bg-zinc-50 dark:bg-zinc-950 border border-zinc-200 dark:border-zinc-800">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                            {isAr ? 'خيارات ومتغيرات المنتج (اختياري)' : 'Product Variants (Optional)'}
                          </label>
                          <button
                            type="button"
                            onClick={() =>
                              setVariants((prev) => [
                                ...prev,
                                { name: isAr ? 'الإصدار' : 'Edition', option_value: '', price_delta: 0, stock_quantity: 5, sku_suffix: '' },
                              ])
                            }
                            className="text-xs font-semibold text-zinc-950 dark:text-white underline cursor-pointer"
                          >
                            {isAr ? '+ إضافة خيار' : '+ Add Variant'}
                          </button>
                        </div>
                        {variants.map((v, idx) => (
                          <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                            <input
                              type="text"
                              value={v.name}
                              onChange={(e) =>
                                setVariants((prev) => prev.map((r, i) => (i === idx ? { ...r, name: e.target.value } : r)))
                              }
                              placeholder={isAr ? 'المجموعة' : 'Group'}
                              className="col-span-3 h-9 px-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-950 dark:text-white"
                            />
                            <input
                              type="text"
                              value={v.option_value}
                              onChange={(e) =>
                                setVariants((prev) => prev.map((r, i) => (i === idx ? { ...r, option_value: e.target.value } : r)))
                              }
                              placeholder={isAr ? 'الخيار' : 'Option'}
                              className="col-span-4 h-9 px-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs text-zinc-950 dark:text-white"
                            />
                            <input
                              type="number"
                              step="any"
                              value={v.price_delta}
                              onChange={(e) =>
                                setVariants((prev) =>
                                  prev.map((r, i) => (i === idx ? { ...r, price_delta: Number(e.target.value) } : r))
                                )
                              }
                              placeholder={isAr ? '+/- ج.م' : '+/- EGP'}
                              className="col-span-2 h-9 px-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs tabular-nums text-zinc-950 dark:text-white"
                            />
                            <input
                              type="text"
                              dir="ltr"
                              value={v.sku_suffix}
                              onChange={(e) =>
                                setVariants((prev) => prev.map((r, i) => (i === idx ? { ...r, sku_suffix: e.target.value } : r)))
                              }
                              placeholder="-V2"
                              className="col-span-2 h-9 px-2 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-xs font-mono text-zinc-950 dark:text-white"
                            />
                            <button
                              type="button"
                              aria-label={isAr ? 'حذف الخيار' : 'Remove variant'}
                              onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                              className="col-span-1 h-9 flex items-center justify-center text-zinc-400 hover:text-red-500 cursor-pointer"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Specifications */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <label className="text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                            {isAr ? 'المواصفات الفنية' : 'Specifications'}
                          </label>
                          <button
                            type="button"
                            onClick={() => setSpecs((prev) => [...prev, { label: '', value: '' }])}
                            className="text-xs font-semibold text-zinc-950 dark:text-white underline cursor-pointer"
                          >
                            {isAr ? '+ إضافة صف' : '+ Add Row'}
                          </button>
                        </div>
                        {specs.map((sp, idx) => (
                          <div key={idx} className="flex gap-2">
                            <input
                              type="text"
                              value={sp.label}
                              onChange={(e) =>
                                setSpecs((prev) => prev.map((r, i) => (i === idx ? { ...r, label: e.target.value } : r)))
                              }
                              placeholder={isAr ? 'المواصفة' : 'Label'}
                              className="flex-1 h-9 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-950 dark:text-white"
                            />
                            <input
                              type="text"
                              value={sp.value}
                              onChange={(e) =>
                                setSpecs((prev) => prev.map((r, i) => (i === idx ? { ...r, value: e.target.value } : r)))
                              }
                              placeholder={isAr ? 'القيمة' : 'Value'}
                              className="flex-1 h-9 px-2.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs text-zinc-950 dark:text-white"
                            />
                            <button
                              type="button"
                              aria-label={isAr ? 'حذف الصف' : 'Remove row'}
                              onClick={() => setSpecs((prev) => prev.filter((_, i) => i !== idx))}
                              className="px-2 text-zinc-400 hover:text-red-500 cursor-pointer"
                            >
                              ×
                            </button>
                          </div>
                        ))}
                      </div>

                      {/* Flags */}
                      <div className="grid grid-cols-2 sm:flex flex-wrap gap-3 sm:gap-5 pt-1">
                        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(editing.is_featured)}
                            onChange={(e) => setEditing({ ...editing, is_featured: e.target.checked ? 1 : 0 })}
                          />
                          <span>{isAr ? 'منتج مميز' : 'Featured Product'}</span>
                        </label>
                        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(editing.is_new_arrival)}
                            onChange={(e) => setEditing({ ...editing, is_new_arrival: e.target.checked ? 1 : 0 })}
                          />
                          <span>{isAr ? 'وصل حديثاً' : 'New Arrival'}</span>
                        </label>
                        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(editing.is_best_seller)}
                            onChange={(e) => setEditing({ ...editing, is_best_seller: e.target.checked ? 1 : 0 })}
                          />
                          <span>{isAr ? 'الأكثر مبيعاً' : 'Best Seller'}</span>
                        </label>
                        <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={Boolean(editing.is_demo)}
                            onChange={(e) => setEditing({ ...editing, is_demo: e.target.checked ? 1 : 0 })}
                          />
                          <span>{isAr ? 'علامة تجريبي' : 'Demo Flag'}</span>
                        </label>
                      </div>
                    </div>
                )}
              </div>
            </div>

            <div className="px-4 sm:px-6 py-3.5 sm:py-4 border-t border-zinc-200 dark:border-zinc-800 flex justify-end gap-3 bg-white dark:bg-zinc-900">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2.5 sm:py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-300 cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={saving || uploading}
                className="px-5 py-2.5 sm:py-2 rounded-lg font-display font-bold text-xs text-white cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: 'var(--brand-accent)' }}
              >
                {uploading
                  ? isAr
                    ? 'جاري رفع الصورة...'
                    : 'Uploading...'
                  : saving
                  ? isAr
                    ? 'جاري الحفظ...'
                    : 'Saving...'
                  : isAr
                  ? 'حفظ المنتج'
                  : 'Save Product'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirmation Dialogs */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
              {isAr ? 'حذف المنتج؟' : 'Delete Product?'}
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {isAr ? (
                <>
                  هل تريد حذف <strong>{deleteTarget.name}</strong> ({deleteTarget.sku}) نهائياً من كتالوج المتجر؟
                </>
              ) : (
                <>
                  Permanently remove <strong>{deleteTarget.name}</strong> ({deleteTarget.sku}) from the store catalog?
                </>
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 disabled:opacity-50 cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleDelete}
                className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {actionBusy ? t('common.deleting') : isAr ? 'تأكيد الحذف' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmBulk && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
              {isAr ? 'تأكيد الإجراء الجماعي' : 'Confirm Bulk Action'}
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {isAr ? (
                <>
                  {confirmBulk.label} لعدد <strong>{selectedIds.length}</strong> منتج محدد؟
                </>
              ) : (
                <>
                  {confirmBulk.label} for <strong>{selectedIds.length}</strong> selected products?
                </>
              )}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={actionBusy}
                onClick={() => setConfirmBulk(null)}
                className="px-3.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 disabled:opacity-50 cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={executeBulkAction}
                className="px-3.5 py-2 rounded-lg bg-zinc-950 dark:bg-white text-white dark:text-zinc-950 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {actionBusy ? (isAr ? 'جاري التنفيذ...' : 'Processing...') : isAr ? 'متابعة' : 'Proceed'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
