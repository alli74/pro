import { DEFAULT_STORE_SETTINGS, ensureDatabaseInitialized } from '../lib/db';
import { getEdgeCachedResponse, getStoreSettings, hydrateProduct, putEdgeCachedResponse } from '../lib/helpers';
import {
  buildBreadcrumbJsonLd,
  buildProductJsonLd,
  isPreviewOrStagingHost,
  renderSeoHtml,
  resolveSiteOrigin,
} from '../lib/seo';
import type { Env } from '../lib/types';

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params, next, waitUntil }) => {
  const url = new URL(request.url);
  const isStaging = isPreviewOrStagingHost(url.hostname);
  if (!isStaging) {
    const cached = await getEdgeCachedResponse(url.toString());
    if (cached) return cached;
  }

  const origin = resolveSiteOrigin(url, env);
  const langParam = url.searchParams.get('lang') === 'ar' ? 'ar' : 'en';
  const isAr = langParam === 'ar';

  const rawSlug = params.slug;
  const segments = Array.isArray(rawSlug) ? rawSlug : typeof rawSlug === 'string' ? [rawSlug] : [];
  let slug = '';
  if (segments.length === 1) {
    try {
      slug = decodeURIComponent(segments[0]).trim();
    } catch {
      slug = '';
    }
  }

  if (!slug || !env.DB) {
    return renderSeoHtml(
      request,
      env,
      {
        title: isAr ? 'المنتج غير موجود | 2b SAYS' : 'Product Not Found | 2b SAYS',
        description: isAr ? 'تعذر العثور على المنتج المطلوب.' : 'The requested collectible could not be found.',
        canonicalUrl: `${origin}${url.pathname}`,
        robots: 'noindex, nofollow',
        lang: langParam,
        status: 404,
      },
      next
    );
  }

  await ensureDatabaseInitialized(env.DB);
  const settings = await getStoreSettings(env.DB).catch(() => DEFAULT_STORE_SETTINGS);

  const row = await env.DB.prepare(
    `SELECT p.*, c.name as category_name, c.slug as category_slug
     FROM products p
     LEFT JOIN categories c ON c.id = p.category_id
     WHERE p.slug = ? AND p.status = 'published'`
  )
    .bind(slug)
    .first<Record<string, unknown>>();

  if (!row) {
    return renderSeoHtml(
      request,
      env,
      {
        title: isAr ? 'المنتج غير موجود | 2b SAYS' : 'Product Not Found | 2b SAYS',
        description: isAr
          ? 'قد يكون هذا المنتج مخفيًا أو غير متاح حاليًا في متجر 2b SAYS.'
          : 'This collectible may have been hidden or removed from the 2b SAYS catalog.',
        canonicalUrl: `${origin}${url.pathname}`,
        robots: 'noindex, nofollow',
        lang: langParam,
        status: 404,
      },
      next
    );
  }

  const product = await hydrateProduct(env.DB, row);
  const canonicalUrl = `${origin}/product/${encodeURIComponent(product.slug)}`;
  const description = (product.short_description || product.full_description || settings.seo.metaDescription).slice(0, 160);
  const title = `${product.name} | ${settings.general.storeName || '2b SAYS'}`;

  const breadcrumbs = [
    { name: isAr ? 'الرئيسية' : 'Home', item: `${origin}/` },
    { name: isAr ? 'المنتجات' : 'Catalog', item: `${origin}/shop` },
    ...(product.category_name && product.category_slug
      ? [{ name: product.category_name, item: `${origin}/shop?category=${encodeURIComponent(product.category_slug)}` }]
      : []),
    { name: product.name, item: canonicalUrl },
  ];

  const response = await renderSeoHtml(
    request,
    env,
    {
      title,
      description,
      canonicalUrl,
      ogType: 'product',
      ogImage: product.main_image || product.images?.[0]?.image_url || settings.seo.ogImage,
      lang: langParam,
      hreflangs: [
        { hreflang: 'en', href: `${canonicalUrl}?lang=en` },
        { hreflang: 'ar', href: `${canonicalUrl}?lang=ar` },
        { hreflang: 'x-default', href: canonicalUrl },
      ],
      jsonLd: [buildProductJsonLd(origin, product, settings), buildBreadcrumbJsonLd(breadcrumbs)],
    },
    next
  );

  if (!isStaging && response.status === 200) {
    putEdgeCachedResponse(url.toString(), response, waitUntil);
  }
  return response;
};
