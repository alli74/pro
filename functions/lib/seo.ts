import type { Env, Product, StoreSettings } from './types';

export interface EdgeSeoMeta {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType?: 'website' | 'product' | 'article';
  ogImage?: string;
  robots?: string;
  lang?: 'en' | 'ar';
  hreflangs?: Array<{ hreflang: string; href: string }>;
  jsonLd?: Record<string, unknown>[];
  status?: number;
}

export function resolveSiteOrigin(requestUrl: URL, env: Env): string {
  const configured = (env.CANONICAL_ORIGIN || '').trim().replace(/\/+$/, '');
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured;
  }
  return requestUrl.origin;
}

export function isPreviewOrStagingHost(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '127.0.0.1') return true;
  if (/^ais-dev-/i.test(h) && h.endsWith('.run.app')) return true;
  if (/^[a-z0-9]{6,}\.[a-z0-9-]+\.pages\.dev$/i.test(h)) return true;
  return false;
}

export function toAbsoluteUrl(origin: string, rawPath?: string | null): string {
  const val = (rawPath || '').trim();
  if (!val) return `${origin}/src/assets/images/fig_trend_creator_base_1796463561386.jpg`;
  if (/^https?:\/\//i.test(val)) return val;
  if (val.startsWith('//')) return `https:${val}`;
  return `${origin}${val.startsWith('/') ? '' : '/'}${val}`;
}

export function escapeXml(str: string): string {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function safeJsonLd(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildOrganizationAndWebSiteJsonLd(origin: string, settings: StoreSettings): Record<string, unknown>[] {
  const storeName = settings.general.storeName || '2b SAYS';
  const logoUrl = toAbsoluteUrl(origin, settings.general.logoUrl || '/assets/aistudio/image_e5ac2ea5.png');
  const sameAs = [settings.general.instagram, settings.general.facebook, settings.general.tiktok]
    .map((u) => (u || '').trim())
    .filter((u) => /^https?:\/\//i.test(u) && !/^https?:\/\/(instagram|facebook|tiktok)\.com\/?$/i.test(u));

  const organization: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    '@id': `${origin}/#organization`,
    name: storeName,
    url: `${origin}/`,
    logo: {
      '@type': 'ImageObject',
      url: logoUrl,
    },
    description: settings.general.description || settings.seo.metaDescription,
    ...(settings.general.email ? { email: settings.general.email } : {}),
    ...(settings.general.phone ? { telephone: settings.general.phone } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
    contactPoint: [
      {
        '@type': 'ContactPoint',
        contactType: 'customer support',
        availableLanguage: ['Arabic', 'English'],
        ...(settings.general.phone ? { telephone: settings.general.phone } : {}),
        ...(settings.general.email ? { email: settings.general.email } : {}),
      },
    ],
  };

  const website: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    '@id': `${origin}/#website`,
    name: storeName,
    url: `${origin}/`,
    inLanguage: ['en', 'ar'],
    publisher: { '@id': `${origin}/#organization` },
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${origin}/shop?search={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };

  return [organization, website];
}

export function buildBreadcrumbJsonLd(
  items: Array<{ name: string; item: string }>
): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((entry, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: entry.name,
      item: entry.item,
    })),
  };
}

export function buildProductJsonLd(
  origin: string,
  product: Product,
  settings: StoreSettings
): Record<string, unknown> {
  const productUrl = `${origin}/product/${encodeURIComponent(product.slug)}`;
  const activePrice =
    product.sale_price !== null && product.sale_price < product.regular_price
      ? product.sale_price
      : product.regular_price;

  const images = Array.from(
    new Set(
      [product.main_image, ...(product.images || []).map((i) => i.image_url)]
        .filter(Boolean)
        .map((img) => toAbsoluteUrl(origin, img))
    )
  );

  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    '@id': `${productUrl}#product`,
    name: product.name,
    sku: product.sku,
    description: product.full_description || product.short_description,
    url: productUrl,
    image: images,
    brand: {
      '@type': 'Brand',
      name: settings.general.storeName || '2b SAYS',
    },
    ...(product.category_name ? { category: product.category_name } : {}),
    ...(product.materials ? { material: product.materials } : {}),
    ...(product.reviews_count && product.reviews_count > 0 && product.average_rating && product.average_rating > 0
      ? {
          aggregateRating: {
            '@type': 'AggregateRating',
            ratingValue: Number(product.average_rating.toFixed(1)),
            reviewCount: product.reviews_count,
            bestRating: 5,
            worstRating: 1,
          },
        }
      : {}),
    offers: {
      '@type': 'Offer',
      url: productUrl,
      priceCurrency: 'EGP',
      price: Number(activePrice.toFixed(2)),
      availability:
        product.stock_quantity > 0
          ? 'https://schema.org/InStock'
          : 'https://schema.org/OutOfStock',
      itemCondition: 'https://schema.org/NewCondition',
      seller: {
        '@type': 'Organization',
        name: settings.general.storeName || '2b SAYS',
      },
    },
  };
}

