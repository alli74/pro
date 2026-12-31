import React, { useEffect, useState } from 'react';
import { ExternalLink, Plus, Save, Trash2, Upload, X } from 'lucide-react';
import { useAdminApi, useAdminLiveSync, useAdminPermissions } from './adminApi';
import { useStore } from '../context/StoreContext';
import { clearCmsPageCache } from '../pages/SecondaryPages';
import { getLocalizedCmsPage, hasEnglishTranslation, translateServerError } from '../i18n';
import { stripInvisibleUrlChars } from '../utils/urlSafety';
import type { CmsPage } from '../types';

const CORE_CMS_SLUGS = new Set([
  'about-us',
  'contact-us',
  'privacy-policy',
  'terms-conditions',
  'shipping-policy',
  'return-policy',
]);

export function AdminCmsPages() {
  const { adminFetch } = useAdminApi();
  const { can } = useAdminPermissions();
  const canEdit = can('cms.edit');
  const canDelete = can('cms.delete');
  const { showToast, refreshStore, navigate, lang, t } = useStore();
  const [pages, setPages] = useState<CmsPage[]>([]);
  const [activeSlug, setActiveSlug] = useState('about-us');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [newPageOpen, setNewPageOpen] = useState(false);
  const [newSlug, setNewSlug] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<CmsPage | null>(null);
  const pagesSnapshotRef = React.useRef<string>('');
  const pagesRef = React.useRef<CmsPage[]>([]);
  pagesRef.current = pages;

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const rows = await adminFetch<CmsPage[]>('/api/admin/cms');
      if (!silent || JSON.stringify(pagesRef.current) === pagesSnapshotRef.current) {
        setPages(rows);
        pagesSnapshotRef.current = JSON.stringify(rows);
        if (rows.length > 0 && !rows.find((r) => r.slug === activeSlug)) {
          setActiveSlug(rows[0].slug);
        }
      }
    } catch (err) {
      if (!silent) {
        showToast(translateServerError(err instanceof Error ? err.message : t('admin.cms.loadFailed'), lang), 'error');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void load(false);
  }, []);

  useAdminLiveSync(() => {
    if (!saving && !uploading) {
      void load(true);
    }
  });

  const current = pages.find((p) => p.slug === activeSlug);

  const updateField = (field: keyof CmsPage, value: string) => {
    setPages((prev) => prev.map((p) => (p.slug === activeSlug ? { ...p, [field]: value } : p)));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || uploading) return;
    const targetSlug = activeSlug;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await adminFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd });
      setPages((prev) => prev.map((p) => (p.slug === targetSlug ? { ...p, hero_image_url: res.url } : p)));
      showToast(t('admin.cms.imageUploaded'));
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : t('admin.cms.uploadFailed'), lang), 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!current || saving || uploading) return;
    const cleanTitle = String(current.title || '').trim();
    if (!cleanTitle) {
      showToast(t('admin.cms.titleRequired'), 'error');
      return;
    }
    setSaving(true);
    try {
      const saved = await adminFetch<CmsPage>(`/api/admin/cms/${encodeURIComponent(current.slug)}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...current,
          title: cleanTitle,
          title_en: String(current.title_en || '').trim(),
          subtitle_en: String(current.subtitle_en || '').trim(),
          body_markdown_en: String(current.body_markdown_en || ''),
          hero_image_url: stripInvisibleUrlChars(current.hero_image_url),
        }),
      });
      setPages((prev) => {
        const next = prev.map((p) => (p.slug === current.slug ? saved : p));
        pagesSnapshotRef.current = JSON.stringify(next);
        return next;
      });
      clearCmsPageCache(saved.slug);
      await refreshStore(true);
      showToast(t('admin.cms.saved', { title: saved.title }));
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : t('admin.cms.saveFailed'), lang), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePage = async () => {
    if (!deleteTarget || saving) return;
    setSaving(true);
    try {
      await adminFetch(`/api/admin/cms/${encodeURIComponent(deleteTarget.slug)}`, { method: 'DELETE' });
      clearCmsPageCache(deleteTarget.slug);
      const remaining = pages.filter((p) => p.slug !== deleteTarget.slug);
      setPages(remaining);
      if (activeSlug === deleteTarget.slug) {
        setActiveSlug(remaining[0]?.slug || 'about-us');
      }
      setDeleteTarget(null);
      await refreshStore(true);
      showToast(t('admin.cms.deleted'));
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : t('admin.cms.deleteFailed'), lang), 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleCreatePage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;
    const cleanTitle = newTitle.trim();
    const cleanSlug = (newSlug.trim() || cleanTitle)
      .toLowerCase()
      .replace(/[^a-z0-9\u0600-\u06FF]+/g, '-')
      .replace(/(^-|-$)/g, '');
    if (!cleanTitle || !cleanSlug) {
      showToast(t('admin.cms.slugTitleRequired'), 'error');
      return;
    }
    setSaving(true);
    try {
      const created = await adminFetch<CmsPage>(`/api/admin/cms/${encodeURIComponent(cleanSlug)}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: cleanTitle,
          title_en: '',
          subtitle: '',
          subtitle_en: '',
          body_markdown: '',
          body_markdown_en: '',
          hero_image_url: '',
        }),
      });
      setPages((prev) => {
        const exists = prev.some((p) => p.slug === created.slug);
        return exists ? prev.map((p) => (p.slug === created.slug ? created : p)) : [...prev, created];
      });
      setActiveSlug(created.slug);
      setNewPageOpen(false);
      setNewSlug('');
      setNewTitle('');
      clearCmsPageCache(created.slug);
      await refreshStore(true);
      showToast(t('admin.cms.created', { title: created.title }));
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : t('admin.cms.createFailed'), lang), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display admin-page-title font-bold text-zinc-950">{t('admin.cms.title')}</h1>
          <p className="text-xs text-zinc-500">{t('admin.cms.subtitle')}</p>
        </div>
        {canEdit ? (
          <button
            type="button"
            onClick={() => setNewPageOpen(true)}
            className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-display font-bold text-xs text-white cursor-pointer min-h-[44px]"
            style={{ backgroundColor: 'var(--brand-accent)' }}
          >
            <Plus className="w-4 h-4" />
            <span>{t('admin.cms.newBtn')}</span>
          </button>
        ) : (
          <span className="inline-flex items-center px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-medium text-zinc-500">
            {t('admin.settings.viewOnly')}
          </span>
        )}
      </div>

      {loading ? (
        <div className="h-72 rounded-xl bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
      ) : (
        <div className="grid xl:grid-cols-12 gap-4 sm:gap-6 items-start">
          <div className="xl:col-span-3 flex xl:flex-col gap-1.5 overflow-x-auto no-scrollbar p-2 rounded-xl bg-white border border-zinc-200">
            {pages.map((p) => {
              const loc = getLocalizedCmsPage(p, lang);
              const enReady = hasEnglishTranslation('cms', p);
              return (
                <button
                  key={p.slug}
                  type="button"
                  onClick={() => setActiveSlug(p.slug)}
                  className={`shrink-0 xl:shrink xl:w-full text-start px-3.5 py-2.5 rounded-lg text-xs font-semibold cursor-pointer min-h-[44px] ${
                    activeSlug === p.slug ? 'bg-zinc-950 text-white' : 'text-zinc-700 hover:bg-zinc-100'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="block truncate">{loc.title}</span>
                    {CORE_CMS_SLUGS.has(p.slug) && (
                      <span
                        className={`text-[9px] px-1.5 py-0.5 rounded shrink-0 ${
                          activeSlug === p.slug ? 'bg-white/15 text-white' : 'bg-zinc-100 text-zinc-500'
                        }`}
                      >
                        {t('admin.cms.coreBadge')}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="block text-[10px] font-mono opacity-60 truncate" dir="ltr">
                      /{p.slug}
                    </span>
                    <span
                      className={`text-[9px] font-semibold shrink-0 ${
                        enReady
                          ? activeSlug === p.slug
                            ? 'text-emerald-300'
                            : 'text-emerald-600'
                          : activeSlug === p.slug
                          ? 'text-amber-300'
                          : 'text-amber-600'
                      }`}
                    >
                      {enReady ? 'EN ✓' : 'EN !'}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {current && (
            <form
              onSubmit={handleSave}
              noValidate
              className="xl:col-span-9 p-4 sm:p-6 rounded-xl bg-white border border-zinc-200 space-y-4 text-xs min-w-0"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-zinc-100 dark:border-zinc-800">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-zinc-500 break-all" dir="ltr">
                    /page/{current.slug}
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold ${
                      hasEnglishTranslation('cms', current)
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}
                  >
                    {hasEnglishTranslation('cms', current)
                      ? t('admin.translationReady')
                      : t('admin.translationMissing')}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  {canDelete && !CORE_CMS_SLUGS.has(current.slug) && (
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(current)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 hover:underline cursor-pointer min-h-[36px]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>{t('admin.cms.deletePageBtn')}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => navigate(`/page/${current.slug}`)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-300 hover:underline cursor-pointer min-h-[36px]"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{t('admin.cms.previewBtn')}</span>
                  </button>
                </div>
              </div>

              <fieldset disabled={!canEdit} className="space-y-4 min-w-0">
                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      {t('admin.cms.pageTitleLabel')}
                    </label>
                    <input
                      type="text"
                      required
                      value={current.title}
                      onChange={(e) => updateField('title', e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-950 dark:text-white disabled:opacity-75"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      {t('admin.cms.pageTitleEnLabel')}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={current.title_en || ''}
                      onChange={(e) => updateField('title_en', e.target.value)}
                      placeholder="English page title"
                      className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-950 dark:text-white disabled:opacity-75"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      {t('admin.cms.subtitleLabel')}
                    </label>
                    <input
                      type="text"
                      value={current.subtitle}
                      onChange={(e) => updateField('subtitle', e.target.value)}
                      className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-950 dark:text-white disabled:opacity-75"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      {t('admin.cms.subtitleEnLabel')}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={current.subtitle_en || ''}
                      onChange={(e) => updateField('subtitle_en', e.target.value)}
                      placeholder="English subtitle"
                      className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-950 dark:text-white disabled:opacity-75"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('admin.cms.heroImageLabel')}
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="text"
                      dir="ltr"
                      value={current.hero_image_url}
                      onChange={(e) => updateField('hero_image_url', e.target.value)}
                      placeholder={t('admin.cms.heroImagePlaceholder')}
                      className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white disabled:opacity-75"
                    />
                    {canEdit && (
                      <label className="px-3.5 h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 flex items-center justify-center gap-1.5 font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploading ? t('common.uploading') : t('common.upload')}</span>
                        <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                      </label>
                    )}
                  </div>
                </div>

                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('admin.cms.bodyLabel')}
                  </label>
                  <textarea
                    rows={8}
                    value={current.body_markdown}
                    onChange={(e) => updateField('body_markdown', e.target.value)}
                    placeholder={t('admin.cms.bodyPlaceholder')}
                    className="w-full p-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-950 dark:text-white leading-relaxed disabled:opacity-75"
                  />
                </div>

                <div>
                  <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                    {t('admin.cms.bodyEnLabel')}
                  </label>
                  <textarea
                    rows={8}
                    dir="ltr"
                    value={current.body_markdown_en || ''}
                    onChange={(e) => updateField('body_markdown_en', e.target.value)}
                    placeholder="Write English page content here (Markdown supported)..."
                    className="w-full p-3.5 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-950 dark:text-white leading-relaxed disabled:opacity-75"
                  />
                </div>
              </fieldset>

              {canEdit && (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={saving || uploading}
                    className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-display font-bold text-xs text-white cursor-pointer disabled:opacity-50 min-h-[42px]"
                    style={{ backgroundColor: 'var(--brand-accent)' }}
                  >
                    <Save className="w-4 h-4" />
                    <span>
                      {uploading
                        ? t('admin.settings.uploadingImage')
                        : saving
                        ? t('common.saving')
                        : t('admin.cms.savePageBtn')}
                    </span>
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      )}

      {newPageOpen && canEdit && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleCreatePage}
            noValidate
            className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-white border border-zinc-200 rounded-t-2xl sm:rounded-2xl p-4 sm:p-6 pb-safe-lg space-y-4 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-bold text-zinc-950">{t('admin.cms.newModalTitle')}</h2>
              <button
                type="button"
                onClick={() => setNewPageOpen(false)}
                className="w-10 h-10 rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-500 cursor-pointer shrink-0"
                aria-label={t('aria.closeModal')}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">{t('admin.cms.newTitleLabel')}</label>
              <input
                type="text"
                required
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={t('admin.cms.newTitlePlaceholder')}
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 bg-white text-zinc-950"
              />
            </div>
            <div>
              <label className="block font-semibold text-zinc-700 mb-1">{t('admin.cms.newSlugLabel')}</label>
              <input
                type="text"
                dir="ltr"
                value={newSlug}
                onChange={(e) => setNewSlug(e.target.value)}
                placeholder={t('admin.cms.newSlugPlaceholder')}
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 bg-white font-mono text-zinc-950"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setNewPageOpen(false)}
                className="flex-1 sm:flex-none px-4 min-h-[44px] sm:min-h-[40px] rounded-lg border border-zinc-300 text-zinc-700 cursor-pointer"
              >
                {t('common.cancel')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 sm:flex-none px-5 min-h-[44px] sm:min-h-[40px] rounded-lg font-display font-bold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--brand-accent)' }}
              >
                {saving ? t('common.saving') : t('admin.cms.createOpenBtn')}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && canDelete && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">
              {t('admin.cms.deleteModalTitle')}
            </h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              {t('admin.cms.deleteConfirm', { title: deleteTarget.title })}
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
                disabled={saving}
                onClick={() => void handleDeletePage()}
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
