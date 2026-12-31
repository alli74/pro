import { ensureDatabaseInitialized } from './lib/db';
import { getEdgeCachedResponse, putEdgeCachedResponse } from './lib/helpers';
import { escapeXml, isPreviewOrStagingHost, resolveSiteOrigin, toAbsoluteUrl } from './lib/seo';
import type { Env } from './lib/types';

function toIsoDate(value?: string | null): string {
  if (!value) return new Date().toISOString().slice(0, 10);
  const parsed = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  if (Number.isNaN(parsed.getTime())) return new Date().toISOString().slice(0, 10);
  return parsed.toISOString();
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env, waitUntil }) => {
  const url = new URL(request.url);
  const origin = resolveSiteOrigin(url, env);
  const todayIso = new Date().toISOString().slice(0, 10);

  if (isPreviewOrStagingHost(url.hostname)) {
    return new Response(
      '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"></urlset>',
      {
        status: 200,
        headers: {
          'Content-Type': 'application/xml; charset=utf-8',
          'Cache-Control': 'no-store',
          'X-Robots-Tag': 'noindex, nofollow, noarchive',
        },
      }
    );
  }

  const cached = await getEdgeCachedResponse(url.toString());
  if (cached) return cached;

  let categories: Array<{ slug: string; name: string }> = [];
  let products: Array<{ slug: string; name: string; main_image: string; updated_at: string }> = [];
  let cmsPages: Array<{ slug: string; title: string; updated_at: string }> = [];

  if (env.DB) {
    try {
      await ensureDatabaseInitialized(env.DB);
      const [catsRes, prodsRes, cmsRes] = await env.DB.batch([
        env.DB.prepare('SELECT slug, name FROM categories WHERE is_visible = 1 ORDER BY sort_order ASC, id ASC'),
        env.DB.prepare(
          `SELECT p.slug, p.name, p.main_image, p.updated_at
           FROM products p
           LEFT JOIN categories c ON c.id = p.category_id
           WHERE p.status = 'published' AND (c.id IS NULL OR c.is_visible = 1)
           ORDER BY p.updated_at DESC, p.id DESC`
        ),
        env.DB.prepare('SELECT slug, title, updated_at FROM cms_pages ORDER BY slug ASC'),
      ]);
      categories = (catsRes.results || []) as Array<{ slug: string; name: string }>;
      products = (prodsRes.results || []) as Array<{
        slug: string;
        name: string;
        main_image: string;
        updated_at: string;
      }>;
      cmsPages = (cmsRes.results || []) as Array<{ slug: string; title: string; updated_at: string }>;
    } catch {
      // Fall back cleanly to static routes if DB query temporarily unavailable
    }
  }

  const entries: string[] = [];

  const pushUrl = (
    loc: string,
    lastmod: string,
    changefreq: 'daily' | 'weekly' | 'monthly',
    priority: string,
    image?: { url: string; title: string }
  ) => {
    const imgBlock = image?.url
      ? `\n    <image:image>\n      <image:loc>${escapeXml(image.url)}</image:loc>\n      <image:title>${escapeXml(image.title)}</image:title>\n    </image:image>`
      : '';

    entries.push(
      `  <url>\n    <loc>${escapeXml(loc)}</loc>\n    <lastmod>${escapeXml(lastmod)}</lastmod>\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>${imgBlock}\n  </url>`
    );
  };

  pushUrl(`${origin}/`, todayIso, 'daily', '1.0', {
    url: toAbsoluteUrl(origin, '/src/assets/images/fig_trend_creator_base_1796463561386.jpg'),
    title: '2b SAYS — Toys & Games | Egyptian Comedy Audio Figures & 3D Keychains',
  });

  pushUrl(`${origin}/shop`, todayIso, 'daily', '0.9');

  for (const cat of categories) {
    if (!cat.slug) continue;
    pushUrl(`${origin}/shop?category=${encodeURIComponent(cat.slug)}`, todayIso, 'weekly', '0.85');
  }

  for (const product of products) {
    if (!product.slug) continue;
    pushUrl(
      `${origin}/product/${encodeURIComponent(product.slug)}`,
      toIsoDate(product.updated_at),
      'weekly',
      '0.8',
      product.main_image
        ? { url: toAbsoluteUrl(origin, product.main_image), title: product.name }
        : undefined
    );
  }

  for (const page of cmsPages) {
    if (!page.slug) continue;
    pushUrl(
      `${origin}/page/${encodeURIComponent(page.slug)}`,
      toIsoDate(page.updated_at),
      'monthly',
      '0.6'
    );
  }

  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n');

  const response = new Response(xml, {
    status: 200,
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=300, s-maxage=3600',
      'X-Content-Type-Options': 'nosniff',
    },
  });

  putEdgeCachedResponse(url.toString(), response, waitUntil);
  return response;
};
