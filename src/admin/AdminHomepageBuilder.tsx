import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, EyeOff, Plus, Save, Trash2, Upload } from 'lucide-react';
import { useAdminApi, useAdminPermissions } from './adminApi';
import { useStore } from '../context/StoreContext';
import type { HomepageSection } from '../types';

interface FeatureCardItem {
  title: string;
  description: string;
}

export function AdminHomepageBuilder() {
  const { adminFetch } = useAdminApi();
  const { can } = useAdminPermissions();
  const canEdit = can('homepage.edit');
  const { showToast, refreshStore } = useStore();
  const [sections, setSections] = useState<HomepageSection[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const data = await adminFetch<HomepageSection[]>('/api/admin/homepage');
      setSections(data);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load homepage sections.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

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
      showToast('Banner image uploaded.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Image upload failed.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveAll = async () => {
    if (saving || uploading || loading) return;
    setSaving(true);
    try {
      const updated = await adminFetch<HomepageSection[]>('/api/admin/homepage', {
        method: 'PUT',
        body: JSON.stringify({ sections }),
      });
      setSections(updated);
      await refreshStore(true);
      showToast('Homepage layout published to live store.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white">Homepage Builder</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Reorder sections, toggle visibility, and edit Hero, Grids, Banner, Features, and Newsletter.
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
            <span>{uploading ? 'Uploading image...' : saving ? 'Publishing...' : 'Save & Publish Homepage'}</span>
          </button>
        ) : (
          <span className="inline-flex items-center px-3 py-2 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-xs font-medium text-zinc-500">
            View-only access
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
        <fieldset disabled={!canEdit} className="space-y-4 min-w-0">
          {sections.map((sec, idx) => {
            const isGridSection = ['categories', 'new_arrivals', 'keychains_collection', 'best_sellers', 'featured_products'].includes(
              sec.section_key
            );
            const whyItems: FeatureCardItem[] = Array.isArray(sec.content.items)
              ? (sec.content.items as FeatureCardItem[])
              : [];

            return (
              <div
                key={sec.section_key}
                className="p-4 sm:p-5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-4 pb-3 border-b border-zinc-100 dark:border-zinc-800">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="font-mono text-xs text-zinc-400">#{idx + 1}</span>
                    <span className="font-display font-bold text-sm text-zinc-950 dark:text-white capitalize truncate">
                      {sec.section_key.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => moveSection(idx, -1)}
                          disabled={idx === 0}
                          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 disabled:opacity-30 cursor-pointer"
                          title="Move Up"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveSection(idx, 1)}
                          disabled={idx === sections.length - 1}
                          className="inline-flex items-center justify-center min-w-[36px] min-h-[36px] p-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-600 dark:text-zinc-300 disabled:opacity-30 cursor-pointer"
                          title="Move Down"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => canEdit && updateSection(idx, { is_visible: sec.is_visible ? 0 : 1 })}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold min-h-[36px] ${
                        canEdit ? 'cursor-pointer' : 'cursor-default opacity-85'
                      } ${
                        sec.is_visible
                          ? 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
                          : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500'
                      }`}
                    >
                      {sec.is_visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{sec.is_visible ? 'Visible' : 'Hidden'}</span>
                    </button>
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-4 text-xs">
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Section Title</label>
                    <input
                      type="text"
                      value={sec.title}
                      onChange={(e) => updateSection(idx, { title: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                      Subtitle / Description
                    </label>
                    <input
                      type="text"
                      value={sec.subtitle}
                      onChange={(e) => updateSection(idx, { subtitle: e.target.value })}
                      className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                    />
                  </div>
                </div>

                {sec.section_key === 'hero' && (
                  <div className="grid sm:grid-cols-2 gap-4 text-xs pt-2">
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        Legacy / Optional Hero Image URL
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={String(sec.content.imageUrl || '')}
                          onChange={(e) => updateContent(idx, 'imageUrl', e.target.value)}
                          className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                        />
                        {canEdit && (
                          <label className="px-3 h-9 rounded-lg border border-zinc-300 dark:border-zinc-700 flex items-center justify-center gap-1 font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer shrink-0">
                            <Upload className="w-3.5 h-3.5" />
                            <span>Upload</span>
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
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Kicker Text</label>
                      <input
                        type="text"
                        value={String(sec.content.kicker || '')}
                        onChange={(e) => updateContent(idx, 'kicker', e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        Primary Button Label & Link
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={String(sec.content.primaryCtaLabel || '')}
                          onChange={(e) => updateContent(idx, 'primaryCtaLabel', e.target.value)}
                          placeholder="Label"
                          className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                        />
                        <input
                          type="text"
                          value={String(sec.content.primaryCtaLink || '')}
                          onChange={(e) => updateContent(idx, 'primaryCtaLink', e.target.value)}
                          placeholder="/shop"
                          className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        Secondary Button Label & Link
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={String(sec.content.secondaryCtaLabel || '')}
                          onChange={(e) => updateContent(idx, 'secondaryCtaLabel', e.target.value)}
                          placeholder="Label"
                          className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                        />
                        <input
                          type="text"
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
                      Max Items Shown on Homepage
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
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Banner Image URL</label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          type="text"
                          value={String(sec.content.imageUrl || '')}
                          onChange={(e) => updateContent(idx, 'imageUrl', e.target.value)}
                          className="flex-1 min-w-0 h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono text-zinc-950 dark:text-white"
                        />
                        {canEdit && (
                          <label className="px-3 h-9 rounded-lg border border-zinc-300 dark:border-zinc-700 flex items-center justify-center gap-1 font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer shrink-0">
                            <Upload className="w-3.5 h-3.5" />
                            <span>Upload</span>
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
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Badge Kicker Text</label>
                      <input
                        type="text"
                        value={String(sec.content.badgeText || '')}
                        onChange={(e) => updateContent(idx, 'badgeText', e.target.value)}
                        className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Promo Code</label>
                      <input
                        type="text"
                        value={String(sec.content.promoCode || 'PLAY10')}
                        onChange={(e) => updateContent(idx, 'promoCode', e.target.value.toUpperCase())}
                        placeholder="PLAY10"
                        className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 font-mono uppercase text-zinc-950 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                        CTA Label & Link
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          value={String(sec.content.ctaLabel || '')}
                          onChange={(e) => updateContent(idx, 'ctaLabel', e.target.value)}
                          placeholder="Label"
                          className="w-full h-9 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
                        />
                        <input
                          type="text"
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
                      <span className="font-semibold text-zinc-700 dark:text-zinc-300">Feature Highlight Cards</span>
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            updateContent(idx, 'items', [...whyItems, { title: '', description: '' }])
                          }
                          className="inline-flex items-center gap-1 font-semibold text-zinc-950 dark:text-white underline cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Add Card</span>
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
                              placeholder="Card title"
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
                            placeholder="Card description"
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
                        Email Input Placeholder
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
                        Subscribe Button Label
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
              </div>
            );
          })}
        </fieldset>
      )}
    </div>
  );
}
