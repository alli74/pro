import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Heart, MessageCircle, Mic, Minus, Plus, ShoppingBag, Truck, ZoomIn, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { apiFetch } from '../lib/localApi';
import { ProductCard } from '../components/ProductCard';
import { ProductReviewsSection, StarDisplay } from '../components/ProductReviewsSection';
import { ResilientImage } from '../components/ResilientImage';
import { MatchedProductThumb } from '../components/MatchedProductThumb';
import { useProductImageBackground } from '../utils/imageBgSampler';
import { getLocalizedCategoryText, getLocalizedProductText, getLocalizedStoreSettingText } from '../i18n';
import { DEFAULT_STORE_SETTINGS } from '../lib/localStoreSeed';
import { isVoiceEnabledProduct } from '../utils/productVoice';
import type { Product } from '../types';

interface VariantSizeSpec {
  scale: string;
  shortTitleAr: string;
  shortTitleEn: string;
  commercialNameAr: string;
  commercialNameEn: string;
  breadAr: string;
  breadEn: string;
  cavityAr: string;
  cavityEn: string;
  outerAr: string;
  outerEn: string;
  clearance: string;
  idealForAr: string;
  idealForEn: string;
}

const DACHSHUND_SIZE_SPECS: Record<string, VariantSizeSpec> = {
  '-SM': {
    scale: '1.00×',
    shortTitleAr: 'Small — فينو عادي',
    shortTitleEn: 'Small — Fino Roll',
    commercialNameAr: 'Dachshund Holder — Small Fino (فينو عادي)',
    commercialNameEn: 'Dachshund Holder — Small Fino',
    breadAr: 'عيش فينو مصري عادي/وسط (15–18 سم)',
    breadEn: 'Everyday Egyptian Fino Roll (15–18 cm)',
    cavityAr: '14.2 × 5.7 × 3.1 سم (فتحة عليا ~15.2 سم)',
    cavityEn: '14.2 × 5.7 × 3.1 cm (Top ~15.2 cm)',
    outerAr: '24.4 × 8.9 × 10.6 سم',
    outerEn: '24.4 × 8.9 × 10.6 cm',
    clearance: '0.25 mm',
    idealForAr: 'مناسب للعيش الفينو المصري اليومي وساندوتشات الأطفال.',
    idealForEn: 'Ideal for everyday Egyptian Fino rolls and kids’ sandwiches.',
  },
  '-MD': {
    scale: '1.20×',
    shortTitleAr: 'Medium — فينو جامبو',
    shortTitleEn: 'Medium — Jumbo Fino',
    commercialNameAr: 'Dachshund Holder — Medium Jumbo Fino (فينو جامبو)',
    commercialNameEn: 'Dachshund Holder — Medium Jumbo Fino',
    breadAr: 'عيش فينو هوت دوج كبير / جامبو (19–22 سم)',
    breadEn: 'Jumbo Hot Dog Bun / Sub Roll (19–22 cm)',
    cavityAr: '17.0 × 6.8 × 3.7 سم (فتحة عليا ~18.2 سم)',
    cavityEn: '17.0 × 6.8 × 3.7 cm (Top ~18.2 cm)',
    outerAr: '29.3 × 10.7 × 12.7 سم',
    outerEn: '29.3 × 10.7 × 12.7 cm',
    clearance: '0.30 mm',
    idealForAr: 'المقاس المثالي لساندوتشات الهوت دوج المشوي والصوصات الغنية.',
    idealForEn: 'Built for grilled hot dogs, sausage subs, and loaded sauces.',
  },
  '-LG': {
    scale: '1.40×',
    shortTitleAr: 'Large — باجيت طويل',
    shortTitleEn: 'Large — Long Baguette',
    commercialNameAr: 'Dachshund Holder — Large Baguette (باجيت طويل)',
    commercialNameEn: 'Dachshund Holder — Large Baguette',
    breadAr: 'عيش باجيت / فرنساوي مصري طويل (24–28 سم)',
    breadEn: 'Long Egyptian / French Baguette (24–28 cm)',
    cavityAr: '19.8 × 8.0 × 4.3 سم (فتحة عليا ~21.3 سم)',
    cavityEn: '19.8 × 8.0 × 4.3 cm (Top ~21.3 cm)',
    outerAr: '34.2 × 12.5 × 14.8 سم',
    outerEn: '34.2 × 12.5 × 14.8 cm',
    clearance: '0.35 mm',
    idealForAr: 'مصمم للعيش الباجيت والفرنساوي الطويل والساندوتشات المليانة إضافات.',
    idealForEn: 'Designed for full-length French/Egyptian baguettes packed with toppings.',
  },
};

function getVariantSizeSpec(productSlug: string, skuSuffix?: string | null, index?: number): VariantSizeSpec | null {
  if (productSlug !== 'dachshund-hotdog-holder') return null;
  const key = String(skuSuffix || '').trim().toUpperCase();
  if (key && DACHSHUND_SIZE_SPECS[key]) return DACHSHUND_SIZE_SPECS[key];
  const fallbackKeys = ['-SM', '-MD', '-LG'];
  if (typeof index === 'number' && fallbackKeys[index]) {
    return DACHSHUND_SIZE_SPECS[fallbackKeys[index]] || null;
  }
  return null;
}

