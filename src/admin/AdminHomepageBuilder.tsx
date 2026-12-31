import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Eye, EyeOff, Plus, Save, Trash2, Upload } from 'lucide-react';
import { isConflictError, useAdminApi, useAdminLiveSync, useAdminPermissions } from './adminApi';
import { useStore } from '../context/StoreContext';
import { hasEnglishTranslation, translateServerError, type TranslationKey } from '../i18n';
import type { HomepageSection } from '../types';

interface FeatureCardItem {
  title: string;
  description: string;
}

const SECTION_LABEL_KEYS: Record<string, TranslationKey> = {
  hero: 'admin.homepage.secHero',
  categories: 'admin.homepage.secCategories',
  new_arrivals: 'admin.homepage.secNewArrivals',
  promo_banner: 'admin.homepage.secPromoBanner',
  keychains_collection: 'admin.homepage.secKeychains',
  best_sellers: 'admin.homepage.secBestSellers',
  featured_products: 'admin.homepage.secFeatured',
  why_13playx: 'admin.homepage.secWhy',
  newsletter: 'admin.homepage.secNewsletter',
};

export function AdminHomepageBuilder() {
  const { adminFetch } = useAdminApi();
  const { can } = useAdminPermissions();
  const canEdit = can('homepage.edit');
  const { showToast, refreshStore, lang, t } = useStore();
  const isAr = lang === 'ar';
  const [sections, setSections] = useState<HomepageSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [togglingKey, setTogglingKey] = useState<string | null>(null);
  const [expandedHiddenKeys, setExpandedHiddenKeys] = useState<Record<string, boolean>>({});
  const serverSnapshotRef = React.useRef<string>('');
  const latestUpdatedAtRef = React.useRef<string>('');
  const sectionsRef = React.useRef<HomepageSection[]>([]);
  sectionsRef.current = sections;

  const recordServerSections = (data: HomepageSection[]) => {
    setSections(data);
    serverSnapshotRef.current = JSON.stringify(data);
    latestUpdatedAtRef.current = data.reduce(
      (max, s) => (s.updated_at && s.updated_at > max ? s.updated_at : max),
      ''
    );
  };

  const load = async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const data = await adminFetch<HomepageSection[]>('/api/admin/homepage');
      if (!silent || JSON.stringify(sectionsRef.current) === serverSnapshotRef.current) {
        recordServerSections(data);
      }
    } catch (err) {
      if (!silent) {
        showToast(translateServerError(err instanceof Error ? err.message : t('admin.homepage.loadFailed'), lang), 'error');
      }
    } finally {
      if (!silent) setLoading(false);
    }
  };

  useEffect(() => {
    void load(false);
  }, []);

  useAdminLiveSync(() => {
    if (!saving && !uploading && !togglingKey) {
      void load(true);
    }
  });

  const updateSection = (idx: number, patch: Partial<HomepageSection>) => {
    setSections((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const updateContent = (idx: number, key: string, value: unknown) => {
    setSections((prev) =>
      prev.map((s, i) => (i === idx ? { ...s, content: { ...s.content, [key]: value } } : s))
    );
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    const temp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = temp;
    setSections(copy.map((s, i) => ({ ...s, sort_order: i + 1 })));
  };

  const handleImageUpload = async (idx: number, fieldKey: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || uploading) return;
    const targetSectionId = sections[idx]?.id;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await adminFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd });
      setSections((prev) =>
        prev.map((s, i) =>
          (targetSectionId !== undefined ? s.id === targetSectionId : i === idx)
            ? { ...s, content: { ...s.content, [fieldKey]: res.url } }
            : s
        )
      );
      showToast(t('admin.homepage.imageUploaded'));
    } catch (err) {
      showToast(translateServerError(err instanceof Error ? err.message : t('admin.homepage.uploadFailed'), lang), 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const persistSections = async (nextSections: HomepageSection[], successMsg: string, keyMarker?: string) => {
    if (saving || uploading || loading || togglingKey) return;
    if (keyMarker) setTogglingKey(keyMarker);
    else setSaving(true);
    try {
      const updated = await adminFetch<HomepageSection[]>('/api/admin/homepage', {
        method: 'PUT',
        body: JSON.stringify({
          sections: nextSections,
          expected_updated_at: latestUpdatedAtRef.current || undefined,
        }),
      });
      recordServerSections(updated);
      await refreshStore(true);
      showToast(successMsg);
    } catch (err) {
      if (isConflictError(err)) {
        const currentSections = (err.payload as { current?: HomepageSection[] } | undefined)?.current;
        if (Array.isArray(currentSections)) {
          recordServerSections(currentSections);
        } else {
          void load(false);
        }
        showToast(
          isAr
            ? 'تم تعديل أقسام الصفحة الرئيسية من جهاز آخر. تم تحميل أحدث نسخة لمنع فقدان التعديلات.'
            : 'Homepage sections were updated from another device. Latest version loaded to prevent overwriting.',
          'error'
        );
      } else {
        showToast(translateServerError(err instanceof Error ? err.message : t('admin.homepage.saveFailed'), lang), 'error');
      }
    } finally {
      if (keyMarker) setTogglingKey(null);
      else setSaving(false);
    }
  };

  const handleToggleSectionVisibility = async (idx: number) => {
    if (!canEdit || saving || uploading || loading || togglingKey) return;
    const sec = sections[idx];
    if (!sec) return;
    const nextVisible = sec.is_visible ? 0 : 1;
    const nextSections = sections.map((s, i) => (i === idx ? { ...s, is_visible: nextVisible } : s));
    const secLabelKey = SECTION_LABEL_KEYS[sec.section_key];
    const secDisplayName = secLabelKey ? t(secLabelKey) : sec.section_key.replace(/_/g, ' ');
    setSections(nextSections);
    await persistSections(
      nextSections,
      nextVisible
        ? isAr
          ? `تم إظهار قسم «${secDisplayName}» في المتجر`
          : `Section "${secDisplayName}" is now visible`
        : isAr
        ? `تم إخفاء قسم «${secDisplayName}» من المتجر`
        : `Section "${secDisplayName}" is now hidden`,
      sec.section_key
    );
  };

  const handleSetAllVisibility = async (visible: 0 | 1) => {
    if (!canEdit || saving || uploading || loading || togglingKey) return;
    const nextSections = sections.map((s) => ({ ...s, is_visible: visible }));
    setSections(nextSections);
    await persistSections(
      nextSections,
      visible
        ? isAr
          ? 'تم إظهار جميع أقسام الصفحة الرئيسية'
          : 'All homepage sections are now visible'
        : isAr
        ? 'تم إخفاء جميع أقسام الصفحة الرئيسية'
        : 'All homepage sections are now hidden',
      '__all__'
    );
  };

  const handleSaveAll = async () => {
    await persistSections(sections, t('admin.homepage.published'));
  };

  const visibleSectionsCount = sections.filter((s) => Boolean(s.is_visible)).length;
  const hiddenSectionsCount = sections.length - visibleSectionsCount;

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white">
            {t('admin.homepage.title')}
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            {t('admin.homepage.subtitle')}
          </p>
        </div>
        {canEdit ? (
          <button
            type="button"
            disabled={saving || uploading || loading}
            onClick={handleSaveAll}
            className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-display font-bold text-xs text-white cursor-pointer disabled:opacity-50 min-h-[44px]"
            style={{ backgroundColor: 'var(--brand-accent)' }}
          >
            <Save className="w-4 h-4" />
            <span>
              {uploading
                ? t('admin.homepage.uploadingImage')
                : saving
                ? t('admin.homepage.publishingBtn')
                : t('admin.homepage.publishBtn')}
            </span>
          </button>
        ) : (
          <span className="inline-flex items-center px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-medium text-zinc-500">
            {t('admin.homepage.viewOnly')}
          </span>
        )}
      </div>

      {loading ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-32 rounded-xl bg-zinc-200 dark:bg-zinc-800 animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          {/* Quick 1-Click Section Visibility Control Bar */}
          <div className="p-4 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-display font-bold text-xs text-zinc-950 dark:text-white">
                  {isAr ? 'التحكم السريع في إظهار وإخفاء الأقسام' : 'Quick Section Visibility'}
                </span>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold tabular-nums">
                  <Eye className="w-3 h-3" />
                  <span>{isAr ? `${visibleSectionsCount} ظاهر` : `${visibleSectionsCount} visible`}</span>
                </span>
                {hiddenSectionsCount > 0 && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-semibold tabular-nums">
                    <EyeOff className="w-3 h-3" />
                    <span>{isAr ? `${hiddenSectionsCount} مخفي` : `${hiddenSectionsCount} hidden`}</span>
                  </span>
                )}
              </div>
              {canEdit && hiddenSectionsCount > 0 && (
                <button
                  type="button"
                  disabled={Boolean(togglingKey) || saving}
                  onClick={() => handleSetAllVisibility(1)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 cursor-pointer disabled:opacity-50"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{isAr ? 'إظهار جميع الأقسام' : 'Show All Sections'}</span>
                </button>
              )}
            </div>
            <p className="text-[11px] text-zinc-500">
              {isAr
                ? 'اضغط على أي قسم لإظهاره أو إخفائه فورًا على المتجر بدون الحاجة للضغط على زر النشر.'
                : 'Click any section below to show or hide it on the storefront immediately.'}
            </p>
            <div className="flex flex-wrap gap-2">
              {sections.map((sec, idx) => {
                const secLabelKey = SECTION_LABEL_KEYS[sec.section_key];
                const secDisplayName = secLabelKey ? t(secLabelKey) : sec.section_key.replace(/_/g, ' ');
                const isVis = Boolean(sec.is_visible);
                const isBusy = togglingKey === sec.section_key || togglingKey === '__all__';
                return (
                  <button
                    key={sec.section_key}
                    type="button"
                    disabled={!canEdit || Boolean(togglingKey) || saving}
                    onClick={() => canEdit && handleToggleSectionVisibility(idx)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors min-h-[34px] ${
                      canEdit ? 'cursor-pointer' : 'cursor-default'
                    } disabled:opacity-60 ${
                      isVis
                        ? 'bg-emerald-50/80 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
                        : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 border-zinc-200 dark:border-zinc-700 hover:bg-amber-50 hover:text-amber-800 line-through decoration-zinc-400'
                    }`}
                  >
                    {isVis ? <Eye className="w-3.5 h-3.5 shrink-0" /> : <EyeOff className="w-3.5 h-3.5 shrink-0" />}
                    <span>{isBusy ? (isAr ? 'جارٍ...' : '...') : secDisplayName}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <fieldset disabled={!canEdit} className="space-y-4 min-w-0">
          {sections.map((sec, idx) => {
            const isGridSection = ['categories', 'new_arrivals', 'keychains_collection', 'best_sellers', 'featured_products'].includes(
              sec.section_key
            );
            const whyItems: FeatureCardItem[] = Array.isArray(sec.content.items)
              ? (sec.content.items as FeatureCardItem[])
              : [];
            const secLabelKey = SECTION_LABEL_KEYS[sec.section_key];
            const secDisplayName = secLabelKey ? t(secLabelKey) : sec.section_key.replace(/_/g, ' ');
            const enReady = hasEnglishTranslation('section', sec);
            const isVis = Boolean(sec.is_visible);
            const isBodyExpanded = isVis || Boolean(expandedHiddenKeys[sec.section_key]);
            const isTogglingThis = togglingKey === sec.section_key || togglingKey === '__all__';

            return (
              <div
                key={sec.section_key}
                className={`p-4 sm:p-5 rounded-xl border space-y-4 transition-colors ${
                  isVis
                    ? 'bg-white dark:bg-zinc-900 border-zinc-200 dark:border-zinc-800'
                    : 'bg-zinc-50/90 dark:bg-zinc-900/60 border-amber-300/80 dark:border-amber-700/60'
                }`}
              >
                <div
                  className={`flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 ${
                    isBodyExpanded ? 'pb-3 border-b border-zinc-100 dark:border-zinc-800' : ''
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 flex-wrap">
                    <span className="font-mono text-xs text-zinc-400">#{idx + 1}</span>
                    <span
                      className={`font-display font-bold text-sm truncate ${
                        isVis ? 'text-zinc-950 dark:text-white' : 'text-zinc-500 dark:text-zinc-400'
                      }`}
                    >
                      {secDisplayName}
                    </span>
                    {!isVis && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                        <EyeOff className="w-3 h-3" />
                        <span>{isAr ? 'مخفي من المتجر' : 'Hidden from storefront'}</span>
                      </span>
                    )}
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold ${
                        enReady
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-amber-50 text-amber-700 border border-amber-200'
                      }`}
                    >
                      {enReady ? t('admin.translationReady') : t('admin.translationMissing')}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {!isVis && (
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedHiddenKeys((prev) => ({
                            ...prev,
                            [sec.section_key]: !prev[sec.section_key],
                          }))
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 text-xs font-medium min-h-[36px] cursor-pointer hover:bg-white"
                      >
                        {isBodyExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                        <span>{isAr ? 'المحتوى' : 'Content'}</span>
                      </button>
                    )}
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => moveSection(idx, -1)}
                          disabled={idx === 0}
                          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 disabled:opacity-30 cursor-pointer"
                          title={t('admin.homepage.moveUp')}
                          aria-label={t('admin.homepage.moveUp')}
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSection(idx, 1)}
                          disabled={idx === sections.length - 1}
                          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 disabled:opacity-30 cursor-pointer"
                          title={t('admin.homepage.moveDown')}
                          aria-label={t('admin.homepage.moveDown')}
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={!canEdit || Boolean(togglingKey) || saving}
                      onClick={() => canEdit && handleToggleSectionVisibility(idx)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[36px] transition-colors disabled:opacity-60 ${
                        canEdit ? 'cursor-pointer' : 'cursor-default opacity-85'
                      } ${
                        isVis
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800 hover:bg-amber-50 hover:text-amber-800 hover:border-amber-200'
                          : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                      }`}
                      title={
                        isVis
                          ? isAr
                            ? 'إخفاء هذا القسم من الصفحة الرئيسية'
                            : 'Hide this section from homepage'
                          : isAr
                          ? 'إظهار هذا القسم في الصفحة الرئيسية'
                          : 'Show this section on homepage'
                      }
                    >
                      {isVis ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>
                        {isTogglingThis
                          ? isAr
                            ? 'جارٍ...'
                            : '...'
                          : isVis
                          ? t('admin.homepage.visible')
                          : isAr
                          ? 'إظهار القسم'
                          : 'Show Section'}
                      </span>
                    </button>
                  </div>
                </div>

                {isBodyExpanded && (
                <>

                <div className="grid sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      {t('admin.homepage.sectionTitleLabel')}
                    </label>
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) => updateSection(idx, { title: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      {t('admin.homepage.sectionTitleEnLabel')}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={sec.title_en || ''}
                      onChange={(e) => updateSection(idx, { title_en: e.target.value })}
                      placeholder="English section title (optional)"
                      className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      {t('admin.homepage.subtitleLabel')}
                    </label>
                    <input
                      type="text"
                      value={sec.subtitle}
                      onChange={(e) => updateSection(idx, { subtitle: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      {t('admin.homepage.subtitleEnLabel')}
                    </label>
                    <input
                      type="text"
                      dir="ltr"
                      value={sec.subtitle_en || ''}
                      onChange={(e) => updateSection(idx, { subtitle_en: e.target.value })}
                      placeholder="English subtitle (optional)"
                      className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                    />
                  </div>
                </div>

                {sec.section_key === 'hero' && (
                  <div className="grid sm:grid-cols-2 gap-4 text-xs pt-2">
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        {t('admin.homepage.bannerImageLabel')}
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          dir="ltr"
                          value={String(sec.content.imageUrl || '')}
                          onChange={(e) => updateContent(idx, 'imageUrl', e.target.value)}
                          placeholder={t('admin.homepage.bannerPlaceholder')}
                          className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                        />
                        {canEdit && (
                          <label className="px-3 h-9 rounded-lg border border-zinc-300 dark:border-zinc-700 flex items-center justify-center gap-1 font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer shrink-0">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{t('common.upload')}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => handleImageUpload(idx, 'imageUrl', e)}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        {t('admin.homepage.kickerLabel')}
                      </label>
                      <input
                        type="text"
                        value={String(sec.content.kicker || '')}
                        onChange={(e) => updateContent(idx, 'kicker', e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        {t('admin.homepage.primaryCtaLabel')} &amp; {t('admin.homepage.primaryCtaLink')}
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={String(sec.content.primaryCtaLabel || '')}
                          onChange={(e) => updateContent(idx, 'primaryCtaLabel', e.target.value)}
                          placeholder={t('admin.homepage.labelPlaceholder')}
                          className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                        />
                        <input
                          type="text"
                          dir="ltr"
                          value={String(sec.content.primaryCtaLink || '')}
                          onChange={(e) => updateContent(idx, 'primaryCtaLink', e.target.value)}
                          placeholder="/shop"
                          className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        {t('admin.homepage.secondaryCtaLabel')} &amp; {t('admin.homepage.secondaryCtaLink')}
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={String(sec.content.secondaryCtaLabel || '')}
                          onChange={(e) => updateContent(idx, 'secondaryCtaLabel', e.target.value)}
                          placeholder={t('admin.homepage.labelPlaceholder')}
                          className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                        />
                        <input
                          type="text"
                          dir="ltr"
                          value={String(sec.content.secondaryCtaLink || '')}
                          onChange={(e) => updateContent(idx, 'secondaryCtaLink', e.target.value)}
                          placeholder="/track-order"
                          className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {isGridSection && (
                  <div className="pt-2 text-xs">
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      {t('admin.homepage.maxItemsLabel')}
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={Number(sec.content.maxItems || 4)}
                      onChange={(e) =>
                        updateContent(idx, 'maxItems', Math.max(1, Math.min(20, Number(e.target.value) || 4)))
                      }
                      className="w-32 h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 tabular-nums text-zinc-950 dark:text-white"
                    />
                  </div>
                )}

                {sec.section_key === 'promo_banner' && (
                  <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4 text-xs pt-2">
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        {t('admin.homepage.bannerImageLabel')}
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          dir="ltr"
                          value={String(sec.content.imageUrl || '')}
                          onChange={(e) => updateContent(idx, 'imageUrl', e.target.value)}
                          className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                        />
                        {canEdit && (
                          <label className="px-3 h-9 rounded-lg border border-zinc-300 dark:border-zinc-700 flex items-center justify-center gap-1 font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer shrink-0">
                            <Upload className="w-3.5 h-3.5" />
                            <span>{t('common.upload')}</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => handleImageUpload(idx, 'imageUrl', e)}
                            />
                          </label>
                        )}
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        {t('admin.homepage.badgeLabel')}
                      </label>
                      <input
                        type="text"
                        value={String(sec.content.badgeText || '')}
                        onChange={(e) => updateContent(idx, 'badgeText', e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        {t('admin.homepage.promoCodeLabel')}
                      </label>
                      <input
                        type="text"
                        dir="ltr"
                        value={String(sec.content.promoCode || 'PLAY10')}
                        onChange={(e) => updateContent(idx, 'promoCode', e.target.value.toUpperCase())}
                        placeholder="PLAY10"
                        className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono uppercase text-zinc-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        {t('admin.homepage.ctaLabel')} &amp; {t('admin.homepage.ctaLink')}
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={String(sec.content.ctaLabel || '')}
                          onChange={(e) => updateContent(idx, 'ctaLabel', e.target.value)}
                          placeholder={t('admin.homepage.labelPlaceholder')}
                          className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                        />
                        <input
                          type="text"
                          dir="ltr"
                          value={String(sec.content.ctaLink || '')}
                          onChange={(e) => updateContent(idx, 'ctaLink', e.target.value)}
                          placeholder="/shop"
                          className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                        />
                      </div>
                    </div>
                  </div>
                )}

                {sec.section_key === 'why_13playx' && (
                  <div className="space-y-3 pt-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300">
                        {t('admin.homepage.featureCardsTitle')}
                      </span>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            updateContent(idx, 'items', [...whyItems, { title: '', description: '' }])
                          }
                          className="inline-flex items-center gap-1 font-semibold text-zinc-950 dark:text-white underline cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>{t('admin.homepage.addCardBtn')}</span>
                        </button>
                      )}
                    </div>
                    <div className="grid sm:grid-cols-2 gap-3">
                      {whyItems.map((item, cIdx) => (
                        <div
                          key={cIdx}
                          className="p-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-950 space-y-2"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={item.title}
                              onChange={(e) => {
                                const next = whyItems.map((it, i) =>
                                  i === cIdx ? { ...it, title: e.target.value } : it
                                );
                                updateContent(idx, 'items', next);
                              }}
                              placeholder={t('admin.homepage.cardTitlePlaceholder')}
                              className="flex-1 h-8 px-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-950 dark:text-white font-semibold"
                            />
                            {canEdit && (
                              <button
                                type="button"
                                onClick={() =>
                                  updateContent(
                                    idx,
                                    'items',
                                    whyItems.filter((_, i) => i !== cIdx)
                                  )
                                }
                                aria-label={t('common.delete')}
                                className="p-1 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <input
                            type="text"
                            value={item.description}
                            onChange={(e) => {
                              const next = whyItems.map((it, i) =>
                                i === cIdx ? { ...it, description: e.target.value } : it
                              );
                              updateContent(idx, 'items', next);
                            }}
                            placeholder={t('admin.homepage.cardDescPlaceholder')}
                            className="w-full h-8 px-2.5 rounded border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-900 text-zinc-700 dark:text-zinc-300"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {sec.section_key === 'newsletter' && (
                  <div className="grid sm:grid-cols-2 gap-4 text-xs pt-2">
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        {t('admin.homepage.newsletterPlaceholderLabel')}
                      </label>
                      <input
                        type="text"
                        value={String(sec.content.placeholder || '')}
                        onChange={(e) => updateContent(idx, 'placeholder', e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        {t('admin.homepage.newsletterBtnLabel')}
                      </label>
                      <input
                        type="text"
                        value={String(sec.content.buttonLabel || '')}
                        onChange={(e) => updateContent(idx, 'buttonLabel', e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                      />
                    </div>
                  </div>
                )}
                </>
                )}
              </div>
            );
          })}
          </fieldset>
        </>
      )}
    </div>
  );
}
