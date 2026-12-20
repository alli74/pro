import { DEFAULT_STORE_SETTINGS, ensureDatabaseInitialized } from './lib/db';
import { getEdgeCachedResponse, getStoreSettings, putEdgeCachedResponse } from './lib/helpers';
import {
  buildOrganizationAndWebSiteJsonLd,
  isPreviewOrStagingHost,
  renderSeoHtml,
  resolveSiteOrigin,
} from './lib/seo';
import type { Env } from './lib/types';

export const onRequestGet: PagesFunction<Env> = async ({ request, env, next, waitUntil }) => {
  const url = new URL(request.url);
  const isStaging = isPreviewOrStagingHost(url.hostname);
  if (!isStaging) {
    const cached = await getEdgeCachedResponse(url.toString());
    if (cached) return cached;
  }

  const origin = resolveSiteOrigin(url, env);
  const langParam = url.searchParams.get('lang') === 'ar' ? 'ar' : 'en';

  let settings = DEFAULT_STORE_SETTINGS;
  if (env.DB) {
    try {
      await ensureDatabaseInitialized(env.DB);
      settings = await getStoreSettings(env.DB);
    } catch {
      settings = DEFAULT_STORE_SETTINGS;
    }
  }

  const isAr = langParam === 'ar';
  const title = isAr
    ? settings.seo.metaTitle || '2b SAYS | مجسمات مصرية تريند بالصوت وميداليات 3D'
    : '2b SAYS — Toys & Games | Trending Egyptian Comedy Figures & 3D Keychains';
  const description = isAr
    ? settings.seo.metaDescription || DEFAULT_STORE_SETTINGS.seo.metaDescription
    : 'Shop hand-painted Egyptian comedy figurines on plastic audio speaker bases and 3D superhero keychains from 2b SAYS Studio with nationwide Egypt delivery.';

  const canonicalUrl = `${origin}/`;
  const [orgSchema, siteSchema] = buildOrganizationAndWebSiteJsonLd(origin, settings);

  const webPageSchema = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    '@id': `${canonicalUrl}#webpage`,
    url: canonicalUrl,
    name: title,
    description,
    isPartOf: { '@id': `${origin}/#website` },
    about: { '@id': `${origin}/#organization` },
    inLanguage: isAr ? 'ar' : 'en',
  };

  const response = await renderSeoHtml(
    request,
    env,
    {
      title,
      description,
      canonicalUrl,
      ogType: 'website',
      ogImage: settings.seo.ogImage || '/src/assets/images/fig_trend_creator_base_1796463561386.jpg',
      lang: langParam,
      hreflangs: [
        { hreflang: 'en', href: `${origin}/?lang=en` },
        { hreflang: 'ar', href: `${origin}/?lang=ar` },
        { hreflang: 'x-default', href: `${origin}/` },
      ],
      jsonLd: [orgSchema, siteSchema, webPageSchema],
    },
    next
  );

  if (!isStaging && response.status === 200) {
    putEdgeCachedResponse(url.toString(), response, waitUntil);
  }
  return response;
};
