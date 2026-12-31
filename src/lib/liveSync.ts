/**
 * Real-Time Cross-Device Synchronization Engine
 *
 * Uses Server-Sent Events (/api/sync/events) when supported by the backend runtime
 * (Express/Node) AND a lightweight monotonic revision probe (GET /api/sync/version)
 * every 3 seconds when visible (works universally on Cloudflare Pages + D1 and as
 * an automatic fallback if SSE drops on mobile networks).
 *
 * Shared as a singleton across StoreContext and all Admin Dashboard modules so
 * there is only ever ONE active SSE stream and ONE lightweight poller per browser tab.
 */

import { STORE_SYNC_CHANNEL, STORE_SYNC_TS_KEY } from './localApi';

export interface SyncEventInfo {
  version: number;
  updatedAt: string;
  source: 'sse' | 'poll' | 'local-tab' | 'focus';
}

type SyncListener = (info: SyncEventInfo) => void;

const listeners = new Set<SyncListener>();
let lastKnownVersion: number | null = null;
let lastKnownUpdatedAt = '';
let sseSupported: boolean | null = null;
let eventSource: EventSource | null = null;
let sseReconnectTimer: ReturnType<typeof setTimeout> | null = null;
let sseReconnectAttempt = 0;
let pollInterval: ReturnType<typeof setInterval> | null = null;
let focusDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let broadcastChannel: BroadcastChannel | null = null;
let inflightVersionCheck: Promise<void> | null = null;
let activeStarted = false;

const POLL_INTERVAL_MS = 3000;

export function getLastKnownSyncVersion(): number {
  return lastKnownVersion ?? 0;
}

function emitSync(version: number, updatedAt: string, source: SyncEventInfo['source']): void {
  for (const listener of Array.from(listeners)) {
    try {
      listener({ version, updatedAt, source });
    } catch {
      // isolate subscriber errors
    }
  }
}

function applyServerVersion(
  nextVersion: number,
  nextUpdatedAt: string,
  source: 'sse' | 'poll' | 'focus',
  isInitialBaseline = false
): void {
  if (!Number.isFinite(nextVersion) || nextVersion <= 0) return;
  const previous = lastKnownVersion;
  lastKnownVersion = nextVersion;
  if (nextUpdatedAt) lastKnownUpdatedAt = nextUpdatedAt;
  if (isInitialBaseline || previous === null) return;
  if (nextVersion !== previous) {
    emitSync(nextVersion, nextUpdatedAt || new Date().toISOString(), source);
  }
}

async function checkServerVersion(source: 'poll' | 'focus', isInitialBaseline = false): Promise<void> {
  if (typeof window === 'undefined') return;
  if (inflightVersionCheck) return inflightVersionCheck;
  inflightVersionCheck = (async () => {
    try {
      const res = await fetch(`/api/sync/version?_ts=${Date.now()}`, {
        cache: 'no-store',
        headers: {
          'Cache-Control': 'no-cache',
          Pragma: 'no-cache',
        },
      });
      if (!res.ok) return;
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (!contentType.includes('application/json')) return;
      const data = (await res.json()) as {
        version?: number;
        updatedAt?: string;
        sseSupported?: boolean;
      };
      if (typeof data.sseSupported === 'boolean') {
        sseSupported = data.sseSupported;
        if (sseSupported && listeners.size > 0 && !eventSource) {
          connectSse();
        }
      }
      if (typeof data.version === 'number') {
        applyServerVersion(data.version, String(data.updatedAt || ''), source, isInitialBaseline);
      }
    } catch {
      // transient offline/network error — next poll or online event will recover
    } finally {
      inflightVersionCheck = null;
    }
  })();
  return inflightVersionCheck;
}

