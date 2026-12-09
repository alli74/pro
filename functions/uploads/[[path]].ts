import { ensureDatabaseInitialized } from '../lib/db';
import { readMediaFromD1 } from '../lib/helpers';
import type { Env } from '../lib/types';

export const onRequestGet: PagesFunction<Env> = async ({ env, params }) => {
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

  const filename = decodeURIComponent(rawFilename || '').trim();
  if (!filename || filename.includes('/') || filename.includes('..')) {
    return new Response('Invalid file path', { status: 400 });
  }

  await ensureDatabaseInitialized(env.DB);
  const media = await readMediaFromD1(env.DB, `${folder}/${filename}`);
  if (!media) {
    return new Response('File not found', { status: 404 });
  }

  const body = media.bytes.buffer.slice(
    media.bytes.byteOffset,
    media.bytes.byteOffset + media.bytes.byteLength
  ) as ArrayBuffer;

  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': media.contentType || 'application/octet-stream',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-13PlayX-Runtime': 'cloudflare-pages-d1',
    },
  });
};
