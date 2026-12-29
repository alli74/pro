import { authenticateAdminRequest, getHmacSecret, verifyProofToken } from '../lib/auth';
import { ensureDatabaseInitialized } from '../lib/db';
import { readMediaFromD1 } from '../lib/helpers';
import type { Env } from '../lib/types';

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params, waitUntil }) => {
  if (!env.DB) {
    return new Response('Database binding "DB" is not configured.', { status: 503 });
  }

  const rawPath = params.path;
  const segments = Array.isArray(rawPath) ? rawPath : typeof rawPath === 'string' ? [rawPath] : [];
  if (segments.length !== 2) {
    return new Response('Not found', { status: 404 });
  }

  const [folder, rawFilename] = segments;
  if (folder !== 'products' && folder !== 'proofs') {
    return new Response('Not found', { status: 404 });
  }

  let filename = '';
  try {
    filename = decodeURIComponent(rawFilename || '').trim();
  } catch {
    return new Response('Invalid file path', { status: 400 });
  }
  if (!filename || !/^[a-zA-Z0-9._-]+$/.test(filename) || filename.includes('..')) {
    return new Response('Invalid file path', { status: 400 });
  }

  const isPublicProductImage = folder === 'products';
  const cache = typeof caches !== 'undefined' ? (caches as unknown as { default?: Cache }).default : undefined;
  const cacheKey = isPublicProductImage ? new Request(request.url, { method: 'GET' }) : null;

  if (isPublicProductImage && cache && cacheKey) {
    const cached = await cache.match(cacheKey);
    if (cached) {
      return cached;
    }
  }

  await ensureDatabaseInitialized(env.DB);

  // Payment receipts contain sensitive customer financial data — require admin auth or valid HMAC-signed URL token
  if (folder === 'proofs') {
    const urlObj = new URL(request.url);
    const expParam = urlObj.searchParams.get('exp');
    const sigParam = urlObj.searchParams.get('sig');
    const secret = await getHmacSecret(env, env.DB);
    const validSigned = await verifyProofToken(filename, expParam, sigParam, secret);
    if (!validSigned) {
      const auth = await authenticateAdminRequest(request, env, env.DB, ['orders.payment_details', 'orders.approve_payment']);
      if ('error' in auth) {
        return new Response(
          JSON.stringify({ error: 'Authentication or valid signed token required to access payment receipts.' }),
          {
            status: 401,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'private, no-store',
              'X-Content-Type-Options': 'nosniff',
            },
          }
        );
      }
    }
  }

  const media = await readMediaFromD1(env.DB, `${folder}/${filename}`);
  if (!media) {
    return new Response('File not found', { status: 404 });
  }

  const body = media.bytes.buffer.slice(
    media.bytes.byteOffset,
    media.bytes.byteOffset + media.bytes.byteLength
  ) as ArrayBuffer;

  const headers: Record<string, string> = {
    'Content-Type': media.contentType || 'application/octet-stream',
    'X-Content-Type-Options': 'nosniff',
    'Content-Security-Policy': "default-src 'none'; sandbox",
    'Referrer-Policy': 'no-referrer',
    'Content-Disposition': 'inline',
    'X-App-Runtime': 'cloudflare-pages-d1',
  };

  if (isPublicProductImage) {
    headers['Cache-Control'] = 'public, max-age=31536000, immutable';
  } else {
    headers['Cache-Control'] = 'private, no-store';
    headers['X-Robots-Tag'] = 'noindex, nofollow, noarchive';
    headers['Cross-Origin-Resource-Policy'] = 'same-origin';
  }

  const response = new Response(body, { status: 200, headers });

  if (isPublicProductImage && cache && cacheKey) {
    waitUntil(cache.put(cacheKey, response.clone()));
  }

  return response;
};
