import {
  getLocalizedCategoryText,
  getLocalizedCmsPage,
  getLocalizedProductText,
  getLocalizedStoreSettingText,
  type Lang,
} from '../i18n';
import { DEFAULT_STORE_SETTINGS } from '../lib/localStoreSeed';
import type { Category, CmsPage, Product, StoreSettings } from '../types';

export interface RouteSeoInput {
  route: string;
  lang: Lang;
  loading: boolean;
  settings: StoreSettings | null;
  categories: Category[];
  products: Product[];
  cmsPages: Array<Pick<CmsPage, 'slug' | 'title' | 'subtitle'>>;
}

function getCanonicalOrigin(): string {
  const envOrigin = (import.meta.env.VITE_CANONICAL_ORIGIN as string | undefined)?.trim().replace(/\/+$/, '');
  if (envOrigin && /^https?:\/\//i.test(envOrigin)) {
    return envOrigin;
  }
  return window.location.origin;
}

export function isStagingOrPreviewHostname(hostname: string): boolean {
  const h = hostname.toLowerCase();
  if (h === 'localhost' || h === '127.0.0.1') return true;
  if (/^ais-dev-/i.test(h) && h.endsWith('.run.app')) return true;
  if (/^[a-z0-9]{6,}\.[a-z0-9-]+\.pages\.dev$/i.test(h)) return true;
  return false;
}

