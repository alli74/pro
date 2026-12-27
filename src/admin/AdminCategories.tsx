import React, { useEffect, useState } from 'react';
import { Edit2, Plus, Trash2, Upload, X } from 'lucide-react';
import { useAdminApi, useAdminPermissions } from './adminApi';
import { useStore } from '../context/StoreContext';
import { ResilientImage } from '../components/ResilientImage';
import { stripInvisibleUrlChars } from '../utils/urlSafety';
import type { Category } from '../types';

export function AdminCategories() {
  const { adminFetch } = useAdminApi();
  const { can, canAny } = useAdminPermissions();
  const canCreate = can('categories.create');
  const canEdit = can('categories.edit');
  const canDelete = can('categories.delete');
  const canUpload = canAny(['products.media_upload', 'categories.create', 'categories.edit']);
  const { showToast, refreshStore } = useStore();
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<Category> | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const rows = await adminFetch<Category[]>('/api/admin/categories');
      setCategories(rows);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load categories.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !editing) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await adminFetch<{ url: string }>('/api/admin/upload', { method: 'POST', body: fd });
      setEditing((prev) => (prev ? { ...prev, image_url: res.url } : prev));
      showToast('Category image uploaded.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Image upload failed.', 'error');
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
      showToast('Category name is required.', 'error');
      return;
    }
    const payload = {
      ...editing,
      name: cleanName,
      slug: String(editing.slug || '').trim(),
      description: String(editing.description || '').trim(),
      image_url: stripInvisibleUrlChars(editing.image_url),
    };
    setSaving(true);
    try {
      if (editing.id) {
        await adminFetch(`/api/admin/categories/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast('Category updated.');
      } else {
        await adminFetch('/api/admin/categories', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('Category created.');
      }
      setEditing(null);
      await load();
      await refreshStore(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget || saving) return;
    setSaving(true);
    try {
      await adminFetch(`/api/admin/categories/${deleteTarget.id}`, { method: 'DELETE' });
      showToast(`Category "${deleteTarget.name}" deleted.`);
      setDeleteTarget(null);
      await load();
      await refreshStore(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white">Categories</h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Organize collections displayed on the homepage and shop filter.
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() =>
              setEditing({
                name: '',
                slug: '',
                description: '',
                image_url: '',
                sort_order: categories.length + 1,
                is_visible: 1,
              })
            }
            className="w-full sm:w-auto justify-center inline-flex items-center gap-2 px-4 py-2.5 rounded-lg font-display font-bold text-xs text-white cursor-pointer min-h-[44px]"
            style={{ backgroundColor: 'var(--brand-accent)' }}
          >
            <Plus className="w-4 h-4" />
            <span>Add Category</span>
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
          <p className="text-xs text-zinc-500">No categories yet.</p>
          {canCreate && (
            <button
              type="button"
              onClick={() =>
                setEditing({ name: '', slug: '', description: '', image_url: '', sort_order: 1, is_visible: 1 })
              }
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg font-display font-bold text-xs text-white cursor-pointer"
              style={{ backgroundColor: 'var(--brand-accent)' }}
            >
              <Plus className="w-4 h-4" />
              <span>Add First Category</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4 sm:gap-5">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col"
            >
              <div className="aspect-[16/9] bg-zinc-100 dark:bg-zinc-800 overflow-hidden">
                <ResilientImage src={cat.image_url} alt={cat.name} className="w-full h-full object-cover" />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-base text-zinc-950 dark:text-white">{cat.name}</h3>
                    <span className="text-xs text-zinc-500 tabular-nums">
                      Order #{cat.sort_order} / {cat.is_visible ? 'Visible' : 'Hidden'}
                    </span>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2">{cat.description}</p>
                </div>
                <div className="flex items-center justify-between pt-2 border-t border-zinc-100 dark:border-zinc-800 text-xs">
                  <span className="text-zinc-500 tabular-nums">{cat.product_count || 0} products</span>
                  <div className="flex items-center gap-2">
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => setEditing({ ...cat })}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 hover:bg-zinc-50 dark:hover:bg-zinc-800 cursor-pointer min-h-[36px]"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(cat)}
                        className="inline-flex items-center justify-center p-2 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer min-w-[36px] min-h-[36px]"
                        aria-label={`Delete ${cat.name}`}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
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
                {editing.id ? 'Edit Category' : 'New Category'}
              </h2>
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="w-10 h-10 rounded-lg border border-zinc-200 flex items-center justify-center text-zinc-500 cursor-pointer shrink-0"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Name *</label>
              <input
                type="text"
                required
                value={editing.name || ''}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">URL Slug</label>
              <input
                type="text"
                value={editing.slug || ''}
                onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                placeholder="Auto-generated if blank"
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono text-zinc-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Description</label>
              <textarea
                rows={2}
                value={editing.description || ''}
                onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                className="w-full p-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm text-zinc-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Category Image</label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  value={editing.image_url || ''}
                  onChange={(e) => setEditing({ ...editing, image_url: e.target.value })}
                  placeholder="/uploads/..."
                  className="flex-1 min-w-0 h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-xs font-mono text-zinc-950 dark:text-white"
                />
                {canUpload && (
                  <label className="px-3.5 h-10 rounded-lg border border-zinc-300 dark:border-zinc-700 flex items-center justify-center gap-1.5 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer shrink-0">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploading ? 'Uploading...' : 'Upload'}</span>
                    <input type="file" accept="image/*" className="hidden" onChange={handleImageUpload} />
                  </label>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Sort Order</label>
                <input
                  type="number"
                  value={editing.sort_order ?? 0}
                  onChange={(e) => setEditing({ ...editing, sort_order: Number(e.target.value) })}
                  className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-sm tabular-nums text-zinc-950 dark:text-white"
                />
              </div>
              <label className="flex items-center gap-2 text-xs text-zinc-700 dark:text-zinc-300 pt-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={editing.is_visible !== 0}
                  onChange={(e) => setEditing({ ...editing, is_visible: e.target.checked ? 1 : 0 })}
                />
                <span>Visible on Store</span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="flex-1 sm:flex-none px-4 min-h-[44px] sm:min-h-[40px] rounded-lg border border-zinc-300 text-xs font-semibold text-zinc-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || uploading}
                className="flex-1 sm:flex-none px-5 min-h-[44px] sm:min-h-[40px] rounded-lg font-display font-bold text-xs text-white cursor-pointer disabled:opacity-50"
                style={{ backgroundColor: 'var(--brand-accent)' }}
              >
                {uploading ? 'Uploading...' : saving ? 'Saving...' : 'Save Category'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && canDelete && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">Delete Category?</h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Delete <strong>{deleteTarget.name}</strong>? Any products in this category will become uncategorized.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={confirmDelete}
                className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {saving ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
