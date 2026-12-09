import { useCallback, useEffect, useRef } from 'react';
import { useStore } from '../context/StoreContext';
import { apiFetch, DB_STORAGE_KEY, STORE_SYNC_CHANNEL } from '../lib/localApi';
import type { AdminRole } from '../types';

export function useAdminApi() {
  const { adminToken, logoutAdmin } = useStore();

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
        throw new Error('Session expired. Please sign in again.');
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error((data as { error?: string }).error || 'Request failed.');
      }
      return data as T;
    },
    [adminToken, logoutAdmin]
  );

  return { adminFetch };
}

export function useAdminLiveSync(onRefresh: () => void, intervalMs = 8000) {
  const callbackRef = useRef(onRefresh);
  callbackRef.current = onRefresh;

  useEffect(() => {
    let debounceTimer: ReturnType<typeof setTimeout> | null = null;
    const trigger = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        callbackRef.current();
      }, 120);
    };

    const onVisibility = () => {
      if (document.visibilityState === 'visible') trigger();
    };
    const onFocus = () => trigger();
    const onDbUpdated = () => trigger();
    const onStorage = (e: StorageEvent) => {
      if (e.key === DB_STORAGE_KEY) trigger();
    };

    window.addEventListener('focus', onFocus);
    window.addEventListener('bimmypo:db-updated', onDbUpdated);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisibility);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(STORE_SYNC_CHANNEL);
        channel.onmessage = () => trigger();
      } catch {
        channel = null;
      }
    }

    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') {
        callbackRef.current();
      }
    }, intervalMs);

    return () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      clearInterval(poll);
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('bimmypo:db-updated', onDbUpdated);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisibility);
      channel?.close();
    };
  }, [intervalMs]);
}

export type AdminModuleKey =
  | 'overview'
  | 'products'
  | 'categories'
  | 'orders'
  | 'tracking'
  | 'finance'
  | 'customers'
  | 'inventory'
  | 'homepage'
  | 'cms'
  | 'coupons'
  | 'settings'
  | 'users'
  | 'reports';

export function canAccessModule(role: AdminRole, mod: AdminModuleKey): boolean {
  switch (role) {
    case 'super_admin':
      return true;
    case 'admin':
      return mod !== 'users';
    case 'order_manager':
      return ['overview', 'orders', 'tracking', 'finance', 'customers', 'reports'].includes(mod);
    case 'product_manager':
      return ['overview', 'products', 'categories', 'inventory', 'homepage'].includes(mod);
    default:
      return false;
  }
}
