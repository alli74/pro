import { DEFAULT_STORE_SETTINGS, ensureDatabaseInitialized } from './lib/db';
import { getEdgeCachedResponse, getStoreSettings, putEdgeCachedResponse } from './lib/helpers';
import {
  buildBreadcrumbJsonLd,
  isPreviewOrStagingHost,
  renderSeoHtml,
  resolveSiteOrigin,
  toAbsoluteUrl,
} from './lib/seo';
import type { Env } from './lib/types';

export const onRequestGet: PagesFunction<Env> = async ({ request, env, next, waitUntil }) => {
  const url = new URL(request.url);
  const origin = resolveSiteOrigin(url, env);
  const langParam = url.searchParams.get('lang') === 'ar' ? 'ar' : 'en';
  const isAr = langParam === 'ar';

  const categorySlug = (url.searchParams.get('category') || '').trim();
  const hasFacetedQuery = Boolean(
    url.searchParams.get('search')?.trim() ||
      url.searchParams.get('minPrice')?.trim() ||
      url.searchParams.get('maxPrice')?.trim() ||
      url.searchParams.get('inStock')?.trim() ||
      url.searchParams.get('sort')?.trim() ||
      url.searchParams.get('isNew')?.trim() ||
      url.searchParams.get('isBestSeller')?.trim() ||
      url.searchParams.get('onSale')?.trim()
  );
  const canEdgeCache = !isPreviewOrStagingHost(url.hostname) && !hasFacetedQuery;
  if (canEdgeCache) {
    const cached = await getEdgeCachedResponse(url.toString());
    if (cached) return cached;
  }

  let settings = DEFAULT_STORE_SETTINGS;
  let categoryName = '';
  let categoryDescription = '';
  let categoryImage = '/src/assets/images/fig_trend_creator_base_1796463561386.jpg';
  let listedProducts: Array<{ slug: string; name: string; main_image: string }> = [];

  if (env.DB) {
    try {
      await ensureDatabaseInitialized(env.DB);
      settings = await getStoreSettings(env.DB);

      if (categorySlug) {
        const cat = await env.DB.prepare(
          'SELECT name, description, image_url FROM categories WHERE slug = ? AND is_visible = 1'
        )
          .bind(categorySlug)
          .first<{ name: string; description: string; image_url: string }>();
        if (cat) {
          categoryName = cat.name;
          categoryDescription = cat.description || '';
          if (cat.image_url) categoryImage = cat.image_url;
        }
      }

      const prodQuery = categorySlug
        ? env.DB.prepare(
            `SELECT p.slug, p.name, p.main_image
             FROM products p
             INNER JOIN categories c ON c.id = p.category_id
             WHERE p.status = 'published' AND c.slug = ?
             ORDER BY p.is_featured DESC, p.sales_count DESC
             LIMIT 24`
          ).bind(categorySlug)
        : env.DB.prepare(
            `SELECT slug, name, main_image
             FROM products
             WHERE status = 'published'
             ORDER BY is_featured DESC, sales_count DESC
             LIMIT 24`
          );
      const prodRes = await prodQuery.all<{ slug: string; name: string; main_image: string }>();
      listedProducts = prodRes.results || [];
    } catch {
      // Keep graceful defaults
    }
  }

  const canonicalPath = categorySlug ? `/shop?category=${encodeURIComponent(categorySlug)}` : '/shop';
  const canonicalUrl = `${origin}${canonicalPath}`;

  const title = categoryName
    ? `${categoryName} | ${settings.general.storeName || '2b SAYS'}`
    : isAr
    ? `المنتجات | ${settings.general.storeName || '2b SAYS'}`
    : `Collector Catalog | ${settings.general.storeName || '2b SAYS'}`;

  const description =
    categoryDescription ||
    (isAr
      ? 'تصفح جميع مجسمات الشخصيات المصرية الكوميدية بقاعدة صوتية بلاستيكية وميداليات الأبطال ثلاثية الأبعاد من 2b SAYS مع التوصيل لجميع المحافظات.'
      : 'Browse hand-painted Egyptian comedy audio figurines and 3D superhero keychains from 2b SAYS — Toys & Games.');

  const breadcrumbs = [
    { name: isAr ? 'الرئيسية' : 'Home', item: `${origin}/` },
    { name: isAr ? 'المنتجات' : 'Catalog', item: `${origin}/shop` },
    ...(categoryName ? [{ name: categoryName, item: canonicalUrl }] : []),
  ];

  const collectionSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    '@id': `${canonicalUrl}#collection`,
    url: canonicalUrl,
    name: title,
    description,
    inLanguage: isAr ? 'ar' : 'en',
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: listedProducts.length,
      itemListElement: listedProducts.map((p, idx) => ({
        '@type': 'ListItem',
        position: idx + 1,
        url: `${origin}/product/${encodeURIComponent(p.slug)}`,
        name: p.name,
        ...(p.main_image ? { image: toAbsoluteUrl(origin, p.main_image) } : {}),
      })),
    },
  };

  const sep = categorySlug ? '&' : '?';

  const response = await renderSeoHtml(
    request,
    env,
    {
      title,
      description,
      canonicalUrl,
      ogType: 'website',
      ogImage: categoryImage,
      lang: langParam,
      robots: hasFacetedQuery ? 'noindex, follow' : undefined,
      hreflangs: [
        { hreflang: 'en', href: `${origin}${canonicalPath}${sep}lang=en` },
        { hreflang: 'ar', href: `${origin}${canonicalPath}${sep}lang=ar` },
        { hreflang: 'x-default', href: canonicalUrl },
      ],
      jsonLd: [collectionSchema, buildBreadcrumbJsonLd(breadcrumbs)],
    },
    next
  );

  if (canEdgeCache && response.status === 200) {
    putEdgeCachedResponse(url.toString(), response, waitUntil);
  }
  return response;
};
