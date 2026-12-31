/**
 * Central Server API Transport Layer
 *
 * All storefront and admin dashboard reads/writes go strictly to the single
 * centralized backend database (Express server or Cloudflare Pages Functions + D1).
 *
 * Browser localStorage is NEVER used as a fallback database. Only ephemeral UI
 * preferences (cart, wishlist, language) live in browser storage, and a tiny
 * timestamp pulse (STORE_SYNC_TS_KEY) + BroadcastChannel are used strictly to
 * wake up other open tabs in the same browser after a confirmed server write.
 */

export const DB_STORAGE_KEY = '13playx_local_db_v1';
export const STORE_SYNC_CHANNEL = 'bimmypo_store_sync_v1';
export const STORE_SYNC_TS_KEY = 'bimmypo_store_sync_ts_v1';

export type BackendRuntime =
  | 'express-node'
  | 'cloudflare-pages-d1'
  | 'cloudflare-pages-missing-db';

const KNOWN_SERVER_RUNTIMES = new Set<BackendRuntime>([
  'express-node',
  'cloudflare-pages-d1',
  'cloudflare-pages-missing-db',
]);

let detectedRuntime: BackendRuntime | null = null;
let inflightProbe: Promise<BackendRuntime | null> | null = null;

// Clean up any legacy browser-local DB residue from earlier versions so no device
// retains stale local data that could be confused with the central database.
if (typeof window !== 'undefined') {
  try {
    localStorage.removeItem(DB_STORAGE_KEY);
  } catch {
    // ignore storage restrictions
  }
}

export function getDetectedBackendRuntime(): BackendRuntime | null {
  return detectedRuntime;
}

export function broadcastDbChange(): void {
  if (typeof window === 'undefined') return;
  const ts = String(Date.now());
  try {
    localStorage.setItem(STORE_SYNC_TS_KEY, ts);
  } catch {
    // ignore storage restrictions
  }
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      const ch = new BroadcastChannel(STORE_SYNC_CHANNEL);
      ch.postMessage({ type: 'db-updated', ts });
      ch.close();
    }
  } catch {
    // ignore BroadcastChannel restrictions
  }
  try {
    window.dispatchEvent(new CustomEvent('bimmypo:db-updated', { detail: { ts } }));
  } catch {
    // ignore event errors
  }
}

function jsonErrorResponse(payload: Record<string, unknown>, status: number): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

function isRetryableStatus(status: number): boolean {
  return status === 502 || status === 503 || status === 504;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function probeBackendRuntime(force = false): Promise<BackendRuntime | null> {
  if (typeof window === 'undefined') return null;
  if (!force && detectedRuntime) return detectedRuntime;
  if (!inflightProbe) {
    inflightProbe = (async () => {
      try {
        const res = await fetch('/api/health', { cache: 'no-store' });
        const runtimeHeader = (
          res.headers.get('X-App-Runtime') ||
          res.headers.get('X-Bimmypo-Runtime') ||
          res.headers.get('X-13PlayX-Runtime') ||
          ''
        ).trim() as BackendRuntime;
        if (runtimeHeader && KNOWN_SERVER_RUNTIMES.has(runtimeHeader)) {
          detectedRuntime = runtimeHeader;
          return runtimeHeader;
        }
        const contentType = res.headers.get('content-type') || '';
        if (contentType.includes('application/json')) {
          const payload = (await res.clone().json().catch(() => null)) as
            | { ok?: boolean; runtime?: string }
            | null;
          if (payload?.runtime && KNOWN_SERVER_RUNTIMES.has(payload.runtime as BackendRuntime)) {
            detectedRuntime = payload.runtime as BackendRuntime;
            return detectedRuntime;
          }
        }
        return null;
      } catch {
        return null;
      } finally {
        inflightProbe = null;
      }
    })();
  }
  return inflightProbe;
}

export async function apiFetch(input: string, init?: RequestInit): Promise<Response> {
  const origin = typeof window !== 'undefined' ? window.location.origin : 'http://localhost';
  const urlObj = new URL(input, origin);
  if (!urlObj.pathname.startsWith('/api/')) {
    return fetch(input, init);
  }

  const method = (init?.method || 'GET').toUpperCase();
  const isSafeRead = method === 'GET' || method === 'HEAD';
  const isMutating = !isSafeRead;
  const isSyncVersionProbe = urlObj.pathname === '/api/sync/version';

  // Automatic retry with backoff on safe read requests only (never blindly retry
  // mutating writes so we never duplicate orders or overwrite concurrent edits).
  const retryDelays = isSafeRead && !isSyncVersionProbe ? [350, 900] : [];
  let lastError: unknown = null;

  for (let attempt = 0; attempt <= retryDelays.length; attempt++) {
    try {
      const response = await fetch(input, { cache: 'no-store', ...init });

      const runtimeHeader = (
        response.headers.get('X-App-Runtime') ||
        response.headers.get('X-Bimmypo-Runtime') ||
        ''
      ).trim() as BackendRuntime;
      if (runtimeHeader && KNOWN_SERVER_RUNTIMES.has(runtimeHeader)) {
        detectedRuntime = runtimeHeader;
      }

      // Detect misconfigured static-only hosting returning HTML 404/200 for /api/* routes
      const contentType = (response.headers.get('content-type') || '').toLowerCase();
      if (
        (response.status === 404 || response.status === 405 || response.status === 200) &&
        contentType.includes('text/html')
      ) {
        return jsonErrorResponse(
          {
            error:
              'Central backend API is not reachable on this host (received HTML instead of JSON). Your changes were NOT saved. Ensure this domain is routed to the live backend server or Cloudflare Pages Functions + D1.',
            code: 'BACKEND_MISCONFIGURED',
          },
          503
        );
      }

      if (isSafeRead && isRetryableStatus(response.status) && attempt < retryDelays.length) {
        await sleep(retryDelays[attempt]);
        continue;
      }

      if (response.ok && isMutating) {
        broadcastDbChange();
      }
      return response;
    } catch (err) {
      lastError = err;
      if (attempt < retryDelays.length) {
        await sleep(retryDelays[attempt]);
        continue;
      }
    }
  }

  const detail = lastError instanceof Error ? lastError.message : 'Network error';
  return jsonErrorResponse(
    {
      error: isMutating
        ? 'Unable to reach the central server database. Your changes were NOT saved. Please check your connection and try again.'
        : 'Unable to reach the central server database. Please check your connection and reload.',
      code: 'BACKEND_UNREACHABLE',
      detail,
    },
    503
  );
}