export async function renderSeoHtml(
  request: Request,
  env: Env,
  meta: EdgeSeoMeta,
  fallbackNext?: () => Promise<Response>
): Promise<Response> {
  const url = new URL(request.url);
  const staging = isPreviewOrStagingHost(url.hostname);
  const effectiveRobots = staging
    ? 'noindex, nofollow, noarchive'
    : meta.robots || 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';

  let baseRes: Response | null = null;
  if (env.ASSETS) {
    baseRes = await env.ASSETS.fetch(new Request(new URL('/', url.origin).toString()));
    if (baseRes.status >= 300 && baseRes.status < 400) {
      const loc = baseRes.headers.get('location');
      if (loc) {
        baseRes = await env.ASSETS.fetch(new Request(new URL(loc, url.origin).toString()));
      }
    }
  } else if (fallbackNext) {
    baseRes = await fallbackNext();
  }

  if (!baseRes) {
    return new Response('Storefront HTML shell unavailable.', { status: meta.status || 500 });
  }

  const ogImageAbs = toAbsoluteUrl(resolveSiteOrigin(url, env), meta.ogImage);
  const gscToken = (env.GSC_VERIFICATION || '').trim();
  const bingToken = (env.BING_VERIFICATION || '').trim();

  const hreflangTags = (meta.hreflangs || [])
    .map((h) => `<link rel="alternate" hreflang="${escapeXml(h.hreflang)}" href="${escapeXml(h.href)}" />`)
    .join('\n    ');

  const ldScripts = (meta.jsonLd || [])
    .map((schema) => `<script type="application/ld+json" data-edge-seo="true">${safeJsonLd(schema)}</script>`)
    .join('\n    ');

  const verificationTags = [
    gscToken ? `<meta name="google-site-verification" content="${escapeXml(gscToken)}" />` : '',
    bingToken ? `<meta name="msvalidate.01" content="${escapeXml(bingToken)}" />` : '',
  ]
    .filter(Boolean)
    .join('\n    ');

  const rewriter = new HTMLRewriter()
    .on('html', {
      element(el) {
        if (meta.lang === 'ar') {
          el.setAttribute('lang', 'ar');
          el.setAttribute('dir', 'rtl');
        } else if (meta.lang === 'en') {
          el.setAttribute('lang', 'en');
          el.setAttribute('dir', 'ltr');
        }
      },
    })
    .on('title', {
      element(el) {
        el.setInnerContent(meta.title);
      },
    })
    .on('meta[name="description"]', {
      element(el) {
        el.setAttribute('content', meta.description);
      },
    })
    .on('meta[name="robots"]', {
      element(el) {
        el.setAttribute('content', effectiveRobots);
      },
    })
    .on('link[rel="canonical"]', {
      element(el) {
        el.setAttribute('href', meta.canonicalUrl);
      },
    })
    .on('meta[property="og:title"]', {
      element(el) {
        el.setAttribute('content', meta.title);
      },
    })
    .on('meta[property="og:description"]', {
      element(el) {
        el.setAttribute('content', meta.description);
      },
    })
    .on('meta[property="og:type"]', {
      element(el) {
        el.setAttribute('content', meta.ogType || 'website');
      },
    })
    .on('meta[property="og:url"]', {
      element(el) {
        el.setAttribute('content', meta.canonicalUrl);
      },
    })
    .on('meta[property="og:image"]', {
      element(el) {
        el.setAttribute('content', ogImageAbs);
      },
    })
    .on('meta[name="twitter:title"]', {
      element(el) {
        el.setAttribute('content', meta.title);
      },
    })
    .on('meta[name="twitter:description"]', {
      element(el) {
        el.setAttribute('content', meta.description);
      },
    })
    .on('meta[name="twitter:image"]', {
      element(el) {
        el.setAttribute('content', ogImageAbs);
      },
    })
    .on('head', {
      element(el) {
        const extra = [hreflangTags, verificationTags, ldScripts].filter(Boolean).join('\n    ');
        if (extra) {
          el.append(`\n    ${extra}\n  `, { html: true });
        }
      },
    });

  const transformed = rewriter.transform(baseRes);
  const headers = new Headers(transformed.headers);
  headers.set('Content-Type', 'text/html; charset=utf-8');
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  headers.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
  headers.set('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  if (staging || (meta.status && meta.status >= 400)) {
    headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive');
    headers.set('Cache-Control', 'no-store');
  } else {
    headers.set('Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=600');
  }

  return new Response(transformed.body, {
    status: meta.status || 200,
    headers,
  });
}
