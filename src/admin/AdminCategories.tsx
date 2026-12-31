import React, { useEffect, useState } from 'react';
import { Edit2, Eye, EyeOff, Plus, Trash2, Upload, X } from 'lucide-react';
import { isConflictError, useAdminApi, useAdminLiveSync, useAdminPermissions } from './adminApi';
import { useStore } from '../context/StoreContext';
import { ResilientImage } from '../components/ResilientImage';
import { getLocalizedCategoryText, hasEnglishTranslation, translateServerError } from '../i18n';
import { stripInvisibleUrlChars } from '../utils/urlSafety';
import type { Category } from '../types';

export function AdminCategories() {
  const { adminFetch } = useAdminApi();
  const { can, canAny } = useAdminPermissions();
  const canCreate = can('categories.create');
  const canEdit = can('categories.edit');
  const canDelete = can('categories.delete');
  const canUpload = canAny(['products.media_upload', 'categories.create', 'categories.edit']);
  const { showToast, refreshStore, lang, t } = useStore();
  const isAr = lang === 'ar';
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<Category> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const rows = await adminFetch<Category[]>('/api/admin/categories');
      setCategories(rows);
    } catch (err) {
      if (!silent) {
        showToast(translateServerError(err instanceof Error ? err.message : t('admin.categories.loadFailed'), lang), 'error');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void load(false);
  }, []);

  useAdminLiveSync(() => {
    if (!saving && togglingId === null) {
      void load(true);
    }
  });

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await adminFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd });
      setEditing((prev) => (prev ? { ...prev, image_url: res.url } : prev));
      showToast(t('admin.categories.imageUploaded'));
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : t('admin.categories.uploadFailed'), lang), 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing || saving || uploading) return;
    const cleanName = String(editing.name || '').trim();
    if (!cleanName) {
      showToast(t('admin.categories.nameRequired'), 'error');
      return;
    }
    const payload = {
      ...editing,
      name: cleanName,
      name_en: String(editing.name_en || '').trim(),
      slug: String(editing.slug || '').trim(),
      description: String(editing.description || '').trim(),
      description_en: String(editing.description_en || '').trim(),
      image_url: stripInvisibleUrlChars(editing.image_url),
    };
    setSaving(true);
    try {
      if (editing.id) {
        const expectedUpdatedAt = editing.updated_at || editing.created_at;
        await adminFetch(`/api/admin/categories/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(expectedUpdatedAt ? { ...payload, expected_updated_at: expectedUpdatedAt } : payload),
        });
        showToast(t('admin.categories.updated'));
      } else {
        await adminFetch('/api/admin/categories', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(t('admin.categories.created'));
      }
      setEditing(null);
      await load();
      await refreshStore(true);
    } catch (err) {
      if (isConflictError(err)) {
        const currentCategory = (err.payload as { current?: Category } | undefined)?.current;
        if (currentCategory) setEditing({ ...currentCategory });
        void load(true);
        showToast(
          isAr
            ? 'تم تعديل هذا التصنيف من جهاز آخر. تم تحميل أحدث نسخة لمنع فقدان التعديلات.'
            : 'This category was updated from another device. Latest version loaded to prevent overwriting.',
          'error'
        );
      } else {
        showToast(translateServerError(err instanceof Error ? err.message : t('admin.categories.saveFailed'), lang), 'error');
      }
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || saving) return;
    setSaving(true);
    try {
      await adminFetch(`/api/admin/categories/${deleteTarget.id}`, { method: 'DELETE' });
      showToast(t('admin.categories.deleted'));
      setDeleteTarget(null);
      await load();
      await refreshStore(true);
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : t('admin.categories.deleteFailed'), lang), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleVisibility = async (cat: Category) => {
    if (!canEdit || togglingId !== null) return;
    const nextVisible = cat.is_visible ? 0 : 1;
    setTogglingId(cat.id);
    try {
      await adminFetch(`/api/admin/categories/${cat.id}`, {
        method: 'PUT',
        body: JSON.stringify({ is_visible: nextVisible }),
      });
      setCategories((prev) => prev.map((c) => (c.id === cat.id ? { ...c, is_visible: nextVisible } : c)));
      await refreshStore(true);
      const locName = getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang, {
        name_en: cat.name_en,
        description_en: cat.description_en,
      }).name;
      showToast(
        nextVisible
          ? isAr
            ? `تم إظهار تصنيف «${locName}» وكل منتجاته في المتجر`
            : `Category "${locName}" and its products are now visible`
          : isAr
          ? `تم إخفاء تصنيف «${locName}» وكل منتجاته من المتجر`
          : `Category "${locName}" and its products are now hidden`
      );
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : t('admin.categories.saveFailed'), lang), 'error');
    } finally {
      setTogglingId(null);
    }
  };

  const visibleCount = categories.filter((c) => c.is_visible !== 0).length;
  const hiddenCount = categories.length - visibleCount;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white">
            {t('admin.categories.title')}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('admin.categories.subtitle')}
            {' · '}
            {isAr
              ? 'إخفاء أي تصنيف يخفي التصنيف وكل منتجاته من المتجر فورًا بدون حذفها.'
              : 'Hiding a category instantly hides the category and all its products from the storefront without deleting them.'}
          </p>
          {!loading && categories.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 mt-2 text-[11px] font-semibold">
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                <Eye className="w-3 h-3" />
                <span>{isAr ? `${visibleCount} ظاهر` : `${visibleCount} visible`}</span>
              </span>
              {hiddenCount > 0 && (
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 border border-amber-200 tabular-nums">
                  <EyeOff className="w-3 h-3" />
                  <span>{isAr ? `${hiddenCount} مخفي` : `${hiddenCount} hidden`}</span>
                </span>
              )}
            </div>
          )}
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() =>
              setEditing({
                name: '',
                name_en: '',
                slug: '',
                description: '',
                description_en: '',
                image_url: '',
                sort_order: categories.length + 1,
                is_visible: 1,
              })
            }
            className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-display font-bold text-xs text-white cursor-pointer min-h-[44px]"
            style={{ backgroundColor: 'var(--brand-accent)' }}
          >
            <Plus className="w-4 h-4" />
            <span>{t('admin.categories.addBtn')}</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-56 rounded-xl bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
          ))}
        </div>
      ) : categories.length === 0 ? (
        <div className="p-10 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-center space-y-3">
          <p className="text-xs text-zinc-500">{t('admin.categories.empty')}</p>
          {canCreate && (
            <button
              type="button"
              onClick={() =>
                setEditing({
                  name: '',
                  name_en: '',
                  slug: '',
                  description: '',
                  description_en: '',
                  image_url: '',
                  sort_order: 1,
                  is_visible: 1,
                })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-display font-bold text-xs text-white cursor-pointer"
              style={{ backgroundColor: 'var(--brand-accent)' }}
            >
              <Plus className="w-4 h-4" />
              <span>{t('admin.categories.addFirstBtn')}</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
          {categories.map((cat) => {
            const loc = getLocalizedCategoryText(cat.slug, cat.name, cat.description, lang, {
              name_en: cat.name_en,
              description_en: cat.description_en,
            });
            const enReady = hasEnglishTranslation('category', cat);
            const isVisible = cat.is_visible !== 0;
            const isToggling = togglingId === cat.id;
            return (
              <div
                key={cat.id}
                className={`rounded-xl bg-white dark:bg-zinc-900 border overflow-hidden flex flex-col transition-opacity ${
                  isVisible
                    ? 'border-zinc-200 dark:border-zinc-800'
                    : 'border-amber-300/80 dark:border-amber-700/60 bg-zinc-50/80 dark:bg-zinc-900/70'
                }`}
              >
                <div className="relative aspect-[16/9] bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                  <ResilientImage
                    src={cat.image_url}
                    alt={loc.name}
                    className={`w-full h-full object-cover transition-all ${isVisible ? '' : 'opacity-45 grayscale'}`}
                  />
                  <span
                    className={`absolute top-2.5 start-2.5 inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold shadow-sm ${
                      isVisible
                        ? 'bg-emerald-600/95 text-white'
                        : 'bg-zinc-900/90 text-amber-300 border border-amber-400/40'
                    }`}
                  >
                    {isVisible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                    <span>
                      {isVisible
                        ? isAr
                          ? 'ظاهر في المتجر'
                          : 'Visible'
                        : isAr
                        ? 'مخفي من المتجر'
                        : 'Hidden'}
                    </span>
                  </span>
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3
                        className={`font-display font-bold text-base truncate ${
                          isVisible ? 'text-zinc-950 dark:text-white' : 'text-zinc-500 dark:text-zinc-400'
                        }`}
                      >
                        {loc.name}
                      </h3>
                      <span className="text-xs text-zinc-500 tabular-nums shrink-0">
                        {t('admin.categories.orderLabel', { order: cat.sort_order })}
                      </span>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2">{loc.description}</p>
                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold ${
                          enReady
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        {enReady ? t('admin.translationReady') : t('admin.translationMissing')}
                      </span>
                      {!isVisible && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          {isAr ? 'المنتجات بداخل التصنيف مخفية أيضًا' : 'All products inside are hidden'}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-zinc-100 dark:border-zinc-800 text-xs">
                    <span className="text-zinc-500 tabular-nums">
                      {t('admin.categories.productsCount', { count: cat.product_count || 0 })}
                    </span>
                    <div className="flex items-center gap-1.5">
                      {canEdit && (
                        <button
                          type="button"
                          disabled={togglingId !== null}
                          onClick={() => handleToggleVisibility(cat)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg font-semibold cursor-pointer min-h-[36px] disabled:opacity-50 transition-colors ${
                            isVisible
                              ? 'bg-zinc-100 dark:bg-zinc-800 text-zinc-700 dark:text-zinc-200 hover:bg-amber-50 hover:text-amber-800 border border-zinc-200 dark:border-zinc-700'
                              : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                          }`}
                          title={
                            isVisible
                              ? isAr
                                ? 'إخفاء التصنيف وكل منتجاته من المتجر'
                                : 'Hide category and its products'
                              : isAr
                              ? 'إظهار التصنيف وكل منتجاته في المتجر'
                              : 'Show category and its products'
                          }
                        >
                          {isVisible ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                          <span>
                            {isToggling
                              ? isAr
                                ? 'جارٍ...'
                                : '...'
                              : isVisible
                              ? isAr
                                ? 'إخفاء'
                                : 'Hide'
                              : isAr
                              ? 'إظهار'
                              : 'Show'}
                          </span>
                        </button>
                      )}
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => setEditing({ ...cat })}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer min-h-[36px]"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>{t('common.edit')}</span>
                        </button>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(cat)}
                          className="inline-flex items-center justify-center p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer min-w-[36px] min-h-[36px]"
                          aria-label={`${t('common.delete')} ${loc.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {editing && (editing.id ? canEdit : canCreate) && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSave}
            noValidate
            className="w-full max-w-md max-h-[92dvh] bg-white border border-zinc-200 rounded-t-2xl sm:rounded-2xl p-4 sm:p-6 pb-safe-lg space-y-4 overflow-y-auto overscroll-contain"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-zinc-950">
                {editing.id ? t('admin.categories.editTitle') : t('admin.categories.newTitle')}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="w-10 h-10 rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-500 cursor-pointer shrink-0"
                aria-label={t('aria.closeModal')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {t('admin.categories.nameLabel')}
              </label>
              <input
                type="text"
                required
                value={editing.name || ''}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {t('admin.categories.nameEnLabel')}
              </label>
              <input
                type="text"
                dir="ltr"
                value={editing.name_en || ''}
                onChange={(e) => setEditing({ ...editing, name_en: e.target.value })}
                placeholder="e.g. Custom Audio Figurines"
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {t('admin.categories.slugLabel')}
              </label>
              <input
                type="text"
                dir="ltr"
                value={editing.slug || ''}
                onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                placeholder={t('admin.categories.slugPlaceholder')}
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono text-zinc-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {t('admin.categories.descLabel')}
              </label>
              <textarea
                rows={2}
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="w-full p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {t('admin.categories.descEnLabel')}
              </label>
              <textarea
                rows={2}
                dir="ltr"
                value={editing.description_en || ''}
                onChange={(e) => setEditing({ ...editing, description_en: e.target.value })}
                placeholder={isAr ? 'الوصف بالإنجليزية (اختياري)' : 'English description (optional)'}
                className="w-full p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {t('admin.categories.imageLabel')}
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={editing.image_url || ''}
                  onChange={(e) => setEditing({ ...editing, image_url: e.target.value })}
                  placeholder="/uploads/..."
                  className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono text-zinc-950 dark:text-white"
                />
                {canUpload && (
                  <label className="px-3.5 h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 flex items-center justify-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploading ? t('common.uploading') : t('common.upload')}</span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                  </label>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                  {t('admin.categories.sortOrderLabel')}
                </label>
                <input
                  type="number"
                  value={editing.sort_order ?? 0}
                  onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm tabular-nums text-zinc-950 dark:text-white"
                />
              </div>
              <div>
                <label className="flex items-center gap-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300 pt-4 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editing.is_visible !== 0}
                    onChange={(e) => setEditing({ ...editing, is_visible: e.target.checked ? 1 : 0 })}
                  />
                  <span>{t('admin.categories.visibleCheckbox')}</span>
                </label>
                <p className="text-[11px] text-zinc-500 mt-1">
                  {isAr
                    ? 'عند الإخفاء يختفي التصنيف وكل منتجاته من المتجر مؤقتًا.'
                    : 'Unchecking hides this category and all products in it.'}
                </p>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="flex-1 sm:flex-none px-4 min-h-[44px] sm:min-h-[40px] rounded-lg border border-zinc-300 text-xs font-semibold text-zinc-700 cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={saving || uploading}
                className="flex-1 sm:flex-none px-5 min-h-[44px] sm:min-h-[40px] rounded-lg font-display font-bold text-xs text-white cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: 'var(--brand-accent)' }}
              >
                {uploading ? t('common.uploading') : saving ? t('common.saving') : t('common.save')}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && canDelete && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
              {t('admin.categories.deleteTitle')}
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {t('admin.categories.deleteConfirm', {
                name: getLocalizedCategoryText(deleteTarget.slug, deleteTarget.name, deleteTarget.description, lang, {
                  name_en: deleteTarget.name_en,
                  description_en: deleteTarget.description_en,
                }).name,
              })}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer disabled:opacity-50"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={confirmDelete}
                className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {saving ? t('common.deleting') : t('common.confirmDelete')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
