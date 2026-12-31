import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Edit2,
  FileClock,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useAdminApi, useAdminLiveSync, useAdminPermissions } from './adminApi';
import { useStore } from '../context/StoreContext';
import { translateServerError } from '../i18n';
import {
  ALL_PERMISSION_KEYS,
  BUILTIN_ROLE_PRESETS,
  CRITICAL_PERMISSION_KEYS,
  PERMISSION_CATALOG,
  PERMISSION_CATEGORIES,
  PERMISSION_MAP,
  SENSITIVE_PERMISSION_KEYS,
  diffPermissions,
  getRoleDisplayName,
  resolveBasePermissions,
  resolveEffectivePermissions,
  sanitizePermissionOverrides,
  type BuiltinRolePreset,
  type PermissionActionType,
  type PermissionCategoryId,
} from '../lib/rbac';
import type {
  AdminRole,
  AdminUser,
  CustomRoleDefinition,
  PermissionKey,
  PermissionOverrides,
  SecurityAuditLog,
} from '../types';

type ActiveTab = 'team' | 'roles' | 'audit';
type MatrixFilter = 'all' | 'enabled' | 'sensitive' | 'modified';

interface RoleWithCount extends CustomRoleDefinition {
  users_count?: number;
}

interface PresetWithCount extends BuiltinRolePreset {
  users_count?: number;
}

interface UserDraft {
  id?: number;
  name: string;
  email: string;
  role: AdminRole;
  custom_role_id: string | null;
  permission_overrides: PermissionOverrides;
  password: string;
  is_active: number;
  initialEffective: PermissionKey[];
}

interface CustomRoleDraft {
  id?: string;
  name: string;
  name_ar: string;
  description: string;
  description_ar: string;
  permissions: PermissionKey[];
  initialPermissions: PermissionKey[];
}

interface SensitiveConfirmState {
  title: string;
  subtitle: string;
  newlyGranted: PermissionKey[];
  willRevokeSessions: boolean;
  onConfirm: () => Promise<void>;
}

const ACTION_LABELS: Record<PermissionActionType, { en: string; ar: string }> = {
  view: { en: 'View', ar: 'عرض' },
  create: { en: 'Create', ar: 'إنشاء' },
  edit: { en: 'Edit', ar: 'تعديل' },
  delete: { en: 'Delete', ar: 'حذف' },
  approve: { en: 'Approve', ar: 'اعتماد' },
  export: { en: 'Export', ar: 'تصدير' },
  manage: { en: 'Manage', ar: 'إدارة' },
  field: { en: 'Field', ar: 'بيان حساس' },
};

const AUDIT_ACTION_LABELS: Record<string, { en: string; ar: string }> = {
  staff_created: { en: 'Staff Created', ar: 'إنشاء موظف' },
  staff_updated: { en: 'Staff Updated', ar: 'تحديث موظف' },
  staff_deleted: { en: 'Staff Deleted', ar: 'حذف موظف' },
  role_changed: { en: 'Role Changed', ar: 'تغيير الدور' },
  permission_changed: { en: 'Permissions Changed', ar: 'تعديل الصلاحيات' },
  sensitive_access_granted: { en: 'Sensitive Access Granted', ar: 'منح صلاحية حساسة' },
  role_created: { en: 'Custom Role Created', ar: 'إنشاء دور مخصص' },
  role_updated: { en: 'Custom Role Updated', ar: 'تحديث دور مخصص' },
  role_deleted: { en: 'Custom Role Deleted', ar: 'حذف دور مخصص' },
  access_denied: { en: 'Access Denied', ar: 'رفض وصول' },
  admin_login: { en: 'Admin Sign-In', ar: 'تسجيل دخول' },
};

// =========================================================================
// REUSABLE GRANULAR PERMISSION MATRIX EDITOR
// =========================================================================
interface PermissionMatrixEditorProps {
  isAr: boolean;
  effectivePermissions: PermissionKey[];
  basePermissions?: PermissionKey[];
  readOnly?: boolean;
  isWildcardSuperAdmin?: boolean;
  callerPermissions: PermissionKey[];
  callerIsSuperAdmin: boolean;
  onTogglePermission: (key: PermissionKey) => void;
  onToggleCategory: (categoryId: PermissionCategoryId, enableAll: boolean) => void;
  onResetOverrides?: () => void;
  showOverrideBadges?: boolean;
}