export function ProductDetailPage({ slug }: { slug: string }) {
  const { products: allProducts, navigate, addToCart, toggleWishlist, isWishlisted, settings, lang, t, openWhatsappNotice, storeVersion } =
    useStore();

  const cachedMatch = useMemo(
    () => allProducts.find((p) => p.slug === slug) || null,
    [allProducts, slug]
  );

  const cachedRelated = useMemo(() => {
    if (!cachedMatch) return [];
    return allProducts
      .filter((p) => p.id !== cachedMatch.id && (p.category_id === cachedMatch.category_id || p.is_best_seller))
      .sort((a, b) => {
        const sameCatA = a.category_id === cachedMatch.category_id ? 0 : 1;
        const sameCatB = b.category_id === cachedMatch.category_id ? 0 : 1;
        if (sameCatA !== sameCatB) return sameCatA - sameCatB;
        return (b.sales_count || 0) - (a.sales_count || 0);
      })
      .slice(0, 3);
  }, [allProducts, cachedMatch]);

  const [fetchedProduct, setFetchedProduct] = useState<Product | null>(null);
  const [fetchedRelated, setFetchedRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(!cachedMatch);
  const [notFound, setNotFound] = useState(false);

  const [activeImage, setActiveImage] = useState('');
  const [zoomOpen, setZoomOpen] = useState(false);
  const [quantity, setQuantity] = useState(1);
  const [selectedVariantIdx, setSelectedVariantIdx] = useState(0);
  const [showMobileStickyBar, setShowMobileStickyBar] = useState(false);
  const [reviewSummary, setReviewSummary] = useState<{ averageRating: number; totalReviews: number }>({
    averageRating: 0,
    totalReviews: 0,
  });

  const primaryCtaRef = useRef<HTMLDivElement>(null);
  const touchStartXRef = useRef<number | null>(null);

  const handleReviewSummaryChange = useCallback(
    (summary: { averageRating: number; totalReviews: number }) => {
      setReviewSummary(summary);
    },
    []
  );

  const product = cachedMatch || fetchedProduct;
  const related = cachedMatch ? cachedRelated : fetchedRelated;

  useEffect(() => {
    if (cachedMatch) {
      setActiveImage(cachedMatch.main_image || cachedMatch.images?.[0]?.image_url || '');
      setQuantity(1);
      setSelectedVariantIdx(0);
      setLoading(false);
      setNotFound(false);
      return;
    }

    let active = true;
    const load = async () => {
      setLoading(true);
      setNotFound(false);
      try {
        const cacheBust = `?_ts=${Date.now()}`;
        const res = await apiFetch(`/api/store/products/${encodeURIComponent(slug)}${cacheBust}`, {
          cache: 'no-store',
        });
        if (!res.ok) {
          if (active) {
            setFetchedProduct(null);
            setFetchedRelated([]);
            setNotFound(true);
          }
          return;
        }
        const data = await res.json();
        if (active) {
          setFetchedProduct(data.product);
          setFetchedRelated(data.related || []);
          setActiveImage(data.product.main_image || data.product.images?.[0]?.image_url || '');
          setQuantity(1);
          setSelectedVariantIdx(0);
        }
      } catch {
        if (active) {
          setFetchedProduct(null);
          setFetchedRelated([]);
          setNotFound(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => {
      active = false;
    };
  }, [slug, cachedMatch, storeVersion]);

  // Show mobile sticky purchase bar ONLY after primary CTA scrolls out of viewport (zero duplicate CTAs on load)
  useEffect(() => {
    const el = primaryCtaRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        setShowMobileStickyBar(!entry.isIntersecting && entry.boundingClientRect.top < 0);
      },
      { threshold: 0.1 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [product?.id]);

  useEffect(() => {
    if (!zoomOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setZoomOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [zoomOpen]);

  const { handleSampled: handleActiveImageSampled, stageStyle: activeImageStageStyle } =
    useProductImageBackground(activeImage);

  if (loading) {
    return (
      <div className="store-container py-8 sm:py-10 animate-pulse grid lg:grid-cols-12 gap-8 lg:gap-10">
        <div className="lg:col-span-7 aspect-square bg-[#F4F5F7]" />
        <div className="lg:col-span-5 space-y-5">
          <div className="h-3 w-1/3 bg-neutral-200" />
          <div className="h-9 w-3/4 bg-neutral-200" />
          <div className="h-6 w-1/4 bg-neutral-200" />
          <div className="h-32 w-full bg-[#F4F5F7]" />
        </div>
      </div>
    );
  }

  if (notFound || !product) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-24 text-center">
        <h1 className="font-display text-2xl font-medium text-[#111111]">{t('productNotFound')}</h1>
        <p className="text-sm text-neutral-500 mt-2">{t('productNotFoundSub')}</p>
        <button
          type="button"
          onClick={() => navigate('/shop')}
          className="mt-6 min-h-[46px] px-7 py-2.5 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white text-[11px] uppercase tracking-[0.16em] font-medium cursor-pointer transition-colors"
        >
          {t('backToCatalog')}
        </button>
      </div>
    );
  }

  const isFlagshipCustom = product.slug === 'custom-your-figurine';
  const supportsCustomVoice = isVoiceEnabledProduct(product);
  const localizedProduct = getLocalizedProductText(product, lang);
  const localizedCatName = product.category_name
    ? getLocalizedCategoryText(product.category_slug || '', product.category_name, '', lang).name
    : isFlagshipCustom
      ? lang === 'ar'
        ? 'تصميم خاص بك'
        : 'Bespoke Studio'
      : t('collectibleFallback');

  const gallery = product.images.length > 0 ? product.images.map((im) => im.image_url) : [product.main_image].filter(Boolean);
  const activeGalleryIdx = Math.max(0, gallery.indexOf(activeImage));
  const stepGallery = (dir: -1 | 1) => {
    if (gallery.length <= 1) return;
    const nextIdx = (activeGalleryIdx + dir + gallery.length) % gallery.length;
    setActiveImage(gallery[nextIdx]);
  };

  const handleGalleryTouchStart = (e: React.TouchEvent) => {
    if (gallery.length <= 1) return;
    touchStartXRef.current = e.touches[0]?.clientX ?? null;
  };

  const handleGalleryTouchEnd = (e: React.TouchEvent) => {
    if (gallery.length <= 1 || touchStartXRef.current === null) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartXRef.current;
    const dx = endX - touchStartXRef.current;
    touchStartXRef.current = null;
    if (Math.abs(dx) < 42) return;
    const swipeNext = lang === 'ar' ? dx > 0 : dx < 0;
    stepGallery(swipeNext ? 1 : -1);
  };

  const localizedVariants = localizedProduct.variants || [];
  const selectedVariant = localizedVariants[selectedVariantIdx];
  const variantDelta = selectedVariant ? selectedVariant.price_delta : 0;
  const hasDiscount = product.sale_price !== null && product.sale_price < product.regular_price;
  const basePrice = hasDiscount ? product.sale_price! : product.regular_price;
  const finalPrice = basePrice + variantDelta;
  const regularWithDelta = product.regular_price + variantDelta;
  const discountPct = hasDiscount
    ? Math.round(((product.regular_price - product.sale_price!) / product.regular_price) * 100)
    : 0;

  const activeSku = `${product.sku}${selectedVariant?.sku_suffix || ''}`;
  const selectedSizeSpec = selectedVariant
    ? getVariantSizeSpec(product.slug, selectedVariant.sku_suffix, selectedVariantIdx)
    : null;
  const hasRichSizeSpecs =
    product.slug === 'dachshund-hotdog-holder' && localizedVariants.length > 0;

  const wishlisted = isWishlisted(product.id);
  const whatsappNumber = (settings?.payment.whatsappNumber || '201554941515').replace(/\D/g, '');
  const storeBrand = settings?.general.storeName || '2b SAYS';
  const inquiryMessage =
    lang === 'en'
      ? isFlagshipCustom
        ? [
            `Hello ${storeBrand} team,`,
            ``,
            `I would like to order the flagship Custom Voice Figurine:`,
            `• Edition: ${selectedVariant?.option_value || localizedProduct.name}`,
            `• Price: ${finalPrice.toLocaleString('en-US')} EGP`,
            ``,
            `I have my clear photo and 10-second voice note ready to share now.`,
          ].join('\n')
        : [
            `Hello ${storeBrand} team,`,
            ``,
            `I would like to inquire about this item:`,
            `• Product: ${localizedProduct.name}`,
            selectedVariant ? `• ${selectedVariant.name}: ${selectedVariant.option_value}` : '',
            `• SKU: ${activeSku}`,
            `• Price: ${finalPrice.toLocaleString('en-US')} EGP`,
            ``,
            `Could you please confirm availability and delivery details? Thank you!`,
          ]
            .filter(Boolean)
            .join('\n')
      : isFlagshipCustom
        ? [
            `أهلاً بفريق ${storeBrand}،`,
            ``,
            `حابب أطلب المنتج الرئيسي (مجسم خاص بشكلي وصوتي):`,
            `• الإصدار: ${selectedVariant?.option_value || localizedProduct.name}`,
            `• السعر: ${finalPrice.toLocaleString('en-US')} ج.م`,
            ``,
            `ومعايا الصورة الواضحة والتسجيل الصوتي (حتى 10 ثواني) جاهزين للإرسال دلوقتي.`,
          ].join('\n')
        : [
            `أهلاً بفريق ${storeBrand}،`,
            ``,
            `حابب أستفسر عن المنتج ده:`,
            `• المنتج: ${localizedProduct.name}`,
            selectedVariant ? `• ${selectedVariant.name}: ${selectedVariant.option_value}` : '',
            `• الكود: ${activeSku}`,
            `• السعر: ${finalPrice.toLocaleString('en-US')} ج.م`,
            ``,
            `يا ريت تبلغوني بتوفره وتفاصيل التوصيل، وشكراً ليكم.`,
          ]
            .filter(Boolean)
            .join('\n');
  const whatsappInquiry = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(inquiryMessage)}`;

  const handleBuyNow = () => {
    addToCart(localizedProduct, quantity, selectedVariant?.option_value, variantDelta, {
      silentNotification: true,
    });
    navigate('/checkout');
  };

  const customDeliveryEstimate =
    Boolean(settings?.shipping.deliveryEstimate?.trim()) &&
    settings?.shipping.deliveryEstimate.trim() !== DEFAULT_STORE_SETTINGS.shipping.deliveryEstimate.trim();

  const deliveryWindowText = customDeliveryEstimate
    ? getLocalizedStoreSettingText('deliveryEstimate', settings!.shipping.deliveryEstimate, lang)
    : lang === 'en'
    ? t('deliveryEstimateDefault')
    : settings?.shipping.deliveryEstimate || t('deliveryEstimateDefault');

  const spaLink = (to: string) => (e: React.MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
    e.preventDefault();
    navigate(to);
  };

  // Only list concise non-empty specification rows
  const specRows: Array<{ label: string; value: string }> = [];
  if (localizedProduct.dimensions) specRows.push({ label: t('dimensionsLabel'), value: localizedProduct.dimensions });
  if (localizedProduct.materials) specRows.push({ label: t('materialsLabel'), value: localizedProduct.materials });
  for (const sp of localizedProduct.specifications || []) {
    if (sp.label && sp.value) specRows.push(sp);
  }
  if (localizedProduct.care_info) specRows.push({ label: t('careLabel'), value: localizedProduct.care_info });

  const overviewText =
    localizedProduct.full_description && localizedProduct.full_description !== localizedProduct.short_description
      ? localizedProduct.full_description
      : '';

  return (
    <div className="store-container py-5 sm:py-9 lg:py-10 pb-24 lg:pb-16">
      {/* Breadcrumb */}
      <nav aria-label={t('aria.breadcrumb')} className="flex items-center gap-1.5 sm:gap-2 text-[11px] text-neutral-500 mb-5 sm:mb-8 overflow-x-auto no-scrollbar">
        <a href="/shop" onClick={spaLink('/shop')} className="inline-flex items-center gap-1.5 hover:text-[#111111] min-h-[36px] shrink-0 transition-colors">
          <ArrowLeft className="w-3.5 h-3.5 rtl:rotate-180 shrink-0" />
          <span>{t('catalogCrumb')}</span>
        </a>
        <span aria-hidden="true" className="text-neutral-300 shrink-0">/</span>
        {product.category_name && (
          <>
            <a
              href={`/shop?category=${encodeURIComponent(product.category_slug || '')}`}
              onClick={spaLink(`/shop?category=${encodeURIComponent(product.category_slug || '')}`)}
              className="hover:text-[#111111] min-h-[36px] inline-flex items-center shrink-0 transition-colors"
            >
              {localizedCatName}
            </a>
            <span aria-hidden="true" className="text-neutral-300 shrink-0">/</span>
          </>
        )}
        <span className="text-[#111111] font-medium truncate">{localizedProduct.name}</span>
      </nav>

      {/* Main Split: Touch-Swipe Museum Gallery + Minimalist Purchase Panel */}
      <div className="grid lg:grid-cols-12 gap-7 sm:gap-9 lg:gap-14 items-start">
        {/* Left Gallery */}
        <div className="lg:col-span-7 space-y-3 lg:sticky lg:top-24 min-w-0">
          <div
            className="relative aspect-square rounded-none border border-black/[0.06] overflow-hidden group"
            style={activeImageStageStyle}
            onTouchStart={handleGalleryTouchStart}
            onTouchEnd={handleGalleryTouchEnd}
          >
            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label={t('aria.zoomImage')}
              className="w-full h-full flex items-center justify-center cursor-zoom-in p-4 sm:p-6"
            >
              <ResilientImage
                src={activeImage}
                alt={`${localizedProduct.name}, ${localizedCatName} (${product.sku})`}
                loading="eager"
                fetchPriority="high"
                decoding="sync"
                seamless
                onBackgroundSampled={handleActiveImageSampled}
                className="w-full h-full object-contain transition-transform duration-300 ease-out group-hover:-translate-y-1"
              />
            </button>

            {gallery.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => stepGallery(-1)}
                  aria-label={lang === 'ar' ? 'الصورة السابقة' : 'Previous image'}
                  className="absolute top-1/2 -translate-y-1/2 start-2.5 sm:start-4 w-10 h-10 sm:w-11 sm:h-11 bg-white/90 border border-neutral-300 text-[#111111] hover:border-[#111111] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronLeft className="w-4 h-4 rtl:rotate-180" />
                </button>
                <button
                  type="button"
                  onClick={() => stepGallery(1)}
                  aria-label={lang === 'ar' ? 'الصورة التالية' : 'Next image'}
                  className="absolute top-1/2 -translate-y-1/2 end-2.5 sm:end-4 w-10 h-10 sm:w-11 sm:h-11 bg-white/90 border border-neutral-300 text-[#111111] hover:border-[#111111] flex items-center justify-center cursor-pointer transition-colors"
                >
                  <ChevronRight className="w-4 h-4 rtl:rotate-180" />
                </button>
                <span className="absolute bottom-3 start-3 sm:bottom-4 sm:start-4 px-2.5 py-1 bg-white/90 border border-neutral-200 text-[10px] font-mono tabular-nums text-[#111111]">
                  {activeGalleryIdx + 1} / {gallery.length}
                </span>
              </>
            )}

            <button
              type="button"
              onClick={() => setZoomOpen(true)}
              aria-label={t('aria.zoomImage')}
              className="absolute bottom-3 end-3 sm:bottom-4 sm:end-4 w-11 h-11 rounded-none bg-white/95 border border-neutral-300 flex items-center justify-center text-[#111111] hover:border-[#111111] cursor-pointer transition-colors"
            >
              <ZoomIn className="w-4 h-4" strokeWidth={1.5} />
            </button>
          </div>

          {gallery.length > 1 && (
            <div className="flex items-center gap-2 sm:gap-2.5 overflow-x-auto no-scrollbar pb-1 snap-x">
              {gallery.map((imgUrl, idx) => (
                <MatchedProductThumb
                  key={idx}
                  asButton
                  src={imgUrl}
                  alt={`${localizedProduct.name} ${idx + 1}`}
                  onClick={() => setActiveImage(imgUrl)}
                  className={`w-16 sm:w-20 lg:w-24 aspect-square p-1.5 shrink-0 snap-start rounded-none overflow-hidden border transition-colors cursor-pointer ${
                    activeImage === imgUrl
                      ? 'border-[#111111]'
                      : 'border-black/[0.06] hover:border-neutral-300'
                  }`}
                />
              ))}
            </div>
          )}
        </div>

        {/* Right Purchase Panel */}
        <div className="lg:col-span-5 space-y-6 lg:sticky lg:top-24 min-w-0">
          <div className="space-y-3 border-b border-neutral-200 pb-6">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono uppercase tracking-[0.16em] text-neutral-500">
              <span className={isFlagshipCustom ? 'text-[var(--brand-accent)] font-semibold' : ''}>
                {localizedCatName}
              </span>
              <span aria-hidden="true" className="text-neutral-300">/</span>
              <span>{activeSku}</span>
            </div>

            <h1
              className={`font-display text-[#111111] text-balance fluid-page-title ${
                lang === 'ar'
                  ? 'font-bold leading-snug'
                  : 'font-normal tracking-[-0.02em] leading-[1.12]'
              }`}
            >
              {localizedProduct.name}
            </h1>

            <a
              href="#product-reviews"
              onClick={(e) => {
                e.preventDefault();
                document.getElementById('product-reviews')?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="inline-flex items-center gap-2 min-h-[36px] text-xs text-neutral-600 hover:text-[#111111] transition-colors"
            >
              <StarDisplay rating={reviewSummary.averageRating} size="xs" />
              <span className="tabular-nums font-medium">
                {reviewSummary.totalReviews > 0
                  ? `${reviewSummary.averageRating.toFixed(1)} (${reviewSummary.totalReviews} ${
                      lang === 'ar'
                        ? reviewSummary.totalReviews === 1
                          ? 'تقييم'
                          : 'تقييمات'
                        : reviewSummary.totalReviews === 1
                        ? 'review'
                        : 'reviews'
                    })`
                  : lang === 'ar'
                  ? 'أضف أول تقييم'
                  : 'Write the first review'}
              </span>
            </a>

            {localizedProduct.short_description && (
              <p className="text-sm text-neutral-600 leading-relaxed">{localizedProduct.short_description}</p>
            )}

            <div className="pt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1 tabular-nums">
              <span className="font-editorial text-2xl sm:text-3xl font-medium text-[#111111]">
                {finalPrice.toLocaleString()} {t('currency')}
              </span>
              {hasDiscount && (
                <>
                  <span className="text-sm text-neutral-400 line-through">
                    {regularWithDelta.toLocaleString()} {t('currency')}
                  </span>
                  <span className="text-xs font-mono font-medium text-[var(--brand-accent)]">
                    -{discountPct}%
                  </span>
                </>
              )}
            </div>

            <div className="text-xs font-medium tabular-nums">
              {product.stock_quantity > product.low_stock_threshold ? (
                <span className="text-emerald-700">
                  {t('inStockCount')} ({product.stock_quantity})
                </span>
              ) : product.stock_quantity > 0 ? (
                <span className="text-[var(--brand-accent)]">
                  {t('lowStockLeft')} {product.stock_quantity}
                </span>
              ) : (
                <span className="text-red-600">{t('statusOutOfStock')}</span>
              )}
            </div>
          </div>

          {/* Variants / Interactive Size Selector */}
          {localizedVariants.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <label className="block text-[11px] uppercase tracking-[0.14em] text-neutral-500">
                  {localizedVariants[0].name}:{' '}
                  <span className="text-[#111111] font-semibold">{selectedVariant?.option_value}</span>
                </label>
                {hasRichSizeSpecs && (
                  <span className="text-[11px] text-neutral-500">
                    {lang === 'ar' ? 'اختر المقاس لعرض الأبعاد والسعر' : 'Select a size for dimensions & price'}
                  </span>
                )}
              </div>

              {hasRichSizeSpecs ? (
                <div className="grid grid-cols-1 gap-2">
                  {localizedVariants.map((v, idx) => {
                    const spec = getVariantSizeSpec(product.slug, v.sku_suffix, idx);
                    const variantPrice = basePrice + v.price_delta;
                    const isSelected = selectedVariantIdx === idx;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => setSelectedVariantIdx(idx)}
                        className={`w-full text-start px-4 py-3 rounded-none border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#111111] text-white border-[#111111]'
                            : 'bg-white text-[#111111] border-neutral-300 hover:border-[#111111]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 space-y-0.5">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-xs sm:text-[13px] font-semibold">
                                {spec ? (lang === 'ar' ? spec.shortTitleAr : spec.shortTitleEn) : v.option_value}
                              </span>
                              {spec && (
                                <span
                                  className={`text-[10px] font-mono ${
                                    isSelected ? 'text-white/75' : 'text-neutral-500'
                                  }`}
                                >
                                  ({spec.scale})
                                </span>
                              )}
                            </div>
                            {spec && (
                              <p
                                className={`text-[11px] leading-snug ${
                                  isSelected ? 'text-white/80' : 'text-neutral-500'
                                }`}
                              >
                                {lang === 'ar' ? spec.breadAr : spec.breadEn}
                              </p>
                            )}
                          </div>
                          <div className="shrink-0 text-end tabular-nums">
                            <span className="block text-sm font-semibold">
                              {variantPrice.toLocaleString()} {t('currency')}
                            </span>
                            {spec && (
                              <span
                                className={`block text-[10px] font-mono mt-0.5 ${
                                  isSelected ? 'text-white/70' : 'text-neutral-400'
                                }`}
                              >
                                {lang === 'ar' ? spec.outerAr : spec.outerEn}
                              </span>
                            )}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {localizedVariants.map((v, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setSelectedVariantIdx(idx)}
                      className={`min-h-[44px] px-4 py-2 rounded-none text-xs font-medium border transition-colors cursor-pointer ${
                        selectedVariantIdx === idx
                          ? 'bg-[#111111] text-white border-[#111111]'
                          : 'bg-white text-[#111111] border-neutral-300 hover:border-[#111111]'
                      }`}
                    >
                      {v.option_value}
                      {v.price_delta !== 0 && ` (${v.price_delta > 0 ? '+' : ''}${v.price_delta} ${t('currency')})`}
                    </button>
                  ))}
                </div>
              )}

              {/* Live Per-Size Detailed Specification Card */}
              {selectedSizeSpec && (
                <div className="bg-[#F7F8FA] border border-neutral-200 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-neutral-200">
                    <div>
                      <p className="text-[10px] font-mono uppercase tracking-[0.16em] text-[var(--brand-accent)] font-semibold">
                        {lang === 'ar' ? 'تفاصيل المقاس المختار' : 'SELECTED SIZE SPECS'} · {selectedSizeSpec.scale}
                      </p>
                      <p className="text-xs sm:text-[13px] font-semibold text-[#111111] mt-0.5">
                        {lang === 'ar' ? selectedSizeSpec.commercialNameAr : selectedSizeSpec.commercialNameEn}
                      </p>
                    </div>
                    <span className="font-editorial text-lg font-semibold text-[#111111] tabular-nums">
                      {finalPrice.toLocaleString()} {t('currency')}
                    </span>
                  </div>

                  <p className="text-xs text-neutral-600 leading-relaxed">
                    {lang === 'ar' ? selectedSizeSpec.idealForAr : selectedSizeSpec.idealForEn}
                  </p>

                  <div className="divide-y divide-neutral-200/80 border-t border-neutral-200/80 text-xs">
                    <div className="py-2 flex items-start justify-between gap-3">
                      <span className="text-neutral-500 shrink-0">
                        {lang === 'ar' ? 'نوع العيش المناسب' : 'Suitable Bread'}
                      </span>
                      <span className="font-medium text-[#111111] text-end">
                        {lang === 'ar' ? selectedSizeSpec.breadAr : selectedSizeSpec.breadEn}
                      </span>
                    </div>
                    <div className="py-2 flex items-start justify-between gap-3">
                      <span className="text-neutral-500 shrink-0">
                        {lang === 'ar' ? 'أبعاد التجويف الداخلي' : 'Inner Cavity (L × W × D)'}
                      </span>
                      <span className="font-medium text-[#111111] text-end tabular-nums">
                        {lang === 'ar' ? selectedSizeSpec.cavityAr : selectedSizeSpec.cavityEn}
                      </span>
                    </div>
                    <div className="py-2 flex items-start justify-between gap-3">
                      <span className="text-neutral-500 shrink-0">
                        {lang === 'ar' ? 'الأبعاد الخارجية للمجسم' : 'Outer Dimensions (L × W × H)'}
                      </span>
                      <span className="font-medium text-[#111111] text-end tabular-nums">
                        {lang === 'ar' ? selectedSizeSpec.outerAr : selectedSizeSpec.outerEn}
                      </span>
                    </div>
                    <div className="py-2 flex items-start justify-between gap-3">
                      <span className="text-neutral-500 shrink-0">
                        {lang === 'ar' ? 'تخلوص الكونيكتورز' : 'Connector Clearance'}
                      </span>
                      <span className="font-mono font-medium text-[#111111] text-end tabular-nums" dir="ltr">
                        {selectedSizeSpec.clearance}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Flagship Bespoke Sculpting Canvas Guide */}
          {isFlagshipCustom && (
            <div className="bg-[#F7F8FA] border border-neutral-200/90 p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[var(--brand-accent)] font-semibold">
                  {lang === 'ar' ? 'قالب خاص يُنحت بشكلك' : 'BESPOKE LIKENESS CANVAS'}
                </span>
                <span className="text-[10px] font-mono text-neutral-400">
                  {lang === 'ar' ? 'استوديو 2b SAYS' : '2b SAYS STUDIO'}
                </span>
              </div>
              <p className="text-xs text-neutral-600 leading-relaxed">
                {lang === 'ar'
                  ? 'الشكل المصمت المعروض يوضح القالب الفني للمجسم؛ وعند طلبك ننحت عليه ملامحك وملابسك وتفاصيلك بدقة مع صوتك الخاص (بحد أقصى 10 ثواني) على القاعدة البلاستيكية الصوتية.'
                  : 'The solid sculptural form shown represents your blank studio canvas — we hand-sculpt your exact facial likeness, hair, and outfit onto this signature piece with your custom voice recording (up to 10 seconds) inside the plastic audio base.'}
              </p>
              <div className="grid grid-cols-1 min-[400px]:grid-cols-3 gap-2.5 sm:gap-3 pt-2.5 border-t border-neutral-200/90">
                {(lang === 'ar'
                  ? [
                      { n: '01', label: 'أرسل صورتك على واتساب' },
                      { n: '02', label: 'أرسل تسجيلك الصوتي (10 ثواني)' },
                      { n: '03', label: 'نحت يدوي خلال 8–10 أيام' },
                    ]
                  : [
                      { n: '01', label: 'Send Photo on WhatsApp' },
                      { n: '02', label: 'Send Voice Note (10s max)' },
                      { n: '03', label: 'Hand-Sculpted in 8–10d' },
                    ]
                ).map((step) => (
                  <div key={step.n} className="min-w-0 flex min-[400px]:block items-baseline gap-2">
                    <span className="block text-[10px] font-mono font-semibold text-[var(--brand-accent)] shrink-0">
                      {step.n}
                    </span>
                    <span className="mt-0.5 block text-[11px] font-medium text-[#111111] leading-snug">
                      {step.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quantity & Actions (Responsive wrap on <400px so Add to Cart is never crushed) */}
          <div ref={primaryCtaRef} className="space-y-2.5">
            <div className="flex flex-wrap min-[400px]:flex-nowrap items-center gap-2.5">
              <div className="inline-flex items-center border border-neutral-300 h-12 bg-white shrink-0">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  aria-label={t('aria.decreaseQty')}
                  className="w-11 h-full flex items-center justify-center text-[#111111] hover:bg-neutral-100 cursor-pointer"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-9 text-center text-sm font-mono text-[#111111] tabular-nums">{quantity}</span>
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.min(Math.max(1, product.stock_quantity), q + 1))}
                  disabled={quantity >= product.stock_quantity}
                  aria-label={t('aria.increaseQty')}
                  className="w-11 h-full flex items-center justify-center text-[#111111] hover:bg-neutral-100 disabled:opacity-40 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={() => toggleWishlist(product.id)}
                aria-label={t('navWishlist')}
                className={`min-[400px]:order-3 w-12 h-12 rounded-none border flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  wishlisted
                    ? 'bg-[#111111] border-[#111111] text-white'
                    : 'bg-white border-neutral-300 text-[#111111] hover:border-[#111111]'
                }`}
              >
                <Heart className={`w-4 h-4 ${wishlisted ? 'fill-current' : ''}`} strokeWidth={1.5} />
              </button>

              <button
                type="button"
                disabled={product.stock_quantity <= 0}
                onClick={() => addToCart(localizedProduct, quantity, selectedVariant?.option_value, variantDelta)}
                className={`basis-full min-[400px]:basis-auto min-[400px]:flex-1 min-[400px]:order-2 min-h-[48px] px-5 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white disabled:opacity-40 cursor-pointer inline-flex items-center justify-center gap-2 transition-studio ${
                  lang === 'ar'
                    ? 'text-xs font-semibold'
                    : 'text-[11px] uppercase tracking-[0.18em] font-medium'
                }`}
              >
                <ShoppingBag className="w-4 h-4 shrink-0" strokeWidth={1.6} />
                <span>{product.stock_quantity > 0 ? t('addToCart') : t('statusOutOfStock')}</span>
              </button>
            </div>

            <button
              type="button"
              disabled={product.stock_quantity <= 0}
              onClick={handleBuyNow}
              className={`w-full min-h-[48px] px-6 rounded-none text-white disabled:opacity-40 cursor-pointer transition-studio hover:brightness-95 ${
                lang === 'ar'
                  ? 'text-xs font-semibold'
                  : 'text-[11px] uppercase tracking-[0.18em] font-medium'
              }`}
              style={{ background: 'var(--brand-gradient)' }}
            >
              {t('buyNow')}
            </button>

            <button
              type="button"
              onClick={() => {
                if (isFlagshipCustom && product.stock_quantity > 0) {
                  addToCart(localizedProduct, quantity, selectedVariant?.option_value, variantDelta, {
                    silentNotification: true,
                  });
                  navigate('/checkout?method=whatsapp');
                  return;
                }
                openWhatsappNotice({
                  url: whatsappInquiry,
                  totalAmount: finalPrice * quantity,
                  productName: localizedProduct.name,
                  hasVoiceProduct: supportsCustomVoice,
                });
              }}
              className="w-full min-h-[48px] px-4 sm:px-5 py-3 rounded-none border border-[#111111] bg-white text-xs sm:text-sm font-medium text-[#111111] hover:bg-[#111111] hover:text-white flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <MessageCircle className="w-4 h-4 shrink-0" strokeWidth={1.5} />
              <span>
                {isFlagshipCustom
                  ? lang === 'ar'
                    ? 'أرسل صورتك وصوتك على واتساب'
                    : 'Send Your Photo & Voice on WhatsApp'
                  : t('askWhatsapp')}
              </span>
            </button>
          </div>

          {/* Minimalist Hairline Trust Details */}
          <div className="border-y border-neutral-200 divide-y divide-neutral-200 text-xs text-neutral-600">
            {supportsCustomVoice && (
              <div className="py-3.5 flex items-center gap-3">
                <Mic className="w-4 h-4 text-[var(--brand-accent)] shrink-0" strokeWidth={1.5} />
                <span>
                  {lang === 'ar'
                    ? 'مدة التسجيل الصوتي المخصص: 10 ثواني فقط.'
                    : 'Custom voice recording duration: 10 seconds max.'}
                </span>
              </div>
            )}
            <div className="py-3.5 flex items-center gap-3">
              <Check className="w-4 h-4 text-[#111111] shrink-0" strokeWidth={1.5} />
              <span>{supportsCustomVoice ? t('customOrderHint') : t('accessoryOrderHint')}</span>
            </div>
            <div className="py-3.5 flex items-center gap-3">
              <Truck className="w-4 h-4 text-[#111111] shrink-0" strokeWidth={1.5} />
              <span>{deliveryWindowText}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Editorial Overview + Specs */}
      {(overviewText || specRows.length > 0) && (
        <div className="mt-12 sm:mt-16 border-t border-neutral-200 pt-8 sm:pt-10 grid lg:grid-cols-12 gap-8 sm:gap-10 items-start">
          {overviewText && (
            <div className={`${specRows.length > 0 ? 'lg:col-span-6' : 'lg:col-span-8'} space-y-3`}>
              <h2 className="text-[11px] font-mono uppercase tracking-[0.2em] text-neutral-400">
                {t('tabDescription')}
              </h2>
              <p className="text-sm sm:text-[15px] text-neutral-600 leading-relaxed whitespace-pre-line">
                {overviewText}
              </p>
            </div>
          )}

          {specRows.length > 0 && (
            <div className={overviewText ? 'lg:col-span-6' : 'lg:col-span-8'}>
              <h2 className="text-[11px] font-mono uppercase tracking-[0.2em] text-neutral-400 mb-4">
                {t('tabSpecs')}
              </h2>
              <div className="divide-y divide-neutral-200 border-y border-neutral-200 text-xs sm:text-sm bg-white">
                {specRows.map((row, idx) => (
                  <div key={idx} className="grid grid-cols-1 min-[400px]:grid-cols-3 py-3 sm:py-3.5 gap-1 min-[400px]:gap-4">
                    <span className="font-medium text-neutral-500">{row.label}</span>
                    <span className="min-[400px]:col-span-2 text-[#111111] tabular-nums">{row.value}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Customer Reviews & Ratings */}
      <ProductReviewsSection
        productSlug={product.slug}
        productName={localizedProduct.name}
        supportsVoice={supportsCustomVoice}
        onSummaryChange={handleReviewSummaryChange}
      />

      {/* Related Products */}
      {related.length > 0 && (
        <div className="mt-14 sm:mt-16 pt-8 sm:pt-10 border-t border-neutral-200">
          <p className="text-[10px] font-mono uppercase tracking-[0.22em] text-neutral-400 mb-1">
            {lang === 'ar' ? 'قد يعجبك أيضًا' : 'COMPLETE THE COLLECTION'}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-normal text-[#111111] mb-6 sm:mb-8">{t('youMayAlsoLike')}</h2>
          <div className="grid grid-cols-2 md:grid-cols-3 gap-x-3 sm:gap-x-6 gap-y-6 sm:gap-y-10">
            {related.map((rel) => (
              <ProductCard key={rel.id} product={rel} />
            ))}
          </div>
        </div>
      )}

      {/* Context-Aware Mobile Thumb-Zone Sticky Purchase Bar (only appears after scrolling past primary CTA) */}
      <div
        aria-hidden={!showMobileStickyBar}
        className={`lg:hidden hide-on-short-landscape fixed inset-x-0 bottom-0 z-30 bg-white/95 backdrop-blur-md border-t border-neutral-200 px-4 pt-2.5 pb-safe transition-transform duration-200 ease-out ${
          showMobileStickyBar ? 'translate-y-0' : 'translate-y-full pointer-events-none'
        }`}
      >
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-3">
          <div className="min-w-0 tabular-nums">
            <p className="text-[11px] text-neutral-500 truncate">
              {localizedProduct.name}
              {selectedVariant ? ` · ${selectedVariant.option_value}` : ''}
            </p>
            <p className="text-sm font-semibold text-[#111111]">
              {finalPrice.toLocaleString()} {t('currency')}
            </p>
          </div>
          <button
            type="button"
            disabled={product.stock_quantity <= 0}
            tabIndex={showMobileStickyBar ? 0 : -1}
            onClick={() => addToCart(localizedProduct, quantity, selectedVariant?.option_value, variantDelta)}
            className="min-h-[44px] px-4 sm:px-5 rounded-none bg-[#111111] hover:bg-[var(--brand-accent)] text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer disabled:opacity-45 transition-colors"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" strokeWidth={1.6} />
            <span>{product.stock_quantity > 0 ? t('addToCart') : t('statusOutOfStock')}</span>
          </button>
        </div>
      </div>

      {/* Fullscreen Studio Zoom Modal */}
      {zoomOpen && (
        <div
          className="fixed inset-0 z-50 h-[100dvh] bg-white/98 backdrop-blur-md flex items-center justify-center p-4 sm:p-8"
          onClick={() => setZoomOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={() => setZoomOpen(false)}
            aria-label={t('aria.close')}
            className="absolute top-4 end-4 z-10 w-11 h-11 rounded-none bg-white border border-neutral-300 text-[#111111] hover:border-[#111111] flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-5 h-5" strokeWidth={1.4} />
          </button>

          {gallery.length > 1 && (
            <>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  stepGallery(-1);
                }}
                aria-label={lang === 'ar' ? 'الصورة السابقة' : 'Previous image'}
                className="absolute start-3 sm:start-6 top-1/2 -translate-y-1/2 z-10 w-11 h-11 bg-white border border-neutral-300 text-[#111111] hover:border-[#111111] flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5 rtl:rotate-180" />
              </button>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  stepGallery(1);
                }}
                aria-label={lang === 'ar' ? 'الصورة التالية' : 'Next image'}
                className="absolute end-3 sm:end-6 top-1/2 -translate-y-1/2 z-10 w-11 h-11 bg-white border border-neutral-300 text-[#111111] hover:border-[#111111] flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-5 h-5 rtl:rotate-180" />
              </button>
            </>
          )}

          <div
            className="max-w-4xl max-h-[84dvh] p-4 sm:p-8 rounded-none border border-black/[0.06] flex items-center justify-center"
            style={activeImageStageStyle}
            onClick={(e) => e.stopPropagation()}
          >
            <ResilientImage
              src={activeImage}
              alt={localizedProduct.name}
              loading="eager"
              seamless
              onBackgroundSampled={handleActiveImageSampled}
              className="max-w-full max-h-[76dvh] object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
