import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { translateServerError } from '../i18n';
import { apiFetch } from '../lib/localApi';
import { subscribeToServerSync } from '../lib/liveSync';
import {
  canAccessAdminModule,
  hasAnyPermission,
  hasPermission,
  resolveEffectivePermissions,
  type AdminModuleKey,
} from '../lib/rbac';
import type { AdminRole, PermissionKey } from '../types';

export type { AdminModuleKey };

export class AdminApiError extends Error {
  status: number;
  code?: string;
  payload?: unknown;

  constructor(message: string, status: number, code?: string, payload?: unknown) {
    super(message);
    this.name = 'AdminApiError';
    this.status = status;
    this.code = code;
    this.payload = payload;
  }
}

export function isConflictError(err: unknown): err is AdminApiError {
  return err instanceof AdminApiError && (err.status === 409 || err.code === 'CONFLICT');
}

export function useAdminApi() {
  const { adminToken, logoutAdmin, lang } = useStore();

  const adminFetch = useCallback(
    async <T = unknown>(url: string, options: RequestInit = {}): Promise<T> => {
      const headers = new Headers(options.headers || {});
      if (adminToken) {
        headers.set('Authorization', `Bearer ${adminToken}`);
      }
      if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await apiFetch(url, { ...options, headers });
      if (res.status === 401) {
        logoutAdmin();
        throw new AdminApiError(
          translateServerError('Session expired. Please sign in again.', lang),
          401,
          'UNAUTHORIZED'
        );
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const body = data as { error?: string; code?: string };
        throw new AdminApiError(
          translateServerError(body.error || 'Request failed.', lang),
          res.status,
          body.code,
          data
        );
      }
      const reqMethod = String(options.method || 'GET').toUpperCase();
      if (
        ['POST', 'PUT', 'PATCH', 'DELETE'].includes(reqMethod) &&
        !url.startsWith('/api/admin/notifications') &&
        typeof window !== 'undefined'
      ) {
        window.dispatchEvent(new Event('bimmypo:db-updated'));
      }
      return data as T;
    },
    [adminToken, logoutAdmin, lang]
  );

  return { adminFetch };
}

export function useAdminPermissions() {
  const { adminUser } = useStore();

  const permissions = useMemo<PermissionKey[]>(() => {
    if (!adminUser) return [];
    if (Array.isArray(adminUser.permissions)) {
      return adminUser.permissions;
    }
    return resolveEffectivePermissions(
      adminUser.role,
      adminUser.custom_role_id,
      adminUser.permission_overrides
    );
  }, [adminUser]);

  const isSuperAdmin = adminUser?.role === 'super_admin';

  const can = useCallback(
    (key: PermissionKey): boolean => {
      if (isSuperAdmin) return true;
      return hasPermission(permissions, key);
    },
    [isSuperAdmin, permissions]
  );

  const canAny = useCallback(
    (keys: readonly PermissionKey[]): boolean => {
      if (isSuperAdmin) return true;
      return hasAnyPermission(permissions, keys);
    },
    [isSuperAdmin, permissions]
  );

  const canAccessModuleFn = useCallback(
    (mod: AdminModuleKey): boolean => {
      if (isSuperAdmin) return true;
      return canAccessAdminModule(permissions, mod);
    },
    [isSuperAdmin, permissions]
  );

  return {
    user: adminUser,
    permissions,
    isSuperAdmin,
    can,
    canAny,
    canAccessModule: canAccessModuleFn,
  };
}

/**
 * Real-time cross-device sync hook for all Admin Dashboard pages.
 * Immediately triggers `onRefresh` whenever ANY device (mobile, laptop, other admin)
 * commits a change to the central database (via SSE push or 3s version check),
 * as well as on same-browser tab updates.
 */
export function useAdminLiveSync(onRefresh: () => void, _intervalMs = 30000) {
  const callbackRef = useRef(onRefresh);
  callbackRef.current = onRefresh;

  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const scheduleRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        callbackRef.current();
      }, 120);
    };

    const unsubscribe = subscribeToServerSync(() => {
      scheduleRefresh();
    });

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      unsubscribe();
    };
  }, []);
}

export function canAccessModule(
  role: AdminRole,
  mod: AdminModuleKey,
  permissions?: readonly PermissionKey[]
): boolean {
  if (role === 'super_admin') return true;
  const effective = Array.isArray(permissions)
    ? permissions
    : resolveEffectivePermissions(role);
  return canAccessAdminModule(effective, mod);
}