function connectSse(): void {
  if (typeof window === 'undefined' || typeof EventSource === 'undefined') return;
  if (eventSource || sseSupported !== true || listeners.size === 0) return;
  try {
    const es = new EventSource('/api/sync/events');
    eventSource = es;

    es.addEventListener('sync', (ev: MessageEvent) => {
      sseReconnectAttempt = 0;
      try {
        const data = JSON.parse(String(ev.data || '{}')) as {
          version?: number;
          updatedAt?: string;
        };
        if (typeof data.version === 'number') {
          applyServerVersion(data.version, String(data.updatedAt || ''), 'sse', lastKnownVersion === null);
        }
      } catch {
        // ignore malformed event
      }
    });

    es.onopen = () => {
      sseReconnectAttempt = 0;
    };

    es.onerror = () => {
      if (eventSource === es) {
        es.close();
        eventSource = null;
      }
      if (listeners.size === 0 || sseSupported !== true) return;
      const delay = Math.min(15000, 2000 * Math.pow(1.8, Math.min(sseReconnectAttempt, 4)));
      sseReconnectAttempt++;
      if (sseReconnectTimer) clearTimeout(sseReconnectTimer);
      sseReconnectTimer = setTimeout(() => {
        sseReconnectTimer = null;
        if (listeners.size > 0 && sseSupported === true) {
          connectSse();
        }
      }, delay);
    };
  } catch {
    eventSource = null;
  }
}

function handleLocalTabSignal(): void {
  const ver = lastKnownVersion ?? 0;
  emitSync(ver, lastKnownUpdatedAt || new Date().toISOString(), 'local-tab');
  // Re-sync our baseline version with the server so the subsequent poll/SSE doesn't double-fire
  void checkServerVersion('poll', false);
}

function scheduleImmediateVersionCheck(): void {
  if (focusDebounceTimer) clearTimeout(focusDebounceTimer);
  focusDebounceTimer = setTimeout(() => {
    focusDebounceTimer = null;
    if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
      void checkServerVersion('focus', false);
    }
  }, 220);
}

function onVisibilityChange(): void {
  if (document.visibilityState === 'visible') {
    scheduleImmediateVersionCheck();
  }
}

function onWindowFocus(): void {
  scheduleImmediateVersionCheck();
}

function onWindowOnline(): void {
  scheduleImmediateVersionCheck();
  if (sseSupported === true && !eventSource && listeners.size > 0) {
    connectSse();
  }
}

function onStorageEvent(e: StorageEvent): void {
  if (e.key === STORE_SYNC_TS_KEY) {
    handleLocalTabSignal();
  }
}

function startEngine(): void {
  if (activeStarted || typeof window === 'undefined') return;
  activeStarted = true;

  void checkServerVersion('poll', true);

  window.addEventListener('focus', onWindowFocus);
  window.addEventListener('online', onWindowOnline);
  window.addEventListener('bimmypo:db-updated', handleLocalTabSignal);
  window.addEventListener('storage', onStorageEvent);
  document.addEventListener('visibilitychange', onVisibilityChange);

  if (typeof BroadcastChannel !== 'undefined') {
    try {
      broadcastChannel = new BroadcastChannel(STORE_SYNC_CHANNEL);
      broadcastChannel.onmessage = () => handleLocalTabSignal();
    } catch {
      broadcastChannel = null;
    }
  }

  pollInterval = setInterval(() => {
    if (document.visibilityState === 'visible') {
      void checkServerVersion('poll', false);
    }
  }, POLL_INTERVAL_MS);
}

function stopEngine(): void {
  if (!activeStarted || typeof window === 'undefined') return;
  activeStarted = false;

  if (pollInterval) {
    clearInterval(pollInterval);
    pollInterval = null;
  }
  if (focusDebounceTimer) {
    clearTimeout(focusDebounceTimer);
    focusDebounceTimer = null;
  }
  if (sseReconnectTimer) {
    clearTimeout(sseReconnectTimer);
    sseReconnectTimer = null;
  }
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
  if (broadcastChannel) {
    broadcastChannel.close();
    broadcastChannel = null;
  }
  window.removeEventListener('focus', onWindowFocus);
  window.removeEventListener('online', onWindowOnline);
  window.removeEventListener('bimmypo:db-updated', handleLocalTabSignal);
  window.removeEventListener('storage', onStorageEvent);
  document.removeEventListener('visibilitychange', onVisibilityChange);
}

export function subscribeToServerSync(listener: SyncListener): () => void {
  listeners.add(listener);
  startEngine();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      stopEngine();
    }
  };
}
