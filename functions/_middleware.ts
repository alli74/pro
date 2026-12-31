import type { Env } from './lib/types';

function isLocalOrPreviewHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  return (
    h === 'localhost' ||
    h === '127.0.0.1' ||
    h === '::1' ||
    h.endsWith('.local') ||
    h.endsWith('.run.app')
  );
}

function parseSafeCanonicalOrigin(raw: string | undefined): URL | null {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (!parsed.hostname) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Canonical URL & HTTPS Enforcement Middleware (Cloudflare Pages)
 *
 * Ensures every production visitor and admin device reaches ONE canonical origin:
 * - Enforces HTTPS -> redirects HTTP to HTTPS (301)
 * - Enforces non-www -> redirects www.<domain> to <domain> (301)
 * - When CANONICAL_ORIGIN is configured (e.g. https://2bsays.com), redirects
 *   alternate hosts (such as *.pages.dev preview aliases) to CANONICAL_ORIGIN (301)
 * - Preserves full path and query string
 * - Never interferes with local dev, AI Studio preview hosts, /api/health, or
 *   non-GET/HEAD API mutations (avoids losing POST/PUT request bodies).
 */
export const onRequest: PagesFunction<Env> = async (context) => {
  const { request, env, next } = context;
  const method = request.method.toUpperCase();

  if (method !== 'GET' && method !== 'HEAD') {
    return next();
  }

  let url: URL;
  try {
    url = new URL(request.url);
  } catch {
    return next();
  }

  if (url.pathname === '/api/health' || isLocalOrPreviewHost(url.hostname)) {
    return next();
  }

  const canonical = parseSafeCanonicalOrigin(env.CANONICAL_ORIGIN);
  if (canonical) {
    const sameProtocol = url.protocol === canonical.protocol;
    const sameHost = url.host.toLowerCase() === canonical.host.toLowerCase();
    if (!sameProtocol || !sameHost) {
      const target = `${canonical.origin}${url.pathname}${url.search}`;
      return Response.redirect(target, 301);
    }
    return next();
  }

  // Fallback production hygiene when CANONICAL_ORIGIN is not explicitly set:
  // enforce HTTPS and strip www. prefix on custom domains.
  const isHttp = url.protocol === 'http:';
  const hasWww = url.hostname.toLowerCase().startsWith('www.');
  if (isHttp || hasWww) {
    const cleanHost = hasWww ? url.host.slice(4) : url.host;
    const target = `https://${cleanHost}${url.pathname}${url.search}`;
    return Response.redirect(target, 301);
  }

  return next();
};