function toAbsUrl(origin: string, rawPath?: string | null): string {
  const val = (rawPath || '').trim();
  if (!val) return `${origin}/src/assets/images/fig_trend_creator_base_1796463561386.jpg`;
  if (/^https?:\/\//i.test(val)) return val;
  if (val.startsWith('//')) return `https:${val}`;
  return `${origin}${val.startsWith('/') ? '' : '/'}${val}`;
}

function upsertMeta(selector: string, attrs: Record<string, string>, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    Object.entries(attrs).forEach(([k, v]) => el!.setAttribute(k, v));
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLink(rel: string, href: string, extraAttrs?: Record<string, string>) {
  const selector = extraAttrs?.hreflang
    ? `link[rel="${rel}"][hreflang="${extraAttrs.hreflang}"]`
    : `link[rel="${rel}"]`;
  let el = document.head.querySelector<HTMLLinkElement>(selector);
  if (!el) {
    el = document.createElement('link');
    el.setAttribute('rel', rel);
    if (extraAttrs) {
      Object.entries(extraAttrs).forEach(([k, v]) => el!.setAttribute(k, v));
    }
    document.head.appendChild(el);
  }
  el.setAttribute('href', href);
}

function clearDynamicSeoLinksAndSchemas() {
  document.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach((el) => el.remove());
  document.head
    .querySelectorAll('script[type="application/ld+json"][data-client-seo="true"], script[type="application/ld+json"][data-edge-seo="true"], script[type="application/ld+json"][data-static-seo="true"]')
    .forEach((el) => el.remove());
}

function injectJsonLdSchemas(schemas: Record<string, unknown>[]) {
  schemas.forEach((schema) => {
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.setAttribute('data-client-seo', 'true');
    script.textContent = JSON.stringify(schema);
    document.head.appendChild(script);
  });
}

export function getPolicyFaqItems(
  slug: string,
  lang: Lang,
  settings?: StoreSettings | null
): Array<{ question: string; answer: string }> {
  const storeName = settings?.general?.storeName || '2b SAYS';
  const phone = settings?.general?.phone || '01554941515';
  const freeThreshold = settings?.shipping?.freeShippingThreshold ?? 4000;
  const customDelivery =
    settings?.shipping?.deliveryEstimate?.trim() &&
    settings.shipping.deliveryEstimate.trim() !== DEFAULT_STORE_SETTINGS.shipping.deliveryEstimate.trim()
      ? getLocalizedStoreSettingText('deliveryEstimate', settings.shipping.deliveryEstimate.trim(), lang)
      : null;

  if (slug === 'shipping-policy') {
    if (lang === 'ar') {
      return [
        {
          question: 'كم تستغرق مدة الشحن والتوصيل داخل مصر؟',
          answer:
            customDelivery ||
            'تستغرق مدة التجهيز والتوصيل من 8 إلى 10 أيام عمل لجميع محافظات مصر لأن كل قطعة تُصنع وتُجهز خصيصًا عند الطلب.',
        },
        ...(freeThreshold > 0
          ? [
              {
                question: `متى أحصل على شحن مجاني في ${storeName}؟`,
                answer: `الطلبات فوق ${freeThreshold.toLocaleString()} ج.م تحصل على شحن مجاني لجميع المحافظات.`,
              },
            ]
          : []),
      ];
    }
    return [
      {
        question: 'How long does production and shipping take across Egypt?',
        answer:
          customDelivery ||
          'Production and nationwide delivery across Egypt take 8 to 10 business days because every item is custom-made to order.',
      },
      ...(freeThreshold > 0
        ? [
            {
              question: 'When do orders qualify for free shipping?',
              answer: `Orders over ${freeThreshold.toLocaleString()} EGP automatically qualify for free shipping across Egypt.`,
            },
          ]
        : []),
    ];
  }

  if (slug === 'return-policy') {
    if (lang === 'ar') {
      return [
        {
          question: 'ماذا أفعل إذا وصل المنتج تالفًا أثناء الشحن؟',
          answer: `تواصل معنا عبر واتساب على الرقم ${phone} خلال 48 ساعة من الاستلام مع صور واضحة للطرد والقطعة ليتم استبدالها أو رد المبلغ.`,
        },
        {
          question: 'ما هي شروط الاستبدال والاسترجاع؟',
          answer: 'يشترط للاسترجاع أو الاستبدال أن يكون المنتج غير مستخدم وفي عبوته الأصلية.',
        },
      ];
    }
    return [
      {
        question: 'What happens if a figurine arrives damaged during transit?',
        answer: `Contact us on WhatsApp at ${phone} within 48 hours of delivery with clear photos to arrange a prompt replacement or refund.`,
      },
      {
        question: 'What are the conditions for returns or exchanges?',
        answer: 'Returned items must be unused and kept inside their original protective packaging.',
      },
    ];
  }

  return [];
}

export function applyRouteSeo({
  route,
  lang,
  loading,
  settings,
  categories,
  products,
  cmsPages,
}: RouteSeoInput) {
  const origin = getCanonicalOrigin();
  const isStaging = isStagingOrPreviewHostname(window.location.hostname);
  const [rawPathname, rawSearch = ''] = route.split('?');
  const pathname = rawPathname || '/';
  const sp = new URLSearchParams(rawSearch);

  const storeName = settings?.general?.storeName || '2b SAYS';
  const defaultOgImg = toAbsUrl(
    origin,
    settings?.seo?.ogImage || '/src/assets/images/fig_trend_creator_base_1796463561386.jpg'
  );
  const logoUrl = toAbsUrl(origin, settings?.general?.logoUrl || '/assets/aistudio/image_e5ac2ea5.png');

  const gscVerification = (import.meta.env.VITE_GSC_VERIFICATION as string | undefined)?.trim();
  const bingVerification = (import.meta.env.VITE_BING_VERIFICATION as string | undefined)?.trim();
  if (gscVerification) {
    upsertMeta('meta[name="google-site-verification"]', { name: 'google-site-verification' }, gscVerification);
  }
  if (bingVerification) {
    upsertMeta('meta[name="msvalidate.01"]', { name: 'msvalidate.01' }, bingVerification);
  }

  const sameAs = [settings?.general?.instagram, settings?.general?.facebook, settings?.general?.tiktok]
    .map((u) => (u || '').trim())
    .filter((u) => /^https?:\/\//i.test(u) && !/^https?:\/\/(instagram|facebook|tiktok)\.com\/?$/i.test(u));

  const organizationSchema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': ['Store', 'Organization'],
    '@id': `${origin}/#organization`,
    name: storeName,
    url: `${origin}/`,
    logo: { '@type': 'ImageObject', url: logoUrl },
    description:
      settings?.general?.description &&
      settings.general.description.trim() !== DEFAULT_STORE_SETTINGS.general.description.trim()
        ? settings.general.description
        : lang === 'ar'
        ? settings?.general?.description ||
          'استوديو 2b SAYS لمجسمات الشخصيات المصرية المرسومة يدويًا على قواعد بلاستيكية صوتية وميداليات الأبطال ثلاثية الأبعاد، تُصنع خصيصًا عند الطلب.'
        : 'Hand-painted Egyptian comedy figurines on plastic audio speaker bases and 3D superhero keychains crafted to order by 2b SAYS — Toys & Games.',
    priceRange: 'EGP 165 - EGP 1890',
    currenciesAccepted: 'EGP',
    paymentAccepted: 'WhatsApp Order Confirmation',
    areaServed: { '@type': 'Country', name: 'Egypt' },
    ...(settings?.general?.email ? { email: settings.general.email } : {}),
    ...(settings?.general?.phone ? { telephone: settings.general.phone } : {}),
    ...(sameAs.length > 0 ? { sameAs } : {}),
  };

  const websiteSchema: Record<string, unknown> = {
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

  const hasCustomMetaTitle =
    Boolean(settings?.seo?.metaTitle?.trim()) &&
    settings?.seo?.metaTitle.trim() !== DEFAULT_STORE_SETTINGS.seo.metaTitle.trim();
  const hasCustomMetaDescription =
    Boolean(settings?.seo?.metaDescription?.trim()) &&
    settings?.seo?.metaDescription.trim() !== DEFAULT_STORE_SETTINGS.seo.metaDescription.trim();

  let title = hasCustomMetaTitle
    ? settings!.seo.metaTitle
    : lang === 'ar'
    ? settings?.seo?.metaTitle || `${storeName} | مجسمات مصرية بالصوت وميداليات 3D`
    : `${storeName} | Custom Voice Figurines & 3D Keychains`;
  let description = hasCustomMetaDescription
    ? settings!.seo.metaDescription
    : lang === 'ar'
    ? settings?.seo?.metaDescription ||
      'تسوق مجسمات الشخصيات المصرية المرسومة يدويًا على قواعد بلاستيكية صوتية وميداليات الأبطال ثلاثية الأبعاد من 2b SAYS، مع توصيل إلى جميع محافظات مصر.'
    : 'Shop hand-painted Egyptian comedy figurines on plastic audio speaker bases and 3D superhero keychains from 2b SAYS — Toys & Games, delivered across Egypt.';
  let canonicalUrl = `${origin}/`;
  let ogType: 'website' | 'product' | 'article' = 'website';
  let ogImage = defaultOgImg;
  let robots = isStaging
    ? 'noindex, nofollow, noarchive'
    : 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1';
  let includeHreflang = true;
  const schemas: Record<string, unknown>[] = [];

  // Route-by-route SEO computation
  if (pathname === '/admin' || pathname.startsWith('/admin/')) {
    title = lang === 'ar' ? `لوحة الإدارة | ${storeName}` : `Admin Portal | ${storeName}`;
    description =
      lang === 'ar'
        ? `بوابة الإدارة الخاصة بمتجر ${storeName}.`
        : `Private administration portal for ${storeName}.`;
    canonicalUrl = `${origin}/admin`;
    robots = 'noindex, nofollow, noarchive';
    includeHreflang = false;
  } else if (
    pathname === '/checkout' ||
    pathname === '/wishlist' ||
    pathname === '/track-order' ||
    pathname.startsWith('/order-confirmation/')
  ) {
    if (pathname === '/checkout') {
      title = lang === 'ar' ? `إتمام الطلب | ${storeName}` : `Checkout | ${storeName}`;
      description = lang === 'ar' ? 'أكمل طلبك من 2b SAYS بسهولة.' : 'Complete your 2b SAYS order securely.';
    } else if (pathname === '/wishlist') {
      title = lang === 'ar' ? `قائمة المفضلة | ${storeName}` : `Saved Wishlist | ${storeName}`;
      description = lang === 'ar' ? 'المجسمات المحفوظة في قائمتك المفضلة.' : 'Your saved 2b SAYS figurines and keychains.';
    } else if (pathname === '/track-order') {
      title = lang === 'ar' ? `تتبع الطلب | ${storeName}` : `Track Your Order | ${storeName}`;
      description = lang === 'ar' ? 'تتبع حالة طلبك وشحنتك من 2b SAYS.' : 'Check live order preparation and shipping progress.';
    } else {
      title = lang === 'ar' ? `تأكيد الطلب | ${storeName}` : `Order Confirmation | ${storeName}`;
      description = lang === 'ar' ? 'تفاصيل ومرجع طلبك في 2b SAYS.' : 'Your 2b SAYS order summary and reference.';
    }
    canonicalUrl = `${origin}${pathname}`;
    robots = 'noindex, nofollow, noarchive';
    includeHreflang = false;
  } else if (pathname === '/' || pathname === '') {
    canonicalUrl = `${origin}/`;
    schemas.push(organizationSchema, websiteSchema, {
      '@context': 'https://schema.org',
      '@type': 'WebPage',
      '@id': `${canonicalUrl}#webpage`,
      url: canonicalUrl,
      name: title,
      description,
      inLanguage: lang,
      isPartOf: { '@id': `${origin}/#website` },
    });
  } else if (pathname === '/shop') {
    const catSlug = (sp.get('category') || '').trim();
    const catObj = catSlug ? categories.find((c) => c.slug === catSlug) : undefined;
    const localizedCat = catObj
      ? getLocalizedCategoryText(catObj.slug, catObj.name, catObj.description, lang, {
          name_en: catObj.name_en,
          description_en: catObj.description_en,
        })
      : null;

    const hasFacetParams = Boolean(
      sp.get('search')?.trim() ||
        sp.get('minPrice')?.trim() ||
        sp.get('maxPrice')?.trim() ||
        sp.get('inStock')?.trim() ||
        sp.get('sort')?.trim() ||
        sp.get('isNew')?.trim() ||
        sp.get('isBestSeller')?.trim() ||
        sp.get('onSale')?.trim()
    );

    canonicalUrl = catSlug ? `${origin}/shop?category=${encodeURIComponent(catSlug)}` : `${origin}/shop`;

    if (localizedCat) {
      title = `${localizedCat.name} | ${storeName}`;
      description =
        localizedCat.description ||
        (lang === 'ar'
          ? `تصفح تشكيلة ${localizedCat.name} من ${storeName} بتفاصيل مرسومة يدويًا.`
          : `Explore ${localizedCat.name} figurines and accessories from ${storeName}.`);
      if (catObj?.image_url) ogImage = toAbsUrl(origin, catObj.image_url);
    } else {
      title = lang === 'ar' ? `كل المنتجات | ${storeName}` : `Catalog | ${storeName}`;
      description =
        lang === 'ar'
          ? 'تصفح جميع مجسمات الشخصيات المصرية المرسومة يدويًا بقاعدة صوتية وميداليات الأبطال ثلاثية الأبعاد من 2b SAYS.'
          : 'Browse all hand-painted Egyptian voice figurines and 3D superhero keychains from 2b SAYS — Toys & Games.';
    }

    if (hasFacetParams && !isStaging) {
      robots = 'noindex, follow';
    }

    const filteredForSchema = (catSlug
      ? products.filter((p) => p.category_slug === catSlug)
      : products
    ).slice(0, 24);

    schemas.push(
      {
        '@context': 'https://schema.org',
        '@type': 'CollectionPage',
        '@id': `${canonicalUrl}#collection`,
        url: canonicalUrl,
        name: title,
        description,
        inLanguage: lang,
        mainEntity: {
          '@type': 'ItemList',
          numberOfItems: filteredForSchema.length,
          itemListElement: filteredForSchema.map((p, idx) => {
            const locProd = getLocalizedProductText(p, lang);
            return {
              '@type': 'ListItem',
              position: idx + 1,
              url: `${origin}/product/${encodeURIComponent(p.slug)}`,
              name: locProd.name,
              ...(p.main_image ? { image: toAbsUrl(origin, p.main_image) } : {}),
            };
          }),
        },
      },
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: lang === 'ar' ? 'الرئيسية' : 'Home', item: `${origin}/` },
          { '@type': 'ListItem', position: 2, name: lang === 'ar' ? 'المنتجات' : 'Catalog', item: `${origin}/shop` },
          ...(localizedCat
            ? [{ '@type': 'ListItem', position: 3, name: localizedCat.name, item: canonicalUrl }]
            : []),
        ],
      }
    );
  } else if (pathname.startsWith('/product/')) {
    const slug = decodeURIComponent(pathname.slice('/product/'.length)).trim();
    const product = products.find((p) => p.slug === slug);

    if (product) {
      const locProd = getLocalizedProductText(product, lang);
      const locCat = product.category_name
        ? getLocalizedCategoryText(product.category_slug || '', product.category_name, '', lang).name
        : undefined;
      canonicalUrl = `${origin}/product/${encodeURIComponent(product.slug)}`;
      title = `${locProd.name} | ${storeName}`;
      description = (locProd.short_description || locProd.full_description || description).slice(0, 160);
      ogType = 'product';
      ogImage = toAbsUrl(origin, product.main_image || product.images?.[0]?.image_url);

      const activePrice =
        product.sale_price !== null && product.sale_price < product.regular_price
          ? product.sale_price
          : product.regular_price;
      const imageList = Array.from(
        new Set(
          [product.main_image, ...(product.images || []).map((i) => i.image_url)]
            .filter(Boolean)
            .map((img) => toAbsUrl(origin, img))
        )
      );

      schemas.push(
        {
          '@context': 'https://schema.org',
          '@type': 'Product',
          '@id': `${canonicalUrl}#product`,
          name: locProd.name,
          sku: product.sku,
          description: locProd.full_description || locProd.short_description,
          url: canonicalUrl,
          image: imageList,
          brand: { '@type': 'Brand', name: storeName },
          ...(locCat ? { category: locCat } : {}),
          ...(locProd.materials ? { material: locProd.materials } : {}),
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
            url: canonicalUrl,
            priceCurrency: 'EGP',
            price: Number(activePrice.toFixed(2)),
            availability:
              product.stock_quantity > 0
                ? 'https://schema.org/InStock'
                : 'https://schema.org/OutOfStock',
            itemCondition: 'https://schema.org/NewCondition',
            seller: { '@type': 'Organization', name: storeName },
          },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: lang === 'ar' ? 'الرئيسية' : 'Home', item: `${origin}/` },
            { '@type': 'ListItem', position: 2, name: lang === 'ar' ? 'المنتجات' : 'Catalog', item: `${origin}/shop` },
            ...(locCat && product.category_slug
              ? [
                  {
                    '@type': 'ListItem',
                    position: 3,
                    name: locCat,
                    item: `${origin}/shop?category=${encodeURIComponent(product.category_slug)}`,
                  },
                  { '@type': 'ListItem', position: 4, name: locProd.name, item: canonicalUrl },
                ]
              : [{ '@type': 'ListItem', position: 3, name: locProd.name, item: canonicalUrl }]),
          ],
        }
      );
    } else if (!loading) {
      title = lang === 'ar' ? `المنتج غير موجود | ${storeName}` : `Product Not Found | ${storeName}`;
      description = lang === 'ar' ? 'تعذر العثور على هذا المنتج.' : 'The requested product could not be found.';
      canonicalUrl = `${origin}${pathname}`;
      robots = 'noindex, nofollow';
      includeHreflang = false;
    }
  } else if (pathname.startsWith('/page/')) {
    const slug = decodeURIComponent(pathname.slice('/page/'.length)).trim();
    const cmsSummary = cmsPages.find((p) => p.slug === slug);

    if (cmsSummary) {
      const localized = getLocalizedCmsPage(
        {
          slug: cmsSummary.slug,
          title: cmsSummary.title,
          title_en: (cmsSummary as CmsPage).title_en,
          subtitle: cmsSummary.subtitle,
          subtitle_en: (cmsSummary as CmsPage).subtitle_en,
          body_markdown: '',
        },
        lang
      );
      canonicalUrl = `${origin}/page/${encodeURIComponent(slug)}`;
      title = `${localized.title} | ${storeName}`;
      description = (localized.subtitle || description).slice(0, 160);
      ogType = 'article';

      const pageType =
        slug === 'about-us' ? 'AboutPage' : slug === 'contact-us' ? 'ContactPage' : 'WebPage';
      schemas.push(
        {
          '@context': 'https://schema.org',
          '@type': pageType,
          '@id': `${canonicalUrl}#webpage`,
          url: canonicalUrl,
          name: localized.title,
          description,
          inLanguage: lang,
          isPartOf: { '@id': `${origin}/#website` },
        },
        {
          '@context': 'https://schema.org',
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: lang === 'ar' ? 'الرئيسية' : 'Home', item: `${origin}/` },
            { '@type': 'ListItem', position: 2, name: localized.title, item: canonicalUrl },
          ],
        }
      );

      const faqItems = getPolicyFaqItems(slug, lang, settings);
      if (faqItems.length > 0) {
        schemas.push({
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: faqItems.map((item) => ({
            '@type': 'Question',
            name: item.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: item.answer,
            },
          })),
        });
      }
    } else if (!loading) {
      title = lang === 'ar' ? `الصفحة غير موجودة | ${storeName}` : `Page Not Found | ${storeName}`;
      description = lang === 'ar' ? 'الصفحة المطلوبة غير متوفرة.' : 'The requested page could not be found.';
      canonicalUrl = `${origin}${pathname}`;
      robots = 'noindex, nofollow';
      includeHreflang = false;
    }
  } else {
    // Unknown 404 route
    title = lang === 'ar' ? `الصفحة غير موجودة (404) | ${storeName}` : `404 Page Not Found | ${storeName}`;
    description =
      lang === 'ar' ? 'الرابط الذي طلبته غير متاح في متجر 2b SAYS.' : 'The requested page could not be found on 2b SAYS.';
    canonicalUrl = `${origin}${pathname}`;
    robots = 'noindex, nofollow';
    includeHreflang = false;
  }

  // Apply tags to <head>
  document.title = title;
  upsertMeta('meta[name="description"]', { name: 'description' }, description);
  upsertMeta('meta[name="robots"]', { name: 'robots' }, robots);
  upsertLink('canonical', canonicalUrl);

  upsertMeta('meta[property="og:site_name"]', { property: 'og:site_name' }, storeName);
  upsertMeta('meta[property="og:title"]', { property: 'og:title' }, title);
  upsertMeta('meta[property="og:description"]', { property: 'og:description' }, description);
  upsertMeta('meta[property="og:type"]', { property: 'og:type' }, ogType);
  upsertMeta('meta[property="og:url"]', { property: 'og:url' }, canonicalUrl);
  upsertMeta('meta[property="og:image"]', { property: 'og:image' }, ogImage);
  upsertMeta('meta[property="og:locale"]', { property: 'og:locale' }, lang === 'ar' ? 'ar_EG' : 'en_US');

  upsertMeta('meta[name="twitter:card"]', { name: 'twitter:card' }, 'summary_large_image');
  upsertMeta('meta[name="twitter:title"]', { name: 'twitter:title' }, title);
  upsertMeta('meta[name="twitter:description"]', { name: 'twitter:description' }, description);
  upsertMeta('meta[name="twitter:image"]', { name: 'twitter:image' }, ogImage);

  clearDynamicSeoLinksAndSchemas();

  if (includeHreflang) {
    const sep = canonicalUrl.includes('?') ? '&' : '?';
    upsertLink('alternate', `${canonicalUrl}${sep}lang=en`, { hreflang: 'en' });
    upsertLink('alternate', `${canonicalUrl}${sep}lang=ar`, { hreflang: 'ar' });
    upsertLink('alternate', canonicalUrl, { hreflang: 'x-default' });
  }

  if (schemas.length > 0) {
    injectJsonLdSchemas(schemas);
  }
}