function PermissionMatrixEditor({
  isAr,
  effectivePermissions,
  basePermissions,
  readOnly = false,
  isWildcardSuperAdmin = false,
  callerPermissions,
  callerIsSuperAdmin,
  onTogglePermission,
  onToggleCategory,
  onResetOverrides,
  showOverrideBadges = false,
}: PermissionMatrixEditorProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<MatrixFilter>('all');
  const [expanded, setExpanded] = useState<Record<string, boolean>>(() => {
    const init: Record<string, boolean> = {};
    for (const c of PERMISSION_CATEGORIES) {
      init[c.id] = c.id === 'finance' || c.id === 'orders' || c.id === 'products';
    }
    return init;
  });

  const effectiveSet = useMemo(() => new Set<PermissionKey>(effectivePermissions), [effectivePermissions]);
  const baseSet = useMemo(() => new Set<PermissionKey>(basePermissions || []), [basePermissions]);
  const callerSet = useMemo(() => new Set<PermissionKey>(callerPermissions), [callerPermissions]);

  const visiblePermissionKeys = useMemo(
    () => PERMISSION_CATALOG.filter((p) => p.category !== 'accounting').map((p) => p.key),
    []
  );
  const visiblePermissionSet = useMemo(() => new Set<PermissionKey>(visiblePermissionKeys), [visiblePermissionKeys]);
  const visibleEffectivePermissions = useMemo(
    () => effectivePermissions.filter((k) => visiblePermissionSet.has(k)),
    [effectivePermissions, visiblePermissionSet]
  );

  const overrideCounts = useMemo(() => {
    if (!showOverrideBadges || isWildcardSuperAdmin) return { added: 0, revoked: 0 };
    let added = 0;
    let revoked = 0;
    for (const k of visiblePermissionKeys) {
      const inBase = baseSet.has(k);
      const inEff = effectiveSet.has(k);
      if (inEff && !inBase) added++;
      if (!inEff && inBase) revoked++;
    }
    return { added, revoked };
  }, [showOverrideBadges, isWildcardSuperAdmin, visiblePermissionKeys, baseSet, effectiveSet]);

  const sensitiveCount = useMemo(
    () => visibleEffectivePermissions.filter((k) => SENSITIVE_PERMISSION_KEYS.has(k)).length,
    [visibleEffectivePermissions]
  );
  const criticalCount = useMemo(
    () => visibleEffectivePermissions.filter((k) => CRITICAL_PERMISSION_KEYS.has(k)).length,
    [visibleEffectivePermissions]
  );

  const groupedCategories = useMemo(() => {
    const q = search.trim().toLowerCase();
    return PERMISSION_CATEGORIES.filter((cat) => cat.id !== 'accounting').map((cat) => {
      const catPerms = PERMISSION_CATALOG.filter((p) => p.category === cat.id);
      const enabledInCat = catPerms.filter((p) => effectiveSet.has(p.key)).length;
      const filteredPerms = catPerms.filter((p) => {
        if (filter === 'enabled' && !effectiveSet.has(p.key)) return false;
        if (filter === 'sensitive' && p.sensitivity === 'standard') return false;
        if (filter === 'modified') {
          const inBase = baseSet.has(p.key);
          const inEff = effectiveSet.has(p.key);
          if (inBase === inEff) return false;
        }
        if (q) {
          const haystack = `${p.key} ${p.label} ${p.label_ar} ${p.description} ${p.description_ar} ${cat.label} ${cat.label_ar}`.toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      });
      return {
        category: cat,
        allPerms: catPerms,
        filteredPerms,
        enabledInCat,
      };
    }).filter((g) => g.filteredPerms.length > 0);
  }, [search, filter, effectiveSet, baseSet]);

  const expandAll = () => {
    const next: Record<string, boolean> = {};
    for (const c of PERMISSION_CATEGORIES) next[c.id] = true;
    setExpanded(next);
  };

  const collapseAll = () => {
    const next: Record<string, boolean> = {};
    for (const c of PERMISSION_CATEGORIES) next[c.id] = false;
    setExpanded(next);
  };

  return (
    <div className="space-y-3">
      {/* Live Permission Summary Strip */}
      <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 font-semibold text-[#111111]">
            <KeyRound className="w-3.5 h-3.5 text-neutral-500" />
            <span className="tabular-nums">
              {visibleEffectivePermissions.length} / {visiblePermissionKeys.length}
            </span>
            <span className="text-neutral-500 font-normal">
              {isAr ? 'صلاحية مفعلة' : 'permissions active'}
            </span>
          </div>
          {sensitiveCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-amber-300 bg-amber-50 text-amber-800 text-[11px] font-semibold tabular-nums">
              <AlertTriangle className="w-3 h-3" />
              {isAr ? `${sensitiveCount} حساسة` : `${sensitiveCount} Sensitive`}
            </span>
          )}
          {criticalCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-rose-300 bg-rose-50 text-rose-800 text-[11px] font-semibold tabular-nums">
              <ShieldAlert className="w-3 h-3" />
              {isAr ? `${criticalCount} حرجة` : `${criticalCount} Critical`}
            </span>
          )}
          {showOverrideBadges && !isWildcardSuperAdmin && (overrideCounts.added > 0 || overrideCounts.revoked > 0) && (
            <span className="inline-flex items-center gap-1.5 text-[11px] font-mono">
              {overrideCounts.added > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold">
                  +{overrideCounts.added}
                </span>
              )}
              {overrideCounts.revoked > 0 && (
                <span className="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 font-semibold">
                  -{overrideCounts.revoked}
                </span>
              )}
            </span>
          )}
        </div>

        {showOverrideBadges &&
          !readOnly &&
          !isWildcardSuperAdmin &&
          onResetOverrides &&
          (overrideCounts.added > 0 || overrideCounts.revoked > 0) && (
            <button
              type="button"
              onClick={onResetOverrides}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-neutral-300 bg-white text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              <span>{isAr ? 'استعادة افتراضي الدور' : 'Reset to Role Defaults'}</span>
            </button>
          )}
      </div>

      {isWildcardSuperAdmin && (
        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-start gap-2.5">
          <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5 text-amber-700" />
          <p>
            {isAr
              ? 'المدير العام (Super Admin) يمتلك كافة الصلاحيات بشكل دائم بما في ذلك التقارير المالية والبنوك وإدارة الفريق. لتقييد أي صلاحية، اختر دوراً آخر أو أنشئ دوراً مخصصاً.'
              : 'Super Admin always has unrestricted access to all modules, financial statements, bank balances, and team controls. To scope permissions, choose another template or Custom Role.'}
          </p>
        </div>
      )}

      {/* Search & Filter Controls */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-neutral-400 absolute start-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              isAr
                ? 'ابحث في الصلاحيات (مثلاً: الربح، التكلفة، البنك، العملاء، الاسترداد)...'
                : 'Search permissions (e.g. profit, cost, bank, PII, refund, export)...'
            }
            className="w-full h-9 ps-9 pe-3 rounded-lg border border-neutral-200 bg-white text-xs text-[#111111]"
          />
        </div>

        <div className="flex items-center gap-1 bg-neutral-100 p-0.5 rounded-lg border border-neutral-200 text-[11px] font-semibold shrink-0 overflow-x-auto">
          {(
            [
              { id: 'all', en: 'All', ar: 'الكل' },
              { id: 'enabled', en: 'Enabled', ar: 'المفعلة' },
              { id: 'sensitive', en: 'Sensitive', ar: 'الحساسة' },
              ...(showOverrideBadges ? [{ id: 'modified', en: 'Modified', ar: 'المعدلة' }] : []),
            ] as Array<{ id: MatrixFilter; en: string; ar: string }>
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                filter === f.id ? 'bg-white text-[#111111] shadow-xs' : 'text-neutral-600 hover:text-[#111111]'
              }`}
            >
              {isAr ? f.ar : f.en}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={expandAll}
            className="h-9 px-2.5 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-600 hover:bg-neutral-50 cursor-pointer"
          >
            {isAr ? 'توسيع الكل' : 'Expand All'}
          </button>
          <button
            type="button"
            onClick={collapseAll}
            className="h-9 px-2.5 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-600 hover:bg-neutral-50 cursor-pointer"
          >
            {isAr ? 'طي الكل' : 'Collapse'}
          </button>
        </div>
      </div>

      {/* Category Accordions */}
      <div className="space-y-2">
        {groupedCategories.length === 0 ? (
          <div className="p-6 text-center text-xs text-neutral-500 rounded-xl border border-neutral-200 bg-white">
            {isAr ? 'لا توجد صلاحيات مطابقة للبحث الحالي.' : 'No permissions match your current search or filter.'}
          </div>
        ) : (
          groupedCategories.map(({ category, allPerms, filteredPerms, enabledInCat }) => {
            const isOpen = search.trim().length > 0 || filter !== 'all' || Boolean(expanded[category.id]);
            const allEnabled = enabledInCat === allPerms.length;
            const noneEnabled = enabledInCat === 0;
            const canEditMatrix = !readOnly && !isWildcardSuperAdmin;
            const hasSensitiveInCat = allPerms.some((p) => p.sensitivity !== 'standard');

            return (
              <div key={category.id} className="rounded-xl border border-neutral-200 bg-white overflow-hidden">
                <div className="px-3.5 py-2.5 bg-neutral-50/80 border-b border-neutral-100 flex items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => setExpanded((prev) => ({ ...prev, [category.id]: !isOpen }))}
                    className="flex items-center gap-2.5 text-start min-w-0 flex-1 cursor-pointer"
                  >
                    {isOpen ? (
                      <ChevronDown className="w-4 h-4 text-neutral-500 shrink-0" />
                    ) : (
                      <ChevronRight className="w-4 h-4 text-neutral-500 shrink-0 rtl:rotate-180" />
                    )}
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="font-display font-bold text-xs text-[#111111] truncate">
                          {isAr ? category.label_ar : category.label}
                        </span>
                        {hasSensitiveInCat && (
                          <Lock className="w-3 h-3 text-amber-600 shrink-0" />
                        )}
                      </div>
                      <p className="text-[11px] text-neutral-500 truncate mt-0.5">
                        {isAr ? category.description_ar : category.description}
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums border ${
                        enabledInCat > 0
                          ? 'bg-white border-neutral-300 text-[#111111]'
                          : 'bg-neutral-100 border-neutral-200 text-neutral-400'
                      }`}
                    >
                      {enabledInCat} / {allPerms.length}
                    </span>

                    {canEditMatrix && (
                      <div className="hidden sm:flex items-center gap-1">
                        <button
                          type="button"
                          disabled={allEnabled}
                          onClick={() => onToggleCategory(category.id, true)}
                          className="px-2 py-1 rounded-md border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-700 hover:bg-neutral-100 disabled:opacity-40 cursor-pointer"
                        >
                          {isAr ? 'تحديد الكل' : 'Select All'}
                        </button>
                        <button
                          type="button"
                          disabled={noneEnabled}
                          onClick={() => onToggleCategory(category.id, false)}
                          className="px-2 py-1 rounded-md border border-neutral-200 bg-white text-[11px] font-semibold text-neutral-600 hover:bg-neutral-100 disabled:opacity-40 cursor-pointer"
                        >
                          {isAr ? 'إلغاء الكل' : 'Clear'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {isOpen && (
                  <div className="divide-y divide-neutral-100">
                    {filteredPerms.map((perm) => {
                      const isChecked = effectiveSet.has(perm.key);
                      const inBase = baseSet.has(perm.key);
                      const isCustomAdded = showOverrideBadges && !isWildcardSuperAdmin && isChecked && !inBase;
                      const isCustomRevoked = showOverrideBadges && !isWildcardSuperAdmin && !isChecked && inBase;
                      const isLockedByCaller = !callerIsSuperAdmin && !callerSet.has(perm.key);
                      const disabled = !canEditMatrix || isLockedByCaller;

                      return (
                        <label
                          key={perm.key}
                          className={`flex items-start justify-between gap-3 px-4 py-2.5 transition-colors ${
                            disabled ? 'opacity-70 cursor-default' : 'hover:bg-neutral-50 cursor-pointer'
                          } ${isChecked ? 'bg-white' : 'bg-white'}`}
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              disabled={disabled}
                              onChange={() => onTogglePermission(perm.key)}
                              className="mt-0.5 w-4 h-4 rounded border-neutral-300 accent-[#111111] shrink-0 cursor-pointer disabled:cursor-not-allowed"
                            />
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-semibold text-[#111111]">
                                  {isAr ? perm.label_ar : perm.label}
                                </span>
                                <span className="px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 text-[10px] font-medium">
                                  {isAr ? ACTION_LABELS[perm.action].ar : ACTION_LABELS[perm.action].en}
                                </span>
                                {perm.sensitivity === 'critical' && (
                                  <span className="px-1.5 py-0.5 rounded border border-rose-200 bg-rose-50 text-rose-700 text-[10px] font-semibold">
                                    {isAr ? 'حرج' : 'Critical'}
                                  </span>
                                )}
                                {perm.sensitivity === 'sensitive' && (
                                  <span className="px-1.5 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-800 text-[10px] font-semibold">
                                    {isAr ? 'حساس' : 'Sensitive'}
                                  </span>
                                )}
                                {isCustomAdded && (
                                  <span className="px-1.5 py-0.5 rounded border border-emerald-200 bg-emerald-50 text-emerald-700 text-[10px] font-semibold">
                                    {isAr ? 'مضاف يدوياً' : 'Custom Added'}
                                  </span>
                                )}
                                {isCustomRevoked && (
                                  <span className="px-1.5 py-0.5 rounded border border-rose-200 bg-rose-50 text-rose-700 text-[10px] font-semibold">
                                    {isAr ? 'ملغى يدوياً' : 'Custom Revoked'}
                                  </span>
                                )}
                                {showOverrideBadges && !isWildcardSuperAdmin && isChecked && inBase && (
                                  <span className="text-[10px] text-neutral-400">
                                    {isAr ? 'موروث من الدور' : 'Inherited'}
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-neutral-500 mt-0.5 leading-relaxed">
                                {isAr ? perm.description_ar : perm.description}
                              </p>
                            </div>
                          </div>
                          <span className="hidden md:inline font-mono text-[10px] text-neutral-400 shrink-0 mt-0.5">
                            {perm.key}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

// =========================================================================
// MAIN TEAM, ROLES & SECURITY AUDIT WORKSPACE
// =========================================================================
export function AdminUsers() {
  const { adminFetch } = useAdminApi();
  const { can, permissions: callerPermissions, isSuperAdmin } = useAdminPermissions();
  const { showToast, adminUser, refreshAdminSession, lang } = useStore();
  const isAr = lang === 'ar';

  const canManageUsers = can('users.manage');
  const canManageRoles = can('roles.manage');
  const canViewUsers = can('users.view') || canManageUsers;
  const canViewAudit = can('audit_logs.view');

  const [activeTab, setActiveTab] = useState<ActiveTab>(() => {
    if (canViewUsers) return 'team';
    if (canManageRoles) return 'roles';
    return 'audit';
  });

  const [users, setUsers] = useState<AdminUser[]>([]);
  const [presets, setPresets] = useState<PresetWithCount[]>(Object.values(BUILTIN_ROLE_PRESETS));
  const [customRoles, setCustomRoles] = useState<RoleWithCount[]>([]);
  const [auditLogs, setAuditLogs] = useState<SecurityAuditLog[]>([]);

  const [loading, setLoading] = useState(true);
  const [auditLoading, setAuditLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Team tab filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'disabled'>('all');

  // Audit tab filters
  const [auditSearch, setAuditSearch] = useState('');
  const [auditActionFilter, setAuditActionFilter] = useState('all');
  const [auditSeverityFilter, setAuditSeverityFilter] = useState('all');

  // Modals / Drawers
  const [userDraft, setUserDraft] = useState<UserDraft | null>(null);
  const [roleDraft, setRoleDraft] = useState<CustomRoleDraft | null>(null);
  const [inspectPreset, setInspectPreset] = useState<PresetWithCount | null>(null);
  const [deleteUserTarget, setDeleteUserTarget] = useState<AdminUser | null>(null);
  const [deleteRoleTarget, setDeleteRoleTarget] = useState<RoleWithCount | null>(null);
  const [sensitiveConfirm, setSensitiveConfirm] = useState<SensitiveConfirmState | null>(null);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    try {
      const tasks: Promise<void>[] = [];
      if (canViewUsers) {
        tasks.push(
          adminFetch<AdminUser[]>('/api/admin/users').then((data) => {
            setUsers(Array.isArray(data) ? data : []);
          })
        );
      }
      if (canViewUsers || canManageRoles) {
        tasks.push(
          adminFetch<{ presets: PresetWithCount[]; customRoles: RoleWithCount[] }>('/api/admin/roles').then((data) => {
            if (Array.isArray(data.presets)) setPresets(data.presets);
            if (Array.isArray(data.customRoles)) setCustomRoles(data.customRoles);
          })
        );
      }
      await Promise.all(tasks);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load team directory.', 'error');
    } finally {
      setLoading(false);
    }
  }, [adminFetch, canViewUsers, canManageRoles, showToast]);

  useAdminLiveSync(() => {
    if (!saving && !userDraft && !roleDraft) {
      void loadDirectory();
    }
  });

  const loadAuditLogs = useCallback(async () => {
    if (!canViewAudit) return;
    setAuditLoading(true);
    try {
      const qs = new URLSearchParams();
      if (auditActionFilter !== 'all') qs.set('action', auditActionFilter);
      if (auditSeverityFilter !== 'all') qs.set('severity', auditSeverityFilter);
      if (auditSearch.trim()) qs.set('search', auditSearch.trim());
      qs.set('limit', '200');
      const data = await adminFetch<{ logs: SecurityAuditLog[]; total: number }>(
        `/api/admin/audit-logs?${qs.toString()}`
      );
      setAuditLogs(Array.isArray(data.logs) ? data.logs : []);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to load security audit logs.', 'error');
    } finally {
      setAuditLoading(false);
    }
  }, [adminFetch, canViewAudit, auditActionFilter, auditSeverityFilter, auditSearch, showToast]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  useEffect(() => {
    if (activeTab === 'audit' && canViewAudit) {
      void loadAuditLogs();
    }
  }, [activeTab, canViewAudit, loadAuditLogs]);

  // Derived KPI summary
  const summaryStats = useMemo(() => {
    const activeCount = users.filter((u) => Boolean(u.is_active)).length;
    const sensitiveStaffCount = users.filter((u) => {
      const eff = u.effective_permissions || resolveEffectivePermissions(u.role, u.custom_role_id, u.permission_overrides, customRoles);
      return eff.some((k) => CRITICAL_PERMISSION_KEYS.has(k));
    }).length;
    return {
      totalUsers: users.length,
      activeUsers: activeCount,
      customRolesCount: customRoles.length,
      sensitiveStaffCount,
    };
  }, [users, customRoles]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all') {
        if (roleFilter.startsWith('custom:')) {
          if (u.custom_role_id !== roleFilter.slice('custom:'.length)) return false;
        } else if (u.custom_role_id || u.role !== roleFilter) {
          return false;
        }
      }
      if (statusFilter === 'active' && !u.is_active) return false;
      if (statusFilter === 'disabled' && u.is_active) return false;
      if (q && !u.name.toLowerCase().includes(q) && !u.email.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [users, search, roleFilter, statusFilter]);

  // Open Add / Edit User Modal
  const openCreateUser = () => {
    const defaultRole: AdminRole = 'order_manager';
    setUserDraft({
      name: '',
      email: '',
      role: defaultRole,
      custom_role_id: null,
      permission_overrides: { granted: [], revoked: [] },
      password: '',
      is_active: 1,
      initialEffective: [],
    });
  };

  const openEditUser = (u: AdminUser) => {
    const overrides = sanitizePermissionOverrides(u.permission_overrides);
    const effective =
      u.effective_permissions ||
      resolveEffectivePermissions(u.role, u.custom_role_id, overrides, customRoles);
    setUserDraft({
      id: u.id,
      name: u.name,
      email: u.email,
      role: u.role,
      custom_role_id: u.custom_role_id || null,
      permission_overrides: overrides,
      password: '',
      is_active: u.is_active,
      initialEffective: effective,
    });
  };

  // Compute userDraft base & effective permissions
  const userDraftBase = useMemo(() => {
    if (!userDraft) return [];
    return resolveBasePermissions(userDraft.role, userDraft.custom_role_id, customRoles);
  }, [userDraft, customRoles]);

  const userDraftEffective = useMemo(() => {
    if (!userDraft) return [];
    return resolveEffectivePermissions(
      userDraft.role,
      userDraft.custom_role_id,
      userDraft.permission_overrides,
      customRoles
    );
  }, [userDraft, customRoles]);

  const handleUserRoleTemplateChange = (selectorValue: string) => {
    if (!userDraft) return;
    if (selectorValue.startsWith('custom:')) {
      const customId = selectorValue.slice('custom:'.length);
      setUserDraft({
        ...userDraft,
        role: 'custom',
        custom_role_id: customId,
        permission_overrides: { granted: [], revoked: [] },
      });
    } else {
      setUserDraft({
        ...userDraft,
        role: selectorValue as AdminRole,
        custom_role_id: null,
        permission_overrides: { granted: [], revoked: [] },
      });
    }
  };

  const toggleUserPermission = (key: PermissionKey) => {
    if (!userDraft || userDraft.role === 'super_admin') return;
    const baseSet = new Set(userDraftBase);
    const effSet = new Set(userDraftEffective);
    const nextEnabled = !effSet.has(key);

    const granted = new Set(userDraft.permission_overrides.granted);
    const revoked = new Set(userDraft.permission_overrides.revoked);

    if (nextEnabled) {
      revoked.delete(key);
      if (!baseSet.has(key)) granted.add(key);
      else granted.delete(key);
    } else {
      granted.delete(key);
      if (baseSet.has(key)) revoked.add(key);
      else revoked.delete(key);
    }

    setUserDraft({
      ...userDraft,
      permission_overrides: {
        granted: Array.from(granted),
        revoked: Array.from(revoked),
      },
    });
  };

  const toggleUserCategory = (categoryId: PermissionCategoryId, enableAll: boolean) => {
    if (!userDraft || userDraft.role === 'super_admin') return;
    const baseSet = new Set(userDraftBase);
    const callerSet = new Set(callerPermissions);
    const granted = new Set(userDraft.permission_overrides.granted);
    const revoked = new Set(userDraft.permission_overrides.revoked);

    const catKeys = PERMISSION_CATALOG.filter((p) => p.category === categoryId).map((p) => p.key);
    for (const key of catKeys) {
      if (!isSuperAdmin && !callerSet.has(key)) continue;
      if (enableAll) {
        revoked.delete(key);
        if (!baseSet.has(key)) granted.add(key);
        else granted.delete(key);
      } else {
        granted.delete(key);
        if (baseSet.has(key)) revoked.add(key);
        else revoked.delete(key);
      }
    }

    setUserDraft({
      ...userDraft,
      permission_overrides: {
        granted: Array.from(granted),
        revoked: Array.from(revoked),
      },
    });
  };

  const executeSaveUser = async (draft: UserDraft) => {
    if (saving) return;
    setSaving(true);
    try {
      const payload = {
        name: draft.name.trim(),
        email: draft.email.trim(),
        role: draft.role,
        custom_role_id: draft.custom_role_id,
        permission_overrides: draft.permission_overrides,
        password: draft.password,
        is_active: draft.is_active,
      };
      if (draft.id) {
        await adminFetch(`/api/admin/users/${draft.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        if (adminUser && draft.id === adminUser.id) {
          await refreshAdminSession();
        }
        showToast(isAr ? 'تم تحديث الحساب والصلاحيات بنجاح.' : 'Team member and permissions updated.');
      } else {
        await adminFetch('/api/admin/users', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(isAr ? 'تم إنشاء حساب الموظف بالصلاحيات المحددة.' : 'Team member created with scoped permissions.');
      }
      setSensitiveConfirm(null);
      setUserDraft(null);
      await loadDirectory();
      if (canViewAudit) void loadAuditLogs();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userDraft) return;
    if (!userDraft.name.trim()) {
      showToast(isAr ? 'يرجى إدخال الاسم الكامل.' : 'Full name is required.', 'error');
      return;
    }
    const trimmedEmail = userDraft.email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      showToast(isAr ? 'يرجى إدخال بريد إلكتروني صحيح.' : 'Please enter a valid email address.', 'error');
      return;
    }
    if (!userDraft.id && (userDraft.password.length < 8 || userDraft.password.length > 128)) {
      showToast(
        isAr ? 'كلمة المرور يجب أن تكون بين 8 و128 حرفًا.' : 'Password must be between 8 and 128 characters.',
        'error'
      );
      return;
    }
    if (userDraft.id && userDraft.password.length > 0 && (userDraft.password.length < 8 || userDraft.password.length > 128)) {
      showToast(
        isAr ? 'كلمة المرور الجديدة يجب أن تكون بين 8 و128 حرفًا.' : 'New password must be between 8 and 128 characters.',
        'error'
      );
      return;
    }

    const diff = diffPermissions(userDraft.initialEffective, userDraftEffective);
    const newlyGrantedSensitive = diff.sensitiveAdded;

    if (newlyGrantedSensitive.length > 0) {
      setSensitiveConfirm({
        title: isAr ? 'تأكيد منح صلاحيات حساسة' : 'Confirm Sensitive Access Grant',
        subtitle: isAr
          ? `أنت على وشك منح ${userDraft.name || userDraft.email} صلاحيات حساسة أو مالية (${newlyGrantedSensitive.length}). يرجى المراجعة قبل الاعتماد.`
          : `You are granting ${newlyGrantedSensitive.length} sensitive/critical permission(s) to ${userDraft.name || userDraft.email}. Please review before applying.`,
        newlyGranted: newlyGrantedSensitive,
        willRevokeSessions: Boolean(userDraft.id && userDraft.id !== adminUser?.id),
        onConfirm: () => executeSaveUser(userDraft),
      });
      return;
    }

    void executeSaveUser(userDraft);
  };

  const confirmDeleteUser = async () => {
    if (!deleteUserTarget || saving) return;
    setSaving(true);
    try {
      await adminFetch(`/api/admin/users/${deleteUserTarget.id}`, { method: 'DELETE' });
      showToast(
        isAr
          ? `تم حذف الحساب ${deleteUserTarget.email}`
          : `Removed staff member ${deleteUserTarget.email}.`
      );
      setDeleteUserTarget(null);
      await loadDirectory();
      if (canViewAudit) void loadAuditLogs();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to delete user.', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Custom Roles CRUD
  const openCreateRole = (cloneFrom?: { name: string; name_ar: string; description: string; description_ar: string; permissions: PermissionKey[] }) => {
    setRoleDraft({
      name: cloneFrom ? `${cloneFrom.name} (Custom)` : '',
      name_ar: cloneFrom ? `${cloneFrom.name_ar} (مخصص)` : '',
      description: cloneFrom ? cloneFrom.description : '',
      description_ar: cloneFrom ? cloneFrom.description_ar : '',
      permissions: cloneFrom ? [...cloneFrom.permissions] : ['overview.view'],
      initialPermissions: [],
    });
  };

  const openEditRole = (role: RoleWithCount) => {
    setRoleDraft({
      id: role.id,
      name: role.name,
      name_ar: role.name_ar || role.name,
      description: role.description || '',
      description_ar: role.description_ar || '',
      permissions: [...role.permissions],
      initialPermissions: [...role.permissions],
    });
  };

  const toggleRolePermission = (key: PermissionKey) => {
    if (!roleDraft) return;
    const set = new Set(roleDraft.permissions);
    if (set.has(key)) set.delete(key);
    else set.add(key);
    setRoleDraft({
      ...roleDraft,
      permissions: ALL_PERMISSION_KEYS.filter((k) => set.has(k)),
    });
  };

  const toggleRoleCategory = (categoryId: PermissionCategoryId, enableAll: boolean) => {
    if (!roleDraft) return;
    const callerSet = new Set(callerPermissions);
    const set = new Set(roleDraft.permissions);
    const catKeys = PERMISSION_CATALOG.filter((p) => p.category === categoryId).map((p) => p.key);
    for (const key of catKeys) {
      if (!isSuperAdmin && !callerSet.has(key)) continue;
      if (enableAll) set.add(key);
      else set.delete(key);
    }
    setRoleDraft({
      ...roleDraft,
      permissions: ALL_PERMISSION_KEYS.filter((k) => set.has(k)),
    });
  };

  const executeSaveRole = async (draft: CustomRoleDraft) => {
    if (saving) return;
    setSaving(true);
    try {
      const payload = {
        name: draft.name.trim(),
        name_ar: (draft.name_ar || draft.name).trim(),
        description: draft.description.trim(),
        description_ar: (draft.description_ar || draft.description).trim(),
        permissions: draft.permissions,
      };
      if (draft.id) {
        await adminFetch(`/api/admin/roles/${draft.id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        showToast(isAr ? 'تم تحديث قالب الدور المخصص.' : 'Custom role template updated.');
      } else {
        await adminFetch('/api/admin/roles', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast(isAr ? 'تم إنشاء قالب الدور المخصص.' : 'Custom role template created.');
      }
      setSensitiveConfirm(null);
      setRoleDraft(null);
      await loadDirectory();
      if (canViewAudit) void loadAuditLogs();
    } catch (err) {
      showToast(
        translateServerError(err instanceof Error ? err.message : '', lang) ||
          (isAr ? 'تعذر حفظ الدور المخصص.' : 'Failed to save custom role.'),
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitRole = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roleDraft) return;
    if (!roleDraft.name.trim()) {
      showToast(isAr ? 'يرجى إدخال اسم الدور المخصص.' : 'Role name is required.', 'error');
      return;
    }
    const diff = diffPermissions(roleDraft.initialPermissions, roleDraft.permissions);
    if (diff.sensitiveAdded.length > 0) {
      setSensitiveConfirm({
        title: isAr ? 'تأكيد صلاحيات الدور المخصص' : 'Confirm Sensitive Role Permissions',
        subtitle: isAr
          ? `الدور المخصص "${roleDraft.name}" يتضمن ${diff.sensitiveAdded.length} صلاحية حساسة جديدة. سيتم تسجيل هذا التغيير في سجل الأمان.`
          : `Custom role "${roleDraft.name}" adds ${diff.sensitiveAdded.length} sensitive/critical permission(s). Any staff assigned to this role will inherit them.`,
        newlyGranted: diff.sensitiveAdded,
        willRevokeSessions: Boolean(roleDraft.id),
        onConfirm: () => executeSaveRole(roleDraft),
      });
      return;
    }
    void executeSaveRole(roleDraft);
  };

  const confirmDeleteRole = async () => {
    if (!deleteRoleTarget || saving) return;
    setSaving(true);
    try {
      await adminFetch(`/api/admin/roles/${deleteRoleTarget.id}`, { method: 'DELETE' });
      showToast(isAr ? 'تم حذف الدور المخصص.' : `Deleted custom role "${deleteRoleTarget.name}".`);
      setDeleteRoleTarget(null);
      await loadDirectory();
      if (canViewAudit) void loadAuditLogs();
    } catch (err) {
      showToast(
        translateServerError(err instanceof Error ? err.message : '', lang) ||
          (isAr ? 'تعذر حذف الدور المخصص.' : 'Cannot delete custom role.'),
        'error'
      );
    } finally {
      setSaving(false);
    }
  };

  const getUserSensitivityTier = (perms: PermissionKey[]) => {
    if (perms.some((k) => CRITICAL_PERMISSION_KEYS.has(k))) return 'critical';
    if (perms.some((k) => SENSITIVE_PERMISSION_KEYS.has(k))) return 'sensitive';
    return 'standard';
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="admin-page-title font-display font-bold text-[#111111]">
            {isAr ? 'الفريق والأدوار والتحكم بالصلاحيات' : 'Team, Roles & Access Control'}
          </h1>
          <p className="text-xs text-neutral-500 mt-0.5">
            {isAr
              ? 'إدارة صلاحيات الموظفين بدقة على مستوى الصفحات والبطاقات المالية والحقول الحساسة والإجراءات مع سجل أمان محمي.'
              : 'Configure granular module, metric, field-level visibility, and action permissions with custom roles and immutable audit logs.'}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {activeTab === 'roles' && canManageRoles && (
            <button
              type="button"
              onClick={() => openCreateRole()}
              className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-lg font-display font-bold text-xs text-white cursor-pointer"
              style={{ backgroundColor: 'var(--brand-accent)' }}
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'إنشاء دور مخصص' : 'Create Custom Role'}</span>
            </button>
          )}
          {activeTab === 'team' && canManageUsers && (
            <button
              type="button"
              onClick={openCreateUser}
              className="inline-flex items-center justify-center gap-2 px-4 h-10 rounded-lg font-display font-bold text-xs text-white cursor-pointer"
              style={{ backgroundColor: 'var(--brand-accent)' }}
            >
              <Plus className="w-4 h-4" />
              <span>{isAr ? 'إضافة عضو فريق' : 'Add Team Member'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary KPI Strip */}
      {canViewUsers && (
        <div className="grid grid-cols-2 xl:grid-cols-4 gap-3">
          <div className="p-4 rounded-xl bg-white border border-neutral-200">
            <div className="flex items-center justify-between text-neutral-500">
              <span className="text-[11px] font-semibold">{isAr ? 'إجمالي أعضاء الفريق' : 'Team Accounts'}</span>
              <Users className="w-4 h-4" />
            </div>
            <p className="font-display text-2xl font-bold text-[#111111] tabular-nums mt-1.5">
              {summaryStats.totalUsers}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white border border-neutral-200">
            <div className="flex items-center justify-between text-neutral-500">
              <span className="text-[11px] font-semibold">{isAr ? 'الحسابات النشطة' : 'Active Accounts'}</span>
              <UserCheck className="w-4 h-4 text-emerald-600" />
            </div>
            <p className="font-display text-2xl font-bold text-[#111111] tabular-nums mt-1.5">
              {summaryStats.activeUsers}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white border border-neutral-200">
            <div className="flex items-center justify-between text-neutral-500">
              <span className="text-[11px] font-semibold">{isAr ? 'الأدوار المخصصة' : 'Custom Roles'}</span>
              <KeyRound className="w-4 h-4" />
            </div>
            <p className="font-display text-2xl font-bold text-[#111111] tabular-nums mt-1.5">
              {summaryStats.customRolesCount}
            </p>
          </div>
          <div className="p-4 rounded-xl bg-white border border-neutral-200">
            <div className="flex items-center justify-between text-neutral-500">
              <span className="text-[11px] font-semibold">{isAr ? 'وصول مالي/حرج' : 'Critical Access'}</span>
              <ShieldAlert className="w-4 h-4 text-rose-600" />
            </div>
            <p className="font-display text-2xl font-bold text-[#111111] tabular-nums mt-1.5">
              {summaryStats.sensitiveStaffCount}
            </p>
          </div>
        </div>
      )}

      {/* Workspace Tabs */}
      <div className="flex items-center gap-1 border-b border-neutral-200 overflow-x-auto no-scrollbar">
        {canViewUsers && (
          <button
            type="button"
            onClick={() => setActiveTab('team')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'team'
                ? 'border-[#111111] text-[#111111]'
                : 'border-transparent text-neutral-500 hover:text-[#111111]'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            <span>{isAr ? 'أعضاء الفريق' : 'Team Members'}</span>
            <span className="px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 text-[10px] tabular-nums">
              {users.length}
            </span>
          </button>
        )}
        {(canViewUsers || canManageRoles) && (
          <button
            type="button"
            onClick={() => setActiveTab('roles')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'roles'
                ? 'border-[#111111] text-[#111111]'
                : 'border-transparent text-neutral-500 hover:text-[#111111]'
            }`}
          >
            <Shield className="w-3.5 h-3.5" />
            <span>{isAr ? 'الأدوار والقوالب' : 'Roles & Templates'}</span>
            <span className="px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 text-[10px] tabular-nums">
              {presets.length + customRoles.length}
            </span>
          </button>
        )}
        {canViewAudit && (
          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'audit'
                ? 'border-[#111111] text-[#111111]'
                : 'border-transparent text-neutral-500 hover:text-[#111111]'
            }`}
          >
            <FileClock className="w-3.5 h-3.5" />
            <span>{isAr ? 'سجل الأمان والتدقيق' : 'Security Audit Logs'}</span>
          </button>
        )}
      </div>

      {/* ================================================================ */}
      {/* TAB 1: TEAM MEMBERS                                              */}
      {/* ================================================================ */}
      {activeTab === 'team' && canViewUsers && (
        <div className="space-y-4">
          {/* Search & Filter Bar */}
          <div className="p-3.5 rounded-xl bg-white border border-neutral-200 flex flex-col sm:flex-row sm:items-center gap-2.5 text-xs">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={isAr ? 'بحث بالاسم أو البريد الإلكتروني...' : 'Search staff by name or email...'}
                className="w-full h-9 ps-9 pe-3 rounded-lg border border-neutral-200 bg-neutral-50 text-[#111111]"
              />
            </div>
            <select
              aria-label={isAr ? 'تصفية حسب الدور' : 'Filter by role'}
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-neutral-200 bg-neutral-50 text-[#111111]"
            >
              <option value="all">{isAr ? 'جميع الأدوار' : 'All Roles'}</option>
              {customRoles.length > 0 && (
                <optgroup label={isAr ? 'الأدوار المخصصة' : 'Custom Roles'}>
                  {customRoles.map((r) => (
                    <option key={r.id} value={`custom:${r.id}`}>
                      {isAr ? r.name_ar || r.name : r.name}
                    </option>
                  ))}
                </optgroup>
              )}
              <optgroup label={isAr ? 'القوالب الجاهزة' : 'Built-in Presets'}>
                {presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {isAr ? p.name_ar : p.name}
                  </option>
                ))}
              </optgroup>
            </select>
            <select
              aria-label={isAr ? 'تصفية حسب الحالة' : 'Filter by status'}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'disabled')}
              className="h-9 px-3 rounded-lg border border-neutral-200 bg-neutral-50 text-[#111111]"
            >
              <option value="all">{isAr ? 'كل الحالات' : 'All Statuses'}</option>
              <option value="active">{isAr ? 'نشط' : 'Active'}</option>
              <option value="disabled">{isAr ? 'معطل' : 'Disabled'}</option>
            </select>
            <span className="text-[11px] font-mono text-neutral-500 tabular-nums shrink-0 px-1">
              {filteredUsers.length} / {users.length}
            </span>
          </div>

          {/* Mobile Cards */}
          <div className="md:hidden space-y-3">
            {loading ? (
              <div className="p-8 text-center rounded-xl bg-white border border-neutral-200 text-xs text-neutral-500">
                {isAr ? 'جاري تحميل أعضاء الفريق...' : 'Loading team accounts...'}
              </div>
            ) : filteredUsers.length === 0 ? (
              <div className="p-8 text-center rounded-xl bg-white border border-neutral-200 text-xs text-neutral-500">
                {isAr ? 'لا توجد حسابات مطابقة.' : 'No staff accounts match your filters.'}
              </div>
            ) : (
              filteredUsers.map((u) => {
                const eff =
                  u.effective_permissions ||
                  resolveEffectivePermissions(u.role, u.custom_role_id, u.permission_overrides, customRoles);
                const overrides = sanitizePermissionOverrides(u.permission_overrides);
                const tier = getUserSensitivityTier(eff);
                const roleName = getRoleDisplayName(u.role, isAr, u.custom_role_id, customRoles);
                return (
                  <div key={u.id} className="p-4 rounded-xl bg-white border border-neutral-200 space-y-3 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-display font-bold text-sm text-[#111111] truncate">{u.name}</p>
                        <p className="font-mono text-[11px] text-neutral-500 truncate mt-0.5">{u.email}</p>
                      </div>
                      <span
                        className={`text-[11px] font-semibold shrink-0 ${
                          u.is_active ? 'text-emerald-700' : 'text-neutral-400'
                        }`}
                      >
                        {u.is_active ? (isAr ? 'نشط' : 'Active') : isAr ? 'معطل' : 'Disabled'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-neutral-100 text-[11px]">
                      <span className="font-semibold text-[#111111]">{roleName}</span>
                      <span className="font-mono tabular-nums text-neutral-600">
                        {eff.filter((k) => !k.startsWith('accounting.') && !k.startsWith('treasury.')).length}/
                        {PERMISSION_CATALOG.filter((p) => p.category !== 'accounting').length} {isAr ? 'صلاحية' : 'perms'}
                        {(overrides.granted.length > 0 || overrides.revoked.length > 0) &&
                          ` (+${overrides.granted.length}/-${overrides.revoked.length})`}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={`px-2 py-0.5 rounded border text-[10px] font-semibold ${
                          tier === 'critical'
                            ? 'border-rose-200 bg-rose-50 text-rose-700'
                            : tier === 'sensitive'
                            ? 'border-amber-200 bg-amber-50 text-amber-800'
                            : 'border-neutral-200 bg-neutral-50 text-neutral-600'
                        }`}
                      >
                        {tier === 'critical'
                          ? isAr
                            ? 'وصول حرج/مالي'
                            : 'Critical Access'
                          : tier === 'sensitive'
                          ? isAr
                            ? 'وصول حساس'
                            : 'Sensitive Data'
                          : isAr
                          ? 'قياسي'
                          : 'Standard'}
                      </span>
                      <span className="font-mono text-neutral-400">
                        {u.last_login_at ? u.last_login_at.slice(0, 16).replace('T', ' ') : '-'}
                      </span>
                    </div>

                    {canManageUsers && (
                      <div className="flex items-center gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => openEditUser(u)}
                          className="flex-1 h-9 rounded-lg border border-neutral-200 text-[#111111] font-semibold flex items-center justify-center gap-1.5 hover:bg-neutral-50 cursor-pointer"
                        >
                          <Edit2 className="w-3.5 h-3.5" />
                          <span>{isAr ? 'إدارة الصلاحيات' : 'Manage Access'}</span>
                        </button>
                        {u.id !== adminUser?.id && (
                          <button
                            type="button"
                            onClick={() => setDeleteUserTarget(u)}
                            className="h-9 px-3 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block rounded-xl bg-white border border-neutral-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                  <tr>
                    <th className="p-3.5 text-start font-semibold">{isAr ? 'عضو الفريق' : 'Team Member'}</th>
                    <th className="p-3.5 text-start font-semibold">{isAr ? 'الدور / القالب' : 'Role / Template'}</th>
                    <th className="p-3.5 text-start font-semibold">{isAr ? 'نطاق الصلاحيات' : 'Permission Scope'}</th>
                    <th className="p-3.5 text-start font-semibold">{isAr ? 'مستوى البيانات' : 'Data Sensitivity'}</th>
                    <th className="p-3.5 text-start font-semibold">{isAr ? 'الحالة' : 'Status'}</th>
                    <th className="p-3.5 text-start font-semibold">{isAr ? 'آخر دخول' : 'Last Login'}</th>
                    {canManageUsers && (
                      <th className="p-3.5 text-end font-semibold">{isAr ? 'إجراءات' : 'Actions'}</th>
                    )}
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {loading ? (
                    <tr>
                      <td colSpan={7} className="p-8 text-center text-neutral-500">
                        {isAr ? 'جاري تحميل أعضاء الفريق...' : 'Loading team accounts...'}
                      </td>
                    </tr>
                  ) : filteredUsers.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-10 text-center text-neutral-500">
                        {isAr ? 'لا توجد حسابات مطابقة للبحث.' : 'No staff accounts match your filters.'}
                      </td>
                    </tr>
                  ) : (
                    filteredUsers.map((u) => {
                      const eff =
                        u.effective_permissions ||
                        resolveEffectivePermissions(u.role, u.custom_role_id, u.permission_overrides, customRoles);
                      const overrides = sanitizePermissionOverrides(u.permission_overrides);
                      const tier = getUserSensitivityTier(eff);
                      const roleName = getRoleDisplayName(u.role, isAr, u.custom_role_id, customRoles);
                      return (
                        <tr key={u.id} className="hover:bg-neutral-50/60 transition-colors">
                          <td className="p-3.5">
                            <p className="font-semibold text-[#111111] flex items-center gap-1.5">
                              <span>{u.name}</span>
                              {u.id === adminUser?.id && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-neutral-100 text-neutral-600 font-medium">
                                  {isAr ? 'أنت' : 'You'}
                                </span>
                              )}
                            </p>
                            <p className="font-mono text-[11px] text-neutral-500 mt-0.5">{u.email}</p>
                          </td>
                          <td className="p-3.5">
                            <span className="font-semibold text-[#111111]">{roleName}</span>
                            {u.custom_role_id && (
                              <span className="ms-1.5 px-1.5 py-0.5 rounded border border-neutral-200 bg-neutral-50 text-neutral-600 text-[10px]">
                                {isAr ? 'مخصص' : 'Custom'}
                              </span>
                            )}
                          </td>
                          <td className="p-3.5">
                            <div className="flex items-center gap-2 font-mono tabular-nums">
                              <span className="font-semibold text-[#111111]">
                                {eff.filter((k) => !k.startsWith('accounting.') && !k.startsWith('treasury.')).length} /{' '}
                                {PERMISSION_CATALOG.filter((p) => p.category !== 'accounting').length}
                              </span>
                              {u.role !== 'super_admin' && overrides.granted.length > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-semibold">
                                  +{overrides.granted.length}
                                </span>
                              )}
                              {u.role !== 'super_admin' && overrides.revoked.length > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-semibold">
                                  -{overrides.revoked.length}
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="p-3.5">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold ${
                                tier === 'critical'
                                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                                  : tier === 'sensitive'
                                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                                  : 'border-neutral-200 bg-neutral-50 text-neutral-600'
                              }`}
                            >
                              {tier === 'critical'
                                ? isAr
                                  ? 'حرج / مالي'
                                  : 'Critical Financial'
                                : tier === 'sensitive'
                                ? isAr
                                  ? 'بيانات حساسة'
                                  : 'Sensitive'
                                : isAr
                                ? 'تشغيلي قياسي'
                                : 'Standard'}
                            </span>
                          </td>
                          <td className="p-3.5">
                            <span className={u.is_active ? 'text-emerald-700 font-semibold' : 'text-neutral-400 font-medium'}>
                              {u.is_active ? (isAr ? 'نشط' : 'Active') : isAr ? 'معطل' : 'Disabled'}
                            </span>
                          </td>
                          <td className="p-3.5 font-mono text-neutral-500 text-[11px]">
                            {u.last_login_at ? u.last_login_at.slice(0, 16).replace('T', ' ') : '-'}
                          </td>
                          {canManageUsers && (
                            <td className="p-3.5 text-end">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => openEditUser(u)}
                                  className="inline-flex items-center gap-1 px-2.5 h-8 rounded-lg border border-neutral-200 bg-white text-[11px] font-semibold text-[#111111] hover:bg-neutral-100 cursor-pointer"
                                >
                                  <Edit2 className="w-3 h-3" />
                                  <span>{isAr ? 'الصلاحيات' : 'Access'}</span>
                                </button>
                                {u.id !== adminUser?.id && (
                                  <button
                                    type="button"
                                    onClick={() => setDeleteUserTarget(u)}
                                    title={isAr ? 'حذف' : 'Delete'}
                                    className="p-1.5 rounded-lg hover:bg-red-50 text-red-600 cursor-pointer"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 2: ROLES & TEMPLATES                                         */}
      {/* ================================================================ */}
      {activeTab === 'roles' && (canViewUsers || canManageRoles) && (
        <div className="space-y-6">
          {/* Custom Roles Section */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-sm font-bold text-[#111111]">
                  {isAr ? 'الأدوار المخصصة' : 'Custom Roles'}
                </h2>
                <p className="text-xs text-neutral-500">
                  {isAr
                    ? 'قوالب صلاحيات مرنة يمكنك إنشاؤها وتعديلها وإسنادها لأي عدد من الموظفين.'
                    : 'Reusable permission blueprints tailored to your exact team structure.'}
                </p>
              </div>
              {canManageRoles && (
                <button
                  type="button"
                  onClick={() => openCreateRole()}
                  className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-[#111111] hover:bg-neutral-50 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{isAr ? 'دور مخصص جديد' : 'New Custom Role'}</span>
                </button>
              )}
            </div>

            {customRoles.length === 0 ? (
              <div className="p-6 rounded-xl bg-white border border-dashed border-neutral-300 text-center space-y-2">
                <p className="text-xs font-semibold text-[#111111]">
                  {isAr ? 'لا توجد أدوار مخصصة بعد' : 'No custom roles created yet'}
                </p>
                <p className="text-xs text-neutral-500">
                  {isAr
                    ? 'أنشئ دوراً مخصصاً من الصفر أو انسخ أي قالب جاهز بالأسفل وعدّل صلاحياته.'
                    : 'Build a role from scratch or clone any built-in template below to customize permissions.'}
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {customRoles.map((role) => {
                  const sensCount = role.permissions.filter((k) => SENSITIVE_PERMISSION_KEYS.has(k)).length;
                  return (
                    <div
                      key={role.id}
                      className="p-4 rounded-xl bg-white border border-neutral-200 flex flex-col justify-between gap-3"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="font-display font-bold text-sm text-[#111111]">
                            {isAr ? role.name_ar || role.name : role.name}
                          </h3>
                          <span className="px-2 py-0.5 rounded bg-neutral-100 text-neutral-700 text-[11px] font-mono tabular-nums shrink-0">
                            {role.permissions.filter((k) => !k.startsWith('accounting.') && !k.startsWith('treasury.')).length}/
                            {PERMISSION_CATALOG.filter((p) => p.category !== 'accounting').length}
                          </span>
                        </div>
                        <p className="text-xs text-neutral-500 leading-relaxed line-clamp-2">
                          {(isAr ? role.description_ar || role.description : role.description) ||
                            (isAr ? 'دور مخصص بصلاحيات محددة.' : 'Custom permission blueprint.')}
                        </p>
                        <div className="flex items-center gap-2 pt-1 text-[11px] text-neutral-500">
                          <span className="tabular-nums">
                            {role.users_count || 0} {isAr ? 'موظف' : 'assigned'}
                          </span>
                          {sensCount > 0 && (
                            <span className="px-1.5 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-800 text-[10px] font-semibold tabular-nums">
                              {sensCount} {isAr ? 'حساسة' : 'sensitive'}
                            </span>
                          )}
                        </div>
                      </div>

                      {canManageRoles && (
                        <div className="flex items-center gap-1.5 pt-2 border-t border-neutral-100">
                          <button
                            type="button"
                            onClick={() => openEditRole(role)}
                            className="flex-1 h-8 rounded-lg border border-neutral-200 text-xs font-semibold text-[#111111] hover:bg-neutral-50 flex items-center justify-center gap-1.5 cursor-pointer"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>{isAr ? 'تعديل' : 'Edit'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openCreateRole(role)}
                            title={isAr ? 'نسخ' : 'Clone'}
                            className="h-8 px-2.5 rounded-lg border border-neutral-200 text-neutral-600 hover:bg-neutral-50 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteRoleTarget(role)}
                            title={isAr ? 'حذف' : 'Delete'}
                            className="h-8 px-2.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Built-in Presets Section */}
          <div className="space-y-3">
            <div>
              <h2 className="font-display text-sm font-bold text-[#111111]">
                {isAr ? 'قوالب الأدوار الافتراضية' : 'Built-in Role Templates'}
              </h2>
              <p className="text-xs text-neutral-500">
                {isAr
                  ? 'نقاط بداية جاهزة يمكنك تعديل صلاحياتها لكل موظف أو نسخها كدور مخصص.'
                  : 'Starting templates. Every permission can still be overridden per user or cloned into a custom role.'}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {presets.map((preset) => {
                const sensCount = preset.permissions.filter((k) => SENSITIVE_PERMISSION_KEYS.has(k)).length;
                return (
                  <div
                    key={preset.id}
                    className="p-4 rounded-xl bg-white border border-neutral-200 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-display font-bold text-sm text-[#111111]">
                          {isAr ? preset.name_ar : preset.name}
                        </h3>
                        <span className="px-2 py-0.5 rounded bg-neutral-100 text-neutral-700 text-[11px] font-mono tabular-nums shrink-0">
                          {preset.permissions.filter((k) => !k.startsWith('accounting.') && !k.startsWith('treasury.')).length}/
                          {PERMISSION_CATALOG.filter((p) => p.category !== 'accounting').length}
                        </span>
                      </div>
                      <p className="text-xs text-neutral-500 leading-relaxed">
                        {isAr ? preset.description_ar : preset.description}
                      </p>
                      <div className="flex items-center gap-2 pt-1 text-[11px] text-neutral-500">
                        <span className="tabular-nums">
                          {preset.users_count || 0} {isAr ? 'موظف' : 'assigned'}
                        </span>
                        {sensCount > 0 && (
                          <span className="px-1.5 py-0.5 rounded border border-amber-200 bg-amber-50 text-amber-800 text-[10px] font-semibold tabular-nums">
                            {sensCount} {isAr ? 'حساسة' : 'sensitive'}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 pt-2 border-t border-neutral-100">
                      <button
                        type="button"
                        onClick={() => setInspectPreset(preset)}
                        className="flex-1 h-8 rounded-lg border border-neutral-200 text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                      >
                        {isAr ? 'عرض الصلاحيات' : 'Inspect'}
                      </button>
                      {canManageRoles && preset.id !== 'super_admin' && (
                        <button
                          type="button"
                          onClick={() => openCreateRole(preset)}
                          className="flex-1 h-8 rounded-lg border border-neutral-200 text-xs font-semibold text-[#111111] hover:bg-neutral-50 flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Copy className="w-3 h-3" />
                          <span>{isAr ? 'نسخ كمخصص' : 'Clone as Custom'}</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* TAB 3: IMMUTABLE SECURITY AUDIT LOGS                             */}
      {/* ================================================================ */}
      {activeTab === 'audit' && canViewAudit && (
        <div className="space-y-4">
          <div className="p-3 rounded-xl bg-neutral-50 border border-neutral-200 flex items-center justify-between gap-3 text-xs text-neutral-600">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-neutral-500 shrink-0" />
              <span>
                {isAr
                  ? 'سجل أمان غير قابل للتعديل أو الحذف — يوثّق تلقائياً كل تغييرات الصلاحيات ومنح الوصول الحساس ومحاولات الدخول المرفوضة.'
                  : 'Immutable read-only audit ledger — records permission edits, sensitive access grants, role updates, logins, and denied requests.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void loadAuditLogs()}
              className="inline-flex items-center gap-1.5 px-3 h-8 rounded-lg border border-neutral-200 bg-white text-xs font-semibold text-[#111111] hover:bg-neutral-100 cursor-pointer shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${auditLoading ? 'animate-spin' : ''}`} />
              <span>{isAr ? 'تحديث' : 'Refresh'}</span>
            </button>
          </div>

          {/* Audit Filters */}
          <div className="p-3.5 rounded-xl bg-white border border-neutral-200 flex flex-col sm:flex-row sm:items-center gap-2.5 text-xs">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-neutral-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
                placeholder={isAr ? 'بحث في سجل الأمان...' : 'Search by actor, target, or summary...'}
                className="w-full h-9 ps-9 pe-3 rounded-lg border border-neutral-200 bg-neutral-50 text-[#111111]"
              />
            </div>
            <select
              aria-label={isAr ? 'تصفية حسب الحدث' : 'Filter by audit action'}
              value={auditActionFilter}
              onChange={(e) => setAuditActionFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-neutral-200 bg-neutral-50 text-[#111111]"
            >
              <option value="all">{isAr ? 'كل الأحداث' : 'All Actions'}</option>
              {Object.entries(AUDIT_ACTION_LABELS).map(([k, lbl]) => (
                <option key={k} value={k}>
                  {isAr ? lbl.ar : lbl.en}
                </option>
              ))}
            </select>
            <select
              aria-label={isAr ? 'تصفية حسب مستوى الخطورة' : 'Filter by severity'}
              value={auditSeverityFilter}
              onChange={(e) => setAuditSeverityFilter(e.target.value)}
              className="h-9 px-3 rounded-lg border border-neutral-200 bg-neutral-50 text-[#111111]"
            >
              <option value="all">{isAr ? 'كل المستويات' : 'All Severities'}</option>
              <option value="critical">{isAr ? 'حرج' : 'Critical'}</option>
              <option value="warning">{isAr ? 'تحذير' : 'Warning'}</option>
              <option value="info">{isAr ? 'معلومات' : 'Info'}</option>
            </select>
          </div>

          <div className="rounded-xl bg-white border border-neutral-200 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-start text-xs">
                <thead className="bg-neutral-50 border-b border-neutral-200 text-neutral-500">
                  <tr>
                    <th className="p-3.5 text-start font-semibold">{isAr ? 'الوقت' : 'Timestamp'}</th>
                    <th className="p-3.5 text-start font-semibold">{isAr ? 'المنفذ' : 'Actor'}</th>
                    <th className="p-3.5 text-start font-semibold">{isAr ? 'الحدث' : 'Event'}</th>
                    <th className="p-3.5 text-start font-semibold">{isAr ? 'الهدف' : 'Target'}</th>
                    <th className="p-3.5 text-start font-semibold">{isAr ? 'التفاصيل والتغييرات' : 'Summary & Diff'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100">
                  {auditLoading ? (
                    <tr>
                      <td colSpan={5} className="p-8 text-center text-neutral-500">
                        {isAr ? 'جاري تحميل سجل الأمان...' : 'Loading security audit logs...'}
                      </td>
                    </tr>
                  ) : auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="p-10 text-center text-neutral-500">
                        {isAr ? 'لا توجد سجلات أمان مطابقة.' : 'No security audit entries match your filters.'}
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => {
                      const lbl = AUDIT_ACTION_LABELS[log.action];
                      const meta = log.metadata || {};
                      return (
                        <tr key={log.id} className="align-top hover:bg-neutral-50/50">
                          <td className="p-3.5 font-mono text-[11px] text-neutral-500 whitespace-nowrap">
                            {log.created_at.slice(0, 19).replace('T', ' ')}
                          </td>
                          <td className="p-3.5 font-semibold text-[#111111] whitespace-nowrap">
                            {log.user_name}
                          </td>
                          <td className="p-3.5 whitespace-nowrap">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded border text-[11px] font-semibold ${
                                log.severity === 'critical'
                                  ? 'border-rose-200 bg-rose-50 text-rose-700'
                                  : log.severity === 'warning'
                                  ? 'border-amber-200 bg-amber-50 text-amber-800'
                                  : 'border-neutral-200 bg-neutral-50 text-neutral-700'
                              }`}
                            >
                              {lbl ? (isAr ? lbl.ar : lbl.en) : log.action}
                            </span>
                          </td>
                          <td className="p-3.5 text-neutral-700 max-w-[200px] truncate" title={`${log.entity_type}: ${log.entity_id}`}>
                            {log.entity_id || log.entity_type}
                          </td>
                          <td className="p-3.5 space-y-1.5">
                            <p className="text-[#111111]">{log.details}</p>
                            <div className="flex flex-wrap items-center gap-1.5 font-mono text-[10px]">
                              {Array.isArray(meta.added_permissions) && meta.added_permissions.length > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-emerald-700">
                                  +{meta.added_permissions.length} {isAr ? 'مضافة' : 'added'}
                                </span>
                              )}
                              {Array.isArray(meta.removed_permissions) && meta.removed_permissions.length > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700">
                                  -{meta.removed_permissions.length} {isAr ? 'مسحوبة' : 'removed'}
                                </span>
                              )}
                              {Array.isArray(meta.sensitive_granted) && meta.sensitive_granted.length > 0 && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800">
                                  {meta.sensitive_granted.length} {isAr ? 'حساسة' : 'sensitive'}:{' '}
                                  {meta.sensitive_granted.slice(0, 3).join(', ')}
                                  {meta.sensitive_granted.length > 3 ? '…' : ''}
                                </span>
                              )}
                              {meta.path && (
                                <span className="px-1.5 py-0.5 rounded bg-neutral-100 border border-neutral-200 text-neutral-600">
                                  {meta.path}
                                </span>
                              )}
                              {meta.required_permission && (
                                <span className="px-1.5 py-0.5 rounded bg-neutral-100 border border-neutral-200 text-neutral-600">
                                  req: {meta.required_permission}
                                </span>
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
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL: ADD / EDIT TEAM MEMBER + GRANULAR PERMISSIONS             */}
      {/* ================================================================ */}
      {userDraft && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSubmitUser}
            noValidate
            className="w-full max-w-4xl max-h-[94dvh] flex flex-col bg-white border border-neutral-200 rounded-t-2xl sm:rounded-2xl overflow-hidden shadow-2xl"
          >
            {/* Sticky Header */}
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between gap-3 bg-white shrink-0">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-[#111111]">
                  {userDraft.id
                    ? isAr
                      ? `تعديل صلاحيات وحساب: ${userDraft.name}`
                      : `Manage Access: ${userDraft.name}`
                    : isAr
                    ? 'إضافة عضو فريق جديد'
                    : 'Add Team Member'}
                </h2>
                <p className="text-xs text-neutral-500">
                  {isAr
                    ? 'اختر قالباً كبداية ثم خصّص أي صلاحية على مستوى الوحدة أو البيان المالي أو الإجراء.'
                    : 'Choose a starting role template, then fine-tune any module, financial metric, field, or action below.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setUserDraft(null)}
                className="p-2 rounded-lg text-neutral-500 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
              {/* Account Details Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    {isAr ? 'الاسم الكامل *' : 'Full Name *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={userDraft.name}
                    onChange={(e) => setUserDraft({ ...userDraft, name: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-neutral-300 bg-white text-[#111111]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    {isAr ? 'البريد الإلكتروني *' : 'Email *'}
                  </label>
                  <input
                    type="email"
                    required
                    disabled={Boolean(userDraft.id)}
                    value={userDraft.email}
                    onChange={(e) => setUserDraft({ ...userDraft, email: e.target.value })}
                    dir="ltr"
                    className="w-full h-10 px-3 rounded-lg border border-neutral-300 bg-white text-[#111111] disabled:bg-neutral-100 disabled:text-neutral-500"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    {userDraft.id
                      ? isAr
                        ? 'كلمة مرور جديدة (اختياري)'
                        : 'Reset Password (optional)'
                      : isAr
                      ? 'كلمة المرور (8 أحرف فأكثر) *'
                      : 'Password (min 8 chars) *'}
                  </label>
                  <input
                    type="password"
                    required={!userDraft.id}
                    minLength={userDraft.id ? 0 : 8}
                    maxLength={128}
                    value={userDraft.password}
                    onChange={(e) => setUserDraft({ ...userDraft, password: e.target.value })}
                    placeholder="••••••••"
                    className="w-full h-10 px-3 rounded-lg border border-neutral-300 bg-white text-[#111111]"
                  />
                </div>
              </div>

              {/* Base Role Selector + Active Toggle */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end p-3.5 rounded-xl bg-neutral-50 border border-neutral-200">
                <div className="sm:col-span-2">
                  <label className="block font-semibold text-neutral-700 mb-1">
                    {isAr ? 'قالب الدور الأساسي' : 'Base Role Template'}
                  </label>
                  <select
                    value={userDraft.custom_role_id ? `custom:${userDraft.custom_role_id}` : userDraft.role}
                    onChange={(e) => handleUserRoleTemplateChange(e.target.value)}
                    disabled={Boolean(userDraft.id && userDraft.id === adminUser?.id)}
                    className="w-full h-10 px-3 rounded-lg border border-neutral-300 bg-white text-[#111111] disabled:opacity-60"
                  >
                    {customRoles.length > 0 && (
                      <optgroup label={isAr ? 'الأدوار المخصصة' : 'Custom Role Templates'}>
                        {customRoles.map((r) => (
                          <option key={r.id} value={`custom:${r.id}`}>
                            {isAr ? r.name_ar || r.name : r.name} ({r.permissions.length})
                          </option>
                        ))}
                      </optgroup>
                    )}
                    <optgroup label={isAr ? 'قوالب الأدوار الجاهزة' : 'Built-in Role Presets'}>
                      {presets
                        .filter((p) => isSuperAdmin || p.id !== 'super_admin')
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {isAr ? p.name_ar : p.name} ({p.permissions.length})
                          </option>
                        ))}
                    </optgroup>
                  </select>
                </div>

                {userDraft.id && userDraft.id !== adminUser?.id ? (
                  <label className="h-10 px-3 rounded-lg border border-neutral-200 bg-white flex items-center gap-2.5 text-xs font-semibold text-[#111111] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(userDraft.is_active)}
                      onChange={(e) => setUserDraft({ ...userDraft, is_active: e.target.checked ? 1 : 0 })}
                      className="w-4 h-4 accent-[#111111]"
                    />
                    <span>{isAr ? 'الحساب نشط' : 'Account Active'}</span>
                  </label>
                ) : (
                  <div className="text-[11px] text-neutral-500 h-10 flex items-center">
                    {isAr
                      ? 'أي تعديل على الصلاحيات ينهي الجلسات المفتوحة فوراً.'
                      : 'Permission updates immediately revoke active sessions.'}
                  </div>
                )}
              </div>

              {/* Granular Permissions Matrix */}
              <div className="space-y-2">
                <h3 className="font-display text-sm font-bold text-[#111111]">
                  {isAr ? 'مصفوفة الصلاحيات الدقيقة والبيانات الحساسة' : 'Granular Permissions & Data Visibility Matrix'}
                </h3>
                <PermissionMatrixEditor
                  isAr={isAr}
                  effectivePermissions={userDraftEffective}
                  basePermissions={userDraftBase}
                  isWildcardSuperAdmin={userDraft.role === 'super_admin'}
                  callerPermissions={callerPermissions}
                  callerIsSuperAdmin={isSuperAdmin}
                  onTogglePermission={toggleUserPermission}
                  onToggleCategory={toggleUserCategory}
                  onResetOverrides={() =>
                    setUserDraft({ ...userDraft, permission_overrides: { granted: [], revoked: [] } })
                  }
                  showOverrideBadges
                />
              </div>
            </div>

            {/* Sticky Footer */}
            <div className="px-5 py-3.5 border-t border-neutral-200 bg-neutral-50 flex items-center justify-between gap-3 shrink-0">
              <span className="text-[11px] text-neutral-500 hidden sm:inline">
                {isAr
                  ? 'سيتم تطبيق الصلاحيات على الواجهة والـ API معاً.'
                  : 'Enforced identically on both UI navigation and backend APIs.'}
              </span>
              <div className="flex items-center gap-2 ms-auto">
                <button
                  type="button"
                  onClick={() => setUserDraft(null)}
                  className="px-4 h-10 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  {isAr ? 'إلغاء' : 'Cancel'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 h-10 rounded-lg font-display font-bold text-xs text-white cursor-pointer disabled:opacity-60 inline-flex items-center gap-1.5"
                  style={{ backgroundColor: 'var(--brand-accent)' }}
                >
                  <Check className="w-4 h-4" />
                  <span>
                    {saving
                      ? isAr
                        ? 'جاري الحفظ...'
                        : 'Saving...'
                      : userDraft.id
                      ? isAr
                        ? 'حفظ الصلاحيات'
                        : 'Save Access Changes'
                      : isAr
                      ? 'إنشاء الحساب'
                      : 'Create Team Member'}
                  </span>
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL: CREATE / EDIT CUSTOM ROLE                                 */}
      {/* ================================================================ */}
      {roleDraft && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <form
            onSubmit={handleSubmitRole}
            noValidate
            className="w-full max-w-4xl max-h-[94dvh] flex flex-col bg-white border border-neutral-200 rounded-t-2xl sm:rounded-2xl overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between gap-3 bg-white shrink-0">
              <div>
                <h2 className="font-display text-base sm:text-lg font-bold text-[#111111]">
                  {roleDraft.id
                    ? isAr
                      ? `تعديل الدور المخصص: ${roleDraft.name}`
                      : `Edit Custom Role: ${roleDraft.name}`
                    : isAr
                    ? 'إنشاء قالب دور مخصص'
                    : 'Create Custom Role Template'}
                </h2>
                <p className="text-xs text-neutral-500">
                  {isAr
                    ? 'حدد الصلاحيات المسموح بها بدقة — كل ما لم يتم تفعيله محجوب افتراضياً.'
                    : 'Select exact permitted modules, fields, and actions — everything unchecked is denied by default.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRoleDraft(null)}
                className="p-2 rounded-lg text-neutral-500 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    {isAr ? 'اسم الدور (إنجليزي) *' : 'Role Name (English) *'}
                  </label>
                  <input
                    type="text"
                    required
                    value={roleDraft.name}
                    onChange={(e) => setRoleDraft({ ...roleDraft, name: e.target.value })}
                    placeholder="e.g. Regional Operations Lead"
                    className="w-full h-10 px-3 rounded-lg border border-neutral-300 bg-white text-[#111111]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    {isAr ? 'اسم الدور (عربي)' : 'Role Name (Arabic)'}
                  </label>
                  <input
                    type="text"
                    value={roleDraft.name_ar}
                    onChange={(e) => setRoleDraft({ ...roleDraft, name_ar: e.target.value })}
                    placeholder="مثلاً: مسؤول تشغيل المنطقة"
                    className="w-full h-10 px-3 rounded-lg border border-neutral-300 bg-white text-[#111111]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    {isAr ? 'الوصف (إنجليزي)' : 'Description (English)'}
                  </label>
                  <input
                    type="text"
                    value={roleDraft.description}
                    onChange={(e) => setRoleDraft({ ...roleDraft, description: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-neutral-300 bg-white text-[#111111]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-neutral-700 mb-1">
                    {isAr ? 'الوصف (عربي)' : 'Description (Arabic)'}
                  </label>
                  <input
                    type="text"
                    value={roleDraft.description_ar}
                    onChange={(e) => setRoleDraft({ ...roleDraft, description_ar: e.target.value })}
                    className="w-full h-10 px-3 rounded-lg border border-neutral-300 bg-white text-[#111111]"
                  />
                </div>
              </div>

              <PermissionMatrixEditor
                isAr={isAr}
                effectivePermissions={roleDraft.permissions}
                callerPermissions={callerPermissions}
                callerIsSuperAdmin={isSuperAdmin}
                onTogglePermission={toggleRolePermission}
                onToggleCategory={toggleRoleCategory}
              />
            </div>

            <div className="px-5 py-3.5 border-t border-neutral-200 bg-neutral-50 flex items-center justify-end gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setRoleDraft(null)}
                className="px-4 h-10 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 h-10 rounded-lg font-display font-bold text-xs text-white cursor-pointer disabled:opacity-60"
                style={{ backgroundColor: 'var(--brand-accent)' }}
              >
                {saving
                  ? isAr
                    ? 'جاري الحفظ...'
                    : 'Saving...'
                  : roleDraft.id
                  ? isAr
                    ? 'حفظ التغييرات'
                    : 'Save Role'
                  : isAr
                  ? 'إنشاء الدور'
                  : 'Create Role'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL: INSPECT BUILT-IN PRESET (READ-ONLY)                       */}
      {/* ================================================================ */}
      {inspectPreset && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full max-w-3xl max-h-[90dvh] flex flex-col bg-white border border-neutral-200 rounded-t-2xl sm:rounded-2xl overflow-hidden shadow-2xl">
            <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-[#111111]">
                  {isAr ? inspectPreset.name_ar : inspectPreset.name}
                </h2>
                <p className="text-xs text-neutral-500">
                  {isAr ? inspectPreset.description_ar : inspectPreset.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspectPreset(null)}
                className="p-2 rounded-lg text-neutral-500 hover:bg-neutral-100 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-5">
              <PermissionMatrixEditor
                isAr={isAr}
                effectivePermissions={inspectPreset.permissions}
                readOnly
                isWildcardSuperAdmin={inspectPreset.id === 'super_admin'}
                callerPermissions={callerPermissions}
                callerIsSuperAdmin={isSuperAdmin}
                onTogglePermission={() => undefined}
                onToggleCategory={() => undefined}
              />
            </div>
            <div className="px-5 py-3 border-t border-neutral-200 bg-neutral-50 flex justify-end gap-2">
              {canManageRoles && inspectPreset.id !== 'super_admin' && (
                <button
                  type="button"
                  onClick={() => {
                    const target = inspectPreset;
                    setInspectPreset(null);
                    openCreateRole(target);
                  }}
                  className="px-4 h-9 rounded-lg bg-[#111111] text-white text-xs font-semibold cursor-pointer"
                >
                  {isAr ? 'نسخ وتخصيص كدور جديد' : 'Clone & Customize'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setInspectPreset(null)}
                className="px-4 h-9 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 cursor-pointer"
              >
                {isAr ? 'إغلاق' : 'Close'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* MODAL: EXPLICIT SENSITIVE PERMISSION GRANT CONFIRMATION          */}
      {/* ================================================================ */}
      {sensitiveConfirm && (
        <div className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-[1px] flex items-center justify-center p-4">
          <div className="w-full max-w-lg bg-white border border-neutral-200 rounded-2xl p-6 space-y-4 shadow-2xl">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-display text-base font-bold text-[#111111]">{sensitiveConfirm.title}</h3>
                <p className="text-xs text-neutral-600 mt-1 leading-relaxed">{sensitiveConfirm.subtitle}</p>
              </div>
            </div>

            <div className="max-h-56 overflow-y-auto rounded-xl border border-neutral-200 divide-y divide-neutral-100 bg-neutral-50/70">
              {sensitiveConfirm.newlyGranted.map((key) => {
                const def = PERMISSION_MAP.get(key);
                return (
                  <div key={key} className="px-3.5 py-2 flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#111111]">
                      {def ? (isAr ? def.label_ar : def.label) : key}
                    </span>
                    <span
                      className={`px-1.5 py-0.5 rounded border text-[10px] font-semibold shrink-0 ${
                        def?.sensitivity === 'critical'
                          ? 'border-rose-200 bg-rose-50 text-rose-700'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      {def?.sensitivity === 'critical'
                        ? isAr
                          ? 'حرج'
                          : 'Critical'
                        : isAr
                        ? 'حساس'
                        : 'Sensitive'}
                    </span>
                  </div>
                );
              })}
            </div>

            {sensitiveConfirm.willRevokeSessions && (
              <p className="text-[11px] text-neutral-500">
                {isAr
                  ? 'ملاحظة: سيتم تسجيل خروج الجلسات النشطة المتأثرة تلقائياً لتطبيق الصلاحيات الجديدة فوراً.'
                  : 'Note: Affected active sessions will be revoked immediately so the new permissions take effect on next sign-in.'}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={saving}
                onClick={() => setSensitiveConfirm(null)}
                className="px-4 h-9 rounded-lg border border-neutral-300 bg-white text-xs font-semibold text-neutral-700 hover:bg-neutral-50 cursor-pointer"
              >
                {isAr ? 'مراجعة مرة أخرى' : 'Go Back'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void sensitiveConfirm.onConfirm()}
                className="px-4 h-9 rounded-lg bg-[#111111] text-white text-xs font-semibold hover:opacity-90 cursor-pointer disabled:opacity-50"
              >
                {saving
                  ? isAr
                    ? 'جاري التطبيق...'
                    : 'Applying...'
                  : isAr
                  ? 'تأكيد ومنح الصلاحيات'
                  : 'Confirm & Apply'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* DELETE USER CONFIRMATION                                         */}
      {/* ================================================================ */}
      {deleteUserTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white border border-neutral-200 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#111111]">
              {isAr ? 'حذف حساب الموظف؟' : 'Delete Staff Account?'}
            </h3>
            <p className="text-xs text-neutral-600 leading-relaxed">
              {isAr
                ? `هل تريد حذف حساب ${deleteUserTarget.name} (${deleteUserTarget.email}) نهائياً وإلغاء جميع جلساته؟`
                : `Permanently remove ${deleteUserTarget.name} (${deleteUserTarget.email}) and revoke all active sessions?`}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteUserTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-700 cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => void confirmDeleteUser()}
                className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                {isAr ? 'تأكيد الحذف' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================ */}
      {/* DELETE CUSTOM ROLE CONFIRMATION                                  */}
      {/* ================================================================ */}
      {deleteRoleTarget && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="w-full max-w-sm bg-white border border-neutral-200 rounded-xl p-6 space-y-4">
            <h3 className="font-display text-base font-bold text-[#111111]">
              {isAr ? 'حذف الدور المخصص؟' : 'Delete Custom Role?'}
            </h3>
            <p className="text-xs text-neutral-600 leading-relaxed">
              {isAr
                ? `سيتم حذف قالب الدور "${deleteRoleTarget.name_ar || deleteRoleTarget.name}" نهائياً.`
                : `Permanently delete custom role "${deleteRoleTarget.name}"?`}
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteRoleTarget(null)}
                className="px-3.5 py-2 rounded-lg border border-neutral-300 text-xs font-semibold text-neutral-700 cursor-pointer"
              >
                {isAr ? 'إلغاء' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => void confirmDeleteRole()}
                className="px-3.5 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                {isAr ? 'تأكيد الحذف' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
