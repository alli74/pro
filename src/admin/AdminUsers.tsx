import React, { useEffect, useMemo, useState } from 'react';
import { Edit2, Plus, Search, Shield, Trash2, X } from 'lucide-react';
import { useAdminApi } from './adminApi';
import { useStore } from '../context/StoreContext';
import type { AdminRole, AdminUser } from '../types';

export function AdminUsers() {
  const { adminFetch } = useAdminApi();
  const { showToast, adminUser, adminToken, setAdminSession } = useStore();
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AdminUser | null>(null);
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | AdminRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all');
  const [editing, setEditing] = useState<{
    id?: number;
    name: string;
    email: string;
    role: AdminRole;
    password: string;
    is_active: number;
  } | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      setUsers(await adminFetch<AdminUser[]>('/api/admin/users'));
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load staff users.', 'error');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      if (editing.id) {
        await adminFetch(`/api/admin/users/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(editing),
        });
        if (adminToken && adminUser && editing.id === adminUser.id) {
          setAdminSession(adminToken, {
            ...adminUser,
            name: editing.name.trim() || adminUser.name,
            role: editing.role,
          });
        }
        showToast('Staff account updated.');
      } else {
        await adminFetch('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify(editing),
        });
        showToast('Staff account created.');
      }
      setEditing(null);
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed', 'error');
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    try {
      await adminFetch(`/api/admin/users/${deleteTarget.id}`, { method: 'DELETE' });
      showToast(`Staff user ${deleteTarget.email} deleted.`);
      setDeleteTarget(null);
      await load();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete user.', 'error');
    }
  };

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter === 'active' && !u.is_active) return false;
      if (statusFilter === 'disabled' && u.is_active) return false;
      if (q && !u.name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [users, search, roleFilter, statusFilter]);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-zinc-950 dark:text-white">
            Users & Role Permissions
          </h1>
          <p className="text-xs text-zinc-500 dark:text-zinc-400">
            Create staff accounts with scoped access: Super Admin, Admin, Order Manager, or Product Manager.
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setEditing({ name: '', email: '', role: 'order_manager', password: '', is_active: 1 })
          }
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg font-display font-bold text-xs text-white cursor-pointer shrink-0"
          style={{ backgroundColor: 'var(--brand-accent)' }}
        >
          <Plus className="w-4 h-4" />
          <span>Add Staff User</span>
        </button>
      </div>

      {/* Search & Filter Bar */}
      <div className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 flex flex-col sm:flex-row sm:items-center gap-2.5 text-xs">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-zinc-400 absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search staff by name or email..."
            className="w-full h-9 ps-9 pe-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-white"
          />
        </div>
        <select
          aria-label="Filter by role"
          value={roleFilter}
          onChange={(e) => setRoleFilter(e.target.value as 'all' | AdminRole)}
          className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-white"
        >
          <option value="all">All Roles</option>
          <option value="super_admin">Super Admin</option>
          <option value="admin">Admin</option>
          <option value="order_manager">Order Manager</option>
          <option value="product_manager">Product Manager</option>
        </select>
        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'disabled')}
          className="h-9 px-3 rounded-lg border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-950 text-zinc-900 dark:text-white"
        >
          <option value="all">All Statuses</option>
          <option value="active">Active</option>
          <option value="disabled">Disabled</option>
        </select>
        <span className="text-[11px] font-mono text-zinc-500 tabular-nums shrink-0 px-1">
          {filteredUsers.length} / {users.length}
        </span>
      </div>

      {/* Mobile Staff Cards */}
      <div className="md:hidden space-y-3">
        {loading ? (
          <div className="p-8 text-center rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
            Loading staff accounts...
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="p-8 text-center rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 text-xs text-zinc-500">
            {users.length === 0
              ? 'No staff user accounts created yet. You are currently signed in with the master passcode.'
              : 'No staff accounts match your current search or filters.'}
          </div>
        ) : (
          filteredUsers.map((u) => (
            <div
              key={u.id}
              className="p-3.5 rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 space-y-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-display font-bold text-sm text-zinc-950 dark:text-white flex items-center gap-1.5">
                    <Shield className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
                    <span className="truncate">{u.name}</span>
                  </p>
                  <p className="font-mono text-[11px] text-zinc-500 truncate mt-0.5">{u.email}</p>
                </div>
                <span className={u.is_active ? 'text-emerald-600 font-semibold shrink-0' : 'text-zinc-400 shrink-0'}>
                  {u.is_active ? 'Active' : 'Disabled'}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-500 pt-2 border-t border-zinc-100 dark:border-zinc-800">
                <span className="capitalize font-semibold text-zinc-800 dark:text-zinc-200">
                  {u.role.replace(/_/g, ' ')}
                </span>
                <span className="font-mono">{u.last_login_at ? u.last_login_at.slice(0, 16) : 'Never logged in'}</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setEditing({
                      id: u.id,
                      name: u.name,
                      email: u.email,
                      role: u.role,
                      password: '',
                      is_active: u.is_active,
                    })
                  }
                  className="flex-1 h-9 rounded-lg border border-zinc-200 dark:border-zinc-700 text-zinc-800 dark:text-zinc-200 font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                {u.id !== adminUser?.id && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(u)}
                    className="h-9 px-3 rounded-lg border border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* Desktop Table */}
      <div className="hidden md:block rounded-xl bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="bg-zinc-50 dark:bg-zinc-950 border-b border-zinc-200 dark:border-zinc-800 text-zinc-500">
              <tr>
                <th className="p-3.5 text-start">Staff Member</th>
                <th className="p-3.5 text-start">Email</th>
                <th className="p-3.5 text-start">Role</th>
                <th className="p-3.5 text-start">Status</th>
                <th className="p-3.5 text-start">Last Login</th>
                <th className="p-3.5 text-end">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {loading ? (
                <tr>
                  <td colSpan={6} className="p-8 text-center text-zinc-500">
                    Loading staff accounts...
                  </td>
                </tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="p-10 text-center text-zinc-500">
                    {users.length === 0
                      ? 'No staff user accounts created yet. You are currently signed in with the master passcode.'
                      : 'No staff accounts match your current search or filters.'}
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="p-3.5 font-semibold text-zinc-950 dark:text-white flex items-center gap-2">
                      <Shield className="w-3.5 h-3.5 text-zinc-400" />
                      <span>{u.name}</span>
                    </td>
                    <td className="p-3.5 font-mono text-zinc-600 dark:text-zinc-300">{u.email}</td>
                    <td className="p-3.5 capitalize font-semibold text-zinc-800 dark:text-zinc-200">
                      {u.role.replace(/_/g, ' ')}
                    </td>
                    <td className="p-3.5">
                      <span className={u.is_active ? 'text-emerald-600 font-semibold' : 'text-zinc-400'}>
                        {u.is_active ? 'Active' : 'Disabled'}
                      </span>
                    </td>
                    <td className="p-3.5 font-mono text-zinc-500">
                      {u.last_login_at ? u.last_login_at.slice(0, 16) : '-'}
                    </td>
                    <td className="p-3.5 text-end">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setEditing({
                              id: u.id,
                              name: u.name,
                              email: u.email,
                              role: u.role,
                              password: '',
                              is_active: u.is_active,
                            })
                          }
                          title="Edit"
                          className="p-1.5 rounded hover:bg-zinc-200 dark:hover:bg-zinc-700 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                        </button>
                        {u.id !== adminUser?.id && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(u)}
                            title="Delete"
                            className="p-1.5 rounded hover:bg-red-100 dark:hover:bg-red-900/40 text-red-600 dark:text-red-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSave}
            className="w-full max-w-md max-h-[92dvh] overflow-y-auto bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-zinc-950 dark:text-white">
                {editing.id ? 'Edit Staff Account' : 'Create Staff Account'}
              </h2>
              <button type="button" onClick={() => setEditing(null)} className="text-zinc-500 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div>
              <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Full Name *</label>
              <input
                type="text"
                required
                value={editing.name}
                onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
              />
            </div>

            <div>
              <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Email *</label>
              <input
                type="email"
                required
                disabled={Boolean(editing.id)}
                value={editing.email}
                onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white disabled:opacity-60"
              />
            </div>

            <div>
              <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">Role</label>
              <select
                value={editing.role}
                onChange={(e) => setEditing({ ...editing, role: e.target.value as AdminRole })}
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
              >
                <option value="super_admin">Super Admin (Full Access)</option>
                <option value="admin">Admin (Store Operations)</option>
                <option value="order_manager">Order Manager (Orders, Customers, Reports)</option>
                <option value="product_manager">Product Manager (Catalog, Inventory, Homepage)</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-zinc-700 dark:text-zinc-300 mb-1">
                {editing.id ? 'Reset Password (optional)' : 'Password (min 6 chars) *'}
              </label>
              <input
                type="password"
                required={!editing.id}
                minLength={editing.id ? 0 : 6}
                value={editing.password}
                onChange={(e) => setEditing({ ...editing, password: e.target.value })}
                className="w-full h-10 px-3 rounded-lg border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 text-zinc-950 dark:text-white"
              />
            </div>

            {editing.id && editing.id !== adminUser?.id && (
              <label className="flex items-center gap-2 text-zinc-700 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(editing.is_active)}
                  onChange={(e) => setEditing({ ...editing, is_active: e.target.checked ? 1 : 0 })}
                />
                <span>Account Active</span>
              </label>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg font-display font-bold text-white cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--brand-accent)' }}
              >
                {saving ? 'Saving...' : 'Save Staff User'}
              </button>
            </div>
          </form>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-zinc-950 dark:text-white">Delete Staff User?</h3>
            <p className="text-xs text-zinc-600 dark:text-zinc-400">
              Permanently remove staff account <strong>{deleteTarget.name}</strong> ({deleteTarget.email})?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-zinc-300 dark:border-zinc-700 text-xs font-semibold text-zinc-700 dark:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
