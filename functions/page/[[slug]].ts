import { DEFAULT_STORE_SETTINGS, ensureDatabaseInitialized } from '../lib/db';
import { getEdgeCachedResponse, getStoreSettings, putEdgeCachedResponse } from '../lib/helpers';
import { buildBreadcrumbJsonLd, isPreviewOrStagingHost, renderSeoHtml, resolveSiteOrigin } from '../lib/seo';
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
        title: isAr ? 'الصفحة غير موجودة | 2b SAYS' : 'Page Not Found | 2b SAYS',
        description: isAr ? 'الصفحة المطلوبة غير متوفرة.' : 'The requested page could not be found.',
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

  const page = await env.DB.prepare(
    'SELECT slug, title, subtitle, body_markdown, hero_image_url, updated_at FROM cms_pages WHERE slug = ?'
  )
    .bind(slug)
    .first<{
      slug: string;
      title: string;
      subtitle: string;
      body_markdown: string;
      hero_image_url: string;
      updated_at: string;
    }>();

  if (!page) {
    return renderSeoHtml(
      request,
      env,
      {
        title: isAr ? 'الصفحة غير موجودة | 2b SAYS' : 'Page Not Found | 2b SAYS',
        description: isAr ? 'الصفحة المطلوبة غير متوفرة.' : 'The requested page could not be found.',
        canonicalUrl: `${origin}${url.pathname}`,
        robots: 'noindex, nofollow',
        lang: langParam,
        status: 404,
      },
      next
    );
  }

  const canonicalUrl = `${origin}/page/${encodeURIComponent(page.slug)}`;
  const description = (page.subtitle || page.body_markdown || settings.seo.metaDescription)
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 160);
  const title = `${page.title} | ${settings.general.storeName || '2b SAYS'}`;
  const schemaType =
    page.slug === 'about-us' ? 'AboutPage' : page.slug === 'contact-us' ? 'ContactPage' : 'WebPage';

  const pageSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': schemaType,
    '@id': `${canonicalUrl}#webpage`,
    url: canonicalUrl,
    name: page.title,
    description,
    inLanguage: isAr ? 'ar' : 'en',
    isPartOf: { '@id': `${origin}/#website` },
  };

  const breadcrumbs = [
    { name: isAr ? 'الرئيسية' : 'Home', item: `${origin}/` },
    { name: page.title, item: canonicalUrl },
  ];

  const response = await renderSeoHtml(
    request,
    env,
    {
      title,
      description,
      canonicalUrl,
      ogType: 'article',
      ogImage: page.hero_image_url || settings.seo.ogImage,
      lang: langParam,
      hreflangs: [
        { hreflang: 'en', href: `${canonicalUrl}?lang=en` },
        { hreflang: 'ar', href: `${canonicalUrl}?lang=ar` },
        { hreflang: 'x-default', href: canonicalUrl },
      ],
      jsonLd: [pageSchema, buildBreadcrumbJsonLd(breadcrumbs)],
    },
    next
  );

  if (!isStaging && response.status === 200) {
    putEdgeCachedResponse(url.toString(), response, waitUntil);
  }
  return response;
};
