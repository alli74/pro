import { useCallback, useEffect, useMemo, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { translateServerError } from '../i18n';
import { apiFetch, DB_STORAGE_KEY, STORE_SYNC_CHANNEL, STORE_SYNC_TS_KEY } from '../lib/localApi';
import {
  canAccessAdminModule,
  hasAnyPermission,
  hasPermission,
  resolveEffectivePermissions,
  type AdminModuleKey,
} from '../lib/rbac';
import type { AdminRole, PermissionKey } from '../types';

export type { AdminModuleKey };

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
        throw new Error(translateServerError('Session expired. Please sign in again.', lang));
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(translateServerError((data as { error?: string }).error || 'Request failed.', lang));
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

export function useAdminLiveSync(onRefresh: () => void, intervalMs = 60000) {
  const callbackRef = useRef(onRefresh);
  callbackRef.current = onRefresh;
  const lastRunRef = useRef<number>(Date.now());
  const effectiveInterval = Math.max(45000, intervalMs);

  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const trigger = (force = false) => {
      if (!force && Date.now() - lastRunRef.current < 12000) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        lastRunRef.current = Date.now();
        callbackRef.current();
      }, 180);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') trigger(false);
    };
    const onFocus = () => trigger(false);
    const onDbUpdated = () => trigger(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === DB_STORAGE_KEY || e.key === STORE_SYNC_TS_KEY) trigger(true);
    };

    window.addEventListener('focus', onFocus);
    window.addEventListener('bimmypo:db-updated', onDbUpdated);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisibility);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(STORE_SYNC_CHANNEL);
        channel.onmessage = () => trigger(true);
      } catch {
        channel = null;
      }
    }

    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') {
        lastRunRef.current = Date.now();
        callbackRef.current();
      }
    }, effectiveInterval);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      clearInterval(poll);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('bimmypo:db-updated', onDbUpdated);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisibility);
      channel?.close();
    };
  }, [effectiveInterval]);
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
